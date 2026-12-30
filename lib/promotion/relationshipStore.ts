import { createHash } from "crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma as untypedPrisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import {
  enrollmentContactBlockError,
  isContactChannel,
  isPromotionProvenance,
  type GallerySourceType,
} from "@/lib/promotion/policy";
import { PromotionError } from "@/lib/promotion/store";
import { refreshContactBlocked, resolveGallerySource } from "@/lib/promotion/galleryLookup";
import {
  isActualReplyStatus,
  isOutcomeStage,
  normalizeOutcomeTitle,
  outcomeCategory,
  outcomeConfirmed,
  outcomeTransitionError,
  summarizeRelationships,
} from "@/lib/promotion/relationshipPolicy";

const prisma = untypedPrisma as PrismaClient;
type Tx = Prisma.TransactionClient;
type Input = Record<string, unknown>;

const RAW_FIELDS = [
  "body", "rawBody", "rawEmail", "emailBody", "originalContent", "fullContent",
  "fullEmail", "html", "raw", "content", "message", "attachments",
];

function fail(code: string, status = 400): never {
  throw new PromotionError(code, status);
}

function text(input: Input, key: string, max = 1000, required = false): string | null {
  const value = input[key];
  if (value == null || value === "") {
    if (required) fail(`${key}_required`);
    return null;
  }
  if (typeof value !== "string") fail(`${key}_invalid`);
  const raw = value as string;
  if (raw.trim().length > max) fail(`${key}_too_long`);
  const clean = sanitizeText(raw, max);
  if (!clean && required) fail(`${key}_required`);
  return clean || null;
}

function id(input: Input, key: string, required = false) {
  return text(input, key, 128, required);
}

function ids(input: Input, key: string): string[] {
  const value = input[key];
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 50) fail(`${key}_invalid`);
  const result: string[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== "string" || !item.trim()) fail(`${key}_invalid`);
    result.push((item as string).trim());
  }
  return [...new Set(result)];
}

function date(input: Input, key: string, fallback?: Date): Date | null {
  const value = input[key];
  if (value == null || value === "") return fallback ?? null;
  if (typeof value !== "string") fail(`${key}_invalid`);
  const parsed = new Date(value as string);
  if (Number.isNaN(parsed.getTime())) fail(`${key}_invalid`);
  return parsed;
}

function isDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function checkOccurrence(value: Date, raw: unknown, after: Date, field: string) {
  const now = Date.now();
  if (isDay(raw)) {
    // Compare calendar days with one day of tolerance for local time zones.
    const earliest = new Date(after.getTime() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (raw < earliest) fail(`${field}_before_contact`);
    if (value.getTime() > now + 24 * 60 * 60 * 1000) fail(`${field}_in_future`);
    return;
  }
  if (value.getTime() < after.getTime()) fail(`${field}_before_contact`);
  if (value.getTime() > now + 5 * 60 * 1000) fail(`${field}_in_future`);
}

function provenanceOf(input: Input, fallback = "OPERATOR_RECORDED") {
  const value = input.provenance === undefined ? fallback : input.provenance;
  if (typeof value !== "string" || !isPromotionProvenance(value)) fail("invalid_provenance");
  return value as string;
}

function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function rejectRawContent(input: Input) {
  for (const key of RAW_FIELDS) {
    if (key in input) fail("raw_message_not_allowed");
  }
}

async function blockedGalleries(enrollmentId: string) {
  const galleries = await prisma.promotionGalleryTarget.findMany({ where: { enrollmentId } });
  const result = new Map<string, boolean>();
  for (const gallery of galleries) {
    const source = await resolveGallerySource(gallery.sourceType as GallerySourceType, gallery.sourceId);
    const blocked =
      Boolean(source?.contactBlocked) ||
      (await refreshContactBlocked(gallery.officialContact || source?.officialContact || null, gallery.sourceId));
    result.set(gallery.id, blocked);
  }
  return result;
}

type Context = {
  tx: Tx;
  enrollment: NonNullable<Awaited<ReturnType<typeof loadEnrollment>>>;
  blocked: Map<string, boolean>;
  operator: string;
};

function loadEnrollment(tx: Tx, enrollmentId: string) {
  return tx.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      artistProfile: { select: { id: true, name: true, artistId: true, artistEntity: { select: { id: true } } } },
    },
  });
}

function restriction(ctx: Context, galleryTargetId: string): string | null {
  return (
    enrollmentContactBlockError(ctx.enrollment) ||
    (ctx.blocked.get(galleryTargetId) ? "gallery_contact_blocked" : null)
  );
}

function requireAllowed(ctx: Context, galleryTargetId: string) {
  const error = restriction(ctx, galleryTargetId);
  if (error) fail(error, 409);
}

async function contactContext(ctx: Context, contactEventId: string | null, input: Input) {
  if (!contactEventId) fail("contact_event_required");
  const contact = await ctx.tx.promotionContactEvent.findUnique({
    where: { id: contactEventId as string },
    include: { galleryTarget: true },
  });
  if (!contact) fail("contact_event_not_found", 404);
  const c = contact!;
  if (
    c.enrollmentId !== ctx.enrollment.id ||
    c.galleryTarget.enrollmentId !== ctx.enrollment.id
  ) fail("contact_mismatch", 403);
  if (c.result !== "sent") fail("contact_not_sent", 409);

  const gallery = c.galleryTarget;
  const entityId = ctx.enrollment.artistEntityId || ctx.enrollment.artistProfile.artistEntity?.id || null;
  const checks: Array<[string, string | null]> = [
    ["artistProfileId", ctx.enrollment.artistProfileId],
    ["artistEntityId", entityId],
    ["galleryTargetId", gallery.id],
  ];
  for (const [key, expected] of checks) {
    const supplied = id(input, key);
    if (supplied && supplied !== expected) fail(`${key}_mismatch`, 403);
  }
  const suppliedProfile = id(input, "galleryProfileId");
  const galleryProfileId = gallery.sourceType === "gallery_profile" ? gallery.sourceId : null;
  if (suppliedProfile && suppliedProfile !== galleryProfileId) fail("galleryProfileId_mismatch", 403);

  let spaceId = gallery.sourceType === "space" ? gallery.sourceId : null;
  if (galleryProfileId) {
    const exists = await ctx.tx.galleryProfile.findUnique({ where: { id: galleryProfileId }, select: { id: true } });
    if (!exists) fail("gallery_source_not_found", 404);
  }
  if (spaceId) {
    const exists = await ctx.tx.space.findUnique({ where: { id: spaceId }, select: { id: true } });
    if (!exists) fail("gallery_source_not_found", 404);
  }
  if (entityId) {
    const entity = await ctx.tx.artistEntity.findUnique({ where: { id: entityId }, select: { id: true, profileId: true } });
    if (!entity || (entity.profileId && entity.profileId !== ctx.enrollment.artistProfileId)) {
      fail("artistEntityId_mismatch", 403);
    }
  }

  const requestedSpace = id(input, "spaceId");
  if (requestedSpace) {
    if (gallery.sourceType === "space" && requestedSpace !== gallery.sourceId) fail("spaceId_mismatch", 403);
    const space = await ctx.tx.space.findUnique({ where: { id: requestedSpace }, select: { id: true } });
    if (!space) fail("space_not_found", 404);
    spaceId = requestedSpace;
  }

  return {
    contact: c,
    links: {
      enrollmentId: ctx.enrollment.id,
      artistProfileId: ctx.enrollment.artistProfileId,
      artistEntityId: entityId,
      artistEntityRef: entityId,
      galleryTargetId: gallery.id,
      contactEventId: c.id,
      galleryProfileId,
      galleryProfileRef: galleryProfileId,
      spaceId,
      spaceRef: spaceId,
      directoryId: gallery.sourceType === "directory" ? gallery.sourceId : null,
    },
  };
}

type InterestInput = { kind: "artwork" | "series"; referenceId: string };

async function validateInterests(ctx: Context, input: Input): Promise<InterestInput[]> {
  const artworkIds = ids(input, "artworkIds");
  const seriesIds = ids(input, "seriesIds");
  const result: InterestInput[] = [];
  for (const artworkId of artworkIds) {
    const artwork = await ctx.tx.artwork.findUnique({
      where: { id: artworkId },
      select: { id: true, artistId: true, isPublic: true },
    });
    if (!artwork) fail("artwork_not_found", 404);
    if (artwork!.artistId !== ctx.enrollment.artistProfileId) fail("artwork_not_owned", 403);
    if (!artwork!.isPublic) fail("artwork_not_public", 409);
    const selected = await ctx.tx.promotionSelectedWork.findUnique({
      where: { enrollmentId_artworkId: { enrollmentId: ctx.enrollment.id, artworkId } },
      select: { id: true },
    });
    if (!selected) fail("artwork_not_selected", 409);
    result.push({ kind: "artwork", referenceId: artworkId });
  }
  for (const seriesId of seriesIds) {
    const series = await ctx.tx.artworkSeries.findUnique({
      where: { id: seriesId },
      select: { id: true, artistId: true, isPublic: true },
    });
    if (!series) fail("series_not_found", 404);
    if (series!.artistId !== ctx.enrollment.artistProfileId) fail("series_not_owned", 403);
    if (!series!.isPublic) fail("series_not_public", 409);
    const usable = await ctx.tx.promotionSelectedWork.findFirst({
      where: {
        enrollmentId: ctx.enrollment.id,
        artwork: { seriesId, artistId: ctx.enrollment.artistProfileId, isPublic: true },
      },
      select: { id: true },
    });
    if (!usable) fail("series_has_no_selected_public_work", 409);
    result.push({ kind: "series", referenceId: seriesId });
  }
  return result;
}

async function addInterests(
  ctx: Context,
  parent: { replyId?: string; outcomeId?: string; galleryTargetId: string },
  items: InterestInput[],
) {
  const parentKey = parent.replyId ? `reply:${parent.replyId}` : `outcome:${parent.outcomeId}`;
  for (const item of items) {
    const existing = await ctx.tx.promotionInterest.findUnique({
      where: { parentKey_kind_referenceId: { parentKey, kind: item.kind, referenceId: item.referenceId } },
      select: { id: true },
    });
    if (existing) continue;
    await ctx.tx.promotionInterest.create({
      data: {
        enrollmentId: ctx.enrollment.id,
        galleryTargetId: parent.galleryTargetId,
        replyId: parent.replyId ?? null,
        outcomeId: parent.outcomeId ?? null,
        artworkId: item.kind === "artwork" ? item.referenceId : null,
        seriesId: item.kind === "series" ? item.referenceId : null,
        kind: item.kind,
        referenceId: item.referenceId,
        parentKey,
        recordedBy: ctx.operator,
      },
    });
  }
}

async function requireExistingInterestsUsable(ctx: Context, where: { replyId?: string; outcomeId?: string }) {
  const rows = await ctx.tx.promotionInterest.findMany({ where });
  for (const row of rows) {
    if ((row.kind === "artwork" && !row.artworkId) || (row.kind === "series" && !row.seriesId)) {
      fail("interest_no_longer_available", 409);
    }
  }
  await validateInterests(ctx, {
    artworkIds: rows.filter((r) => r.kind === "artwork").map((r) => r.referenceId),
    seriesIds: rows.filter((r) => r.kind === "series").map((r) => r.referenceId),
  });
}

function replyDetails(input: Input) {
  const status = input.status;
  if (!isActualReplyStatus(status)) fail("invalid_reply_status");
  const channel = input.channel ?? "email";
  if (typeof channel !== "string" || !isContactChannel(channel)) fail("invalid_channel");
  const informationRequest = text(input, "informationRequest", 1000);
  const meetingRequest = text(input, "meetingRequest", 1000);
  const declineReason = text(input, "declineReason", 1000);
  const followUpRequest = text(input, "followUpRequest", 1000);
  const followUpAt = date(input, "followUpAt");
  if (status === "MORE_INFORMATION_REQUESTED" && !informationRequest) fail("informationRequest_required");
  if (status === "MEETING_REQUESTED" && !meetingRequest) fail("meetingRequest_required");
  if (status === "NOT_INTERESTED") {
    if (!declineReason) fail("declineReason_required");
    if (followUpAt || followUpRequest) fail("declined_reply_follow_up_not_allowed", 409);
  } else if (declineReason) {
    fail("decline_reason_requires_not_interested");
  }
  const provenance = provenanceOf(input);
  return {
    status: status as string,
    channel: channel as string,
    summary: text(input, "summary", 1500, true)!,
    informationRequest,
    meetingRequest,
    declineReason,
    followUpRequest,
    followUpAt,
    evidence: text(input, "evidence", 500, true)!,
    provenance,
  };
}

async function createReply(ctx: Context, input: Input) {
  const { contact, links } = await contactContext(ctx, id(input, "contactEventId", true), input);

  if (input.status === "NO_REPLY") {
    if (
      text(input, "declineReason") ||
      ids(input, "artworkIds").length ||
      ids(input, "seriesIds").length ||
      text(input, "informationRequest") ||
      text(input, "meetingRequest")
    ) fail("no_reply_cannot_contain_reply_details");
    requireAllowed(ctx, links.galleryTargetId);
    const checkedAt = date(input, "repliedAt", new Date())!;
    checkOccurrence(checkedAt, input.repliedAt, contact.sentAt, "repliedAt");
    const actual = await ctx.tx.promotionReply.findFirst({
      where: { contactEventId: contact.id, provenance: { not: "AI_INFERRED" } },
      select: { id: true },
    });
    if (actual) fail("contact_already_replied", 409);
    const existing = await ctx.tx.promotionNoReply.findUnique({ where: { contactEventId: contact.id } });
    if (existing) fail("duplicate_no_reply", 409);
    const noReply = await ctx.tx.promotionNoReply.create({
      data: {
        ...links,
        checkedAt,
        notes: text(input, "summary", 1500),
        evidence: text(input, "evidence", 500, true)!,
        followUpAt: date(input, "followUpAt"),
        provenance: provenanceOf(input),
        recordedBy: ctx.operator,
      },
    });
    return { noReply };
  }

  const details = replyDetails({ ...input, channel: input.channel ?? contact.channel });
  const interests = await validateInterests(ctx, input);
  const blocked = restriction(ctx, links.galleryTargetId);
  if (blocked) {
    const passiveDecline =
      details.status === "NOT_INTERESTED" &&
      interests.length === 0 &&
      !details.followUpAt &&
      !details.followUpRequest &&
      !details.informationRequest &&
      !details.meetingRequest;
    if (!passiveDecline) fail(blocked, 409);
  }
  const repliedAt = date(input, "repliedAt", new Date())!;
  checkOccurrence(repliedAt, input.repliedAt, contact.sentAt, "repliedAt");
  const dedupeKey = hash([
    contact.id,
    details.status,
    repliedAt.toISOString().slice(0, 10),
    details.summary.toLowerCase(),
  ]);
  const duplicate = await ctx.tx.promotionReply.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (duplicate) fail("duplicate_reply", 409);

  const reply = await ctx.tx.promotionReply.create({
    data: { ...links, ...details, repliedAt, dedupeKey, recordedBy: ctx.operator },
  });
  await addInterests(ctx, { replyId: reply.id, galleryTargetId: links.galleryTargetId }, interests);
  return { reply };
}

async function validateOutcomeLinks(
  ctx: Context,
  input: Input,
  base: {
    galleryTargetId: string;
    contactEventId: string;
    category: string;
    spaceId: string | null;
    exhibitionId?: string | null;
    artEventId?: string | null;
  },
  excludeOutcomeId?: string,
) {
  const gallery = await ctx.tx.promotionGalleryTarget.findUnique({ where: { id: base.galleryTargetId } });
  if (!gallery || gallery.enrollmentId !== ctx.enrollment.id) fail("gallery_mismatch", 403);

  const exhibitionId = "exhibitionId" in input ? id(input, "exhibitionId") : base.exhibitionId ?? null;
  const artEventId = "artEventId" in input ? id(input, "artEventId") : base.artEventId ?? null;
  let spaceId = "spaceId" in input ? id(input, "spaceId") : base.spaceId;

  if (gallery!.sourceType === "space") {
    if (spaceId && spaceId !== gallery!.sourceId) fail("spaceId_mismatch", 403);
    spaceId = spaceId || gallery!.sourceId;
  }
  if (spaceId) {
    const space = await ctx.tx.space.findUnique({ where: { id: spaceId }, select: { id: true } });
    if (!space) fail("space_not_found", 404);
  }

  if (exhibitionId) {
    const exhibition = await ctx.tx.exhibition.findUnique({
      where: { id: exhibitionId },
      select: {
        id: true,
        createdBy: true,
        spaceId: true,
        artists: { select: { artistId: true } },
      },
    });
    if (!exhibition) fail("exhibition_not_found", 404);
    const artist = ctx.enrollment.artistProfileId;
    const ex = exhibition!;
    if (ex.artists.length > 0) {
      if (!ex.artists.some((a) => a.artistId === artist)) fail("exhibition_artist_mismatch", 403);
    } else if (ex.createdBy && ex.createdBy !== artist) {
      fail("exhibition_artist_mismatch", 403);
    }
    if (ex.spaceId && spaceId && ex.spaceId !== spaceId) fail("exhibition_space_mismatch", 403);
    if (!spaceId && ex.spaceId) spaceId = ex.spaceId;

    if (base.category === "exhibition") {
      const duplicate = await ctx.tx.promotionOutcome.findFirst({
        where: {
          enrollmentId: ctx.enrollment.id,
          category: "exhibition",
          exhibitionRef: exhibitionId,
          ...(excludeOutcomeId ? { id: { not: excludeOutcomeId } } : {}),
        },
        select: { id: true },
      });
      if (duplicate) fail("duplicate_outcome", 409);
    }
  }

  if (artEventId) {
    const event = await ctx.tx.artEvent.findUnique({
      where: { id: artEventId },
      select: { id: true, artistId: true },
    });
    if (!event) fail("art_event_not_found", 404);
    if (event!.artistId !== ctx.enrollment.artistProfileId) fail("art_event_artist_mismatch", 403);
  }

  return {
    spaceId,
    spaceRef: spaceId,
    exhibitionId,
    exhibitionRef: exhibitionId,
    artEventId,
    artEventRef: artEventId,
  };
}

function booleanInput(input: Input, key: string, fallback = false) {
  if (input[key] === undefined) return fallback;
  if (typeof input[key] !== "boolean") fail(`${key}_invalid`);
  return input[key] as boolean;
}

async function createOutcome(ctx: Context, input: Input) {
  const stage = input.stage;
  if (!isOutcomeStage(stage)) fail("invalid_outcome_stage");
  const category = outcomeCategory(stage as string);
  if (!category) fail("initial_outcome_stage_invalid");

  let contactEventId = id(input, "contactEventId");
  const replyId = id(input, "replyId");
  let reply = null;
  if (replyId) {
    reply = await ctx.tx.promotionReply.findUnique({ where: { id: replyId } });
    if (!reply) fail("reply_not_found", 404);
    if (reply!.enrollmentId !== ctx.enrollment.id) fail("reply_mismatch", 403);
    if (contactEventId && contactEventId !== reply!.contactEventId) fail("reply_contact_mismatch", 403);
    contactEventId = reply!.contactEventId;
  }
  const { contact, links } = await contactContext(ctx, contactEventId, input);
  if (reply && reply.galleryTargetId !== links.galleryTargetId) fail("reply_mismatch", 403);
  requireAllowed(ctx, links.galleryTargetId);

  const title = text(input, "title", 200, true)!;
  const occurredAt = date(input, "occurredAt", new Date())!;
  checkOccurrence(occurredAt, input.occurredAt, contact.sentAt, "occurredAt");
  const interests = await validateInterests(ctx, input);
  const extra = await validateOutcomeLinks(ctx, input, {
    galleryTargetId: links.galleryTargetId,
    contactEventId: contact.id,
    category: category!,
    spaceId: links.spaceId,
  });

  const dedupeKey = hash([ctx.enrollment.id, links.galleryTargetId, category, normalizeOutcomeTitle(title)]);
  const duplicate = await ctx.tx.promotionOutcome.findUnique({ where: { dedupeKey }, select: { id: true } });
  if (duplicate) fail("duplicate_outcome", 409);

  const confirmed = outcomeConfirmed(stage as string, booleanInput(input, "confirmed"));
  const evidence = text(input, "evidence", 500, true)!;
  const provenance = provenanceOf(input);
  const summary = text(input, "summary", 1500);
  const outcome = await ctx.tx.promotionOutcome.create({
    data: {
      ...links,
      ...extra,
      replyId,
      replyRef: replyId,
      category: category!,
      stage: stage as string,
      title,
      summary,
      occurredAt,
      scheduledAt: date(input, "scheduledAt"),
      confirmed,
      followUpAt: date(input, "followUpAt"),
      evidence,
      dedupeKey,
      provenance,
      recordedBy: ctx.operator,
    },
  });
  await ctx.tx.promotionOutcomeHistory.create({
    data: {
      outcomeId: outcome.id,
      previousStage: null,
      stage: outcome.stage,
      confirmed,
      occurredAt,
      summary,
      evidence,
      provenance,
      recordedBy: ctx.operator,
    },
  });
  await addInterests(ctx, { outcomeId: outcome.id, galleryTargetId: links.galleryTargetId }, interests);
  return { outcome };
}

const IMMUTABLE = [
  "enrollmentId", "artistProfileId", "artistEntityId", "galleryTargetId",
  "galleryProfileId", "contactEventId", "replyId", "category",
];

function rejectRelinking(input: Input) {
  for (const key of IMMUTABLE) {
    if (key in input) fail("relationship_link_immutable", 409);
  }
}

async function updateReply(ctx: Context, recordId: string, input: Input) {
  rejectRelinking(input);
  const existing = await ctx.tx.promotionReply.findFirst({
    where: { id: recordId, enrollmentId: ctx.enrollment.id },
  });
  if (!existing) fail("not_found", 404);
  const row = existing!;

  if (input.action === "complete_follow_up") {
    return {
      reply: await ctx.tx.promotionReply.update({
        where: { id: row.id },
        data: { followUpCompletedAt: new Date() },
      }),
    };
  }

  const merged: Input = {
    status: row.status,
    channel: row.channel,
    summary: row.summary,
    informationRequest: row.informationRequest,
    meetingRequest: row.meetingRequest,
    declineReason: row.declineReason,
    followUpRequest: row.followUpRequest,
    followUpAt: row.followUpAt?.toISOString() ?? null,
    evidence: row.evidence,
    provenance: row.provenance,
    ...input,
  };
  if (merged.status === "NO_REPLY") fail("no_reply_stored_separately");
  if (merged.status === "NOT_INTERESTED" && row.status !== "NOT_INTERESTED") {
    if (!("followUpAt" in input)) merged.followUpAt = null;
    if (!("followUpRequest" in input)) merged.followUpRequest = null;
  }
  if (merged.status !== "NOT_INTERESTED" && row.status === "NOT_INTERESTED" && !("declineReason" in input)) {
    merged.declineReason = null;
  }
  const details = replyDetails(merged);
  const blocked = restriction(ctx, row.galleryTargetId);
  if (blocked) {
    const passiveDecline =
      details.status === "NOT_INTERESTED" &&
      !details.followUpAt &&
      !details.followUpRequest &&
      !details.informationRequest &&
      !details.meetingRequest;
    if (!passiveDecline) fail(blocked, 409);
  } else {
    await requireExistingInterestsUsable(ctx, { replyId: row.id });
  }

  let repliedAt = row.repliedAt;
  if ("repliedAt" in input) {
    repliedAt = date(input, "repliedAt") ?? fail("repliedAt_required");
    const contact = await ctx.tx.promotionContactEvent.findUnique({ where: { id: row.contactEventId } });
    if (!contact) fail("contact_event_not_found", 404);
    checkOccurrence(repliedAt, input.repliedAt, contact!.sentAt, "repliedAt");
  }
  const changedFollowUp = (details.followUpAt?.getTime() ?? null) !== (row.followUpAt?.getTime() ?? null);
  return {
    reply: await ctx.tx.promotionReply.update({
      where: { id: row.id },
      data: {
        ...details,
        repliedAt,
        ...(changedFollowUp ? { followUpCompletedAt: null } : {}),
      },
    }),
  };
}

async function updateOutcome(ctx: Context, recordId: string, input: Input) {
  rejectRelinking(input);
  const existing = await ctx.tx.promotionOutcome.findFirst({
    where: { id: recordId, enrollmentId: ctx.enrollment.id },
  });
  if (!existing) fail("not_found", 404);
  const row = existing!;

  if (input.action === "complete_follow_up") {
    return {
      outcome: await ctx.tx.promotionOutcome.update({
        where: { id: row.id },
        data: { followUpCompletedAt: new Date() },
      }),
    };
  }

  const stage = input.stage === undefined ? row.stage : input.stage;
  if (!isOutcomeStage(stage)) fail("invalid_outcome_stage");
  const next = stage as string;
  const transition = outcomeTransitionError(row.stage, next);
  if (transition) fail(transition, 409);

  const closing = next === "closed";
  const closureReason = closing ? text(input, "closureReason", 1000, true) : null;
  if (!closing) {
    requireAllowed(ctx, row.galleryTargetId);
    await requireExistingInterestsUsable(ctx, { outcomeId: row.id });
  }

  const evidence = text(input, "evidence", 500, true)!;
  const provenance = provenanceOf(input, row.provenance);
  const occurredAt = date(input, "occurredAt", new Date())!;
  const contact = await ctx.tx.promotionContactEvent.findUnique({ where: { id: row.contactEventId } });
  if (!contact) fail("contact_event_not_found", 404);
  checkOccurrence(occurredAt, input.occurredAt, contact!.sentAt, "occurredAt");

  const linkInput: Input = {};
  for (const key of ["spaceId", "exhibitionId", "artEventId"]) {
    if (key in input) linkInput[key] = input[key];
  }
  if (closing && Object.keys(linkInput).length) fail("closing_cannot_change_links");
  const links = closing
    ? {}
    : await validateOutcomeLinks(
        ctx,
        linkInput,
        {
          galleryTargetId: row.galleryTargetId,
          contactEventId: row.contactEventId,
          category: row.category,
          spaceId: row.spaceId,
          exhibitionId: row.exhibitionId,
          artEventId: row.artEventId,
        },
        row.id,
      );

  const confirmed = outcomeConfirmed(
    next,
    booleanInput(input, "confirmed", next === row.stage ? row.confirmed : false),
  );
  const summary = "summary" in input ? text(input, "summary", 1500) : row.summary;
  const followUpAt = closing ? null : "followUpAt" in input ? date(input, "followUpAt") : row.followUpAt;
  const changedFollowUp = (followUpAt?.getTime() ?? null) !== (row.followUpAt?.getTime() ?? null);

  const outcome = await ctx.tx.promotionOutcome.update({
    where: { id: row.id },
    data: {
      ...links,
      stage: next,
      confirmed,
      occurredAt,
      summary,
      evidence,
      provenance,
      closureReason,
      scheduledAt: "scheduledAt" in input && !closing ? date(input, "scheduledAt") : row.scheduledAt,
      followUpAt,
      ...(changedFollowUp ? { followUpCompletedAt: null } : {}),
    },
  });
  await ctx.tx.promotionOutcomeHistory.create({
    data: {
      outcomeId: row.id,
      previousStage: row.stage,
      stage: next,
      confirmed,
      occurredAt,
      summary: closing ? closureReason : summary,
      evidence,
      provenance,
      recordedBy: ctx.operator,
    },
  });
  return { outcome };
}

async function changeInterest(ctx: Context, input: Input) {
  if (input.kind === "interest_remove") {
    const interestId = id(input, "interestId", true)!;
    const existing = await ctx.tx.promotionInterest.findFirst({
      where: { id: interestId, enrollmentId: ctx.enrollment.id },
    });
    if (!existing) fail("not_found", 404);
    await ctx.tx.promotionInterest.delete({ where: { id: existing!.id } });
    return { removed: existing!.id };
  }

  const replyId = id(input, "replyId");
  const outcomeId = id(input, "outcomeId");
  if (Boolean(replyId) === Boolean(outcomeId)) fail("interest_parent_required");
  let galleryTargetId = "";
  if (replyId) {
    const reply = await ctx.tx.promotionReply.findFirst({ where: { id: replyId, enrollmentId: ctx.enrollment.id } });
    if (!reply) fail("reply_not_found", 404);
    galleryTargetId = reply!.galleryTargetId;
  } else {
    const outcome = await ctx.tx.promotionOutcome.findFirst({
      where: { id: outcomeId!, enrollmentId: ctx.enrollment.id },
    });
    if (!outcome) fail("outcome_not_found", 404);
    if (outcome!.stage === "closed") fail("outcome_closed", 409);
    galleryTargetId = outcome!.galleryTargetId;
  }
  requireAllowed(ctx, galleryTargetId);
  const items = await validateInterests(ctx, input);
  if (!items.length) fail("interest_required");
  await addInterests(
    ctx,
    { replyId: replyId ?? undefined, outcomeId: outcomeId ?? undefined, galleryTargetId },
    items,
  );
  return { added: items.length };
}

async function updateNoReply(ctx: Context, recordId: string, input: Input) {
  rejectRelinking(input);
  const row = await ctx.tx.promotionNoReply.findFirst({
    where: { id: recordId, enrollmentId: ctx.enrollment.id },
  });
  if (!row) fail("not_found", 404);
  if (input.action === "complete_follow_up") {
    return {
      noReply: await ctx.tx.promotionNoReply.update({
        where: { id: row!.id },
        data: { followUpCompletedAt: new Date() },
      }),
    };
  }
  requireAllowed(ctx, row!.galleryTargetId);
  if ("declineReason" in input || ("status" in input && input.status !== "NO_REPLY")) {
    fail("no_reply_stored_separately");
  }
  const followUpAt = "followUpAt" in input ? date(input, "followUpAt") : row!.followUpAt;
  return {
    noReply: await ctx.tx.promotionNoReply.update({
      where: { id: row!.id },
      data: {
        notes: "summary" in input ? text(input, "summary", 1500) : row!.notes,
        followUpAt,
        ...(followUpAt?.getTime() !== row!.followUpAt?.getTime() ? { followUpCompletedAt: null } : {}),
      },
    }),
  };
}

export async function writeRelationship(
  enrollmentId: string,
  input: Input,
  operator: string,
  update?: { type: string; id: string },
) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("invalid_body");
  rejectRawContent(input);
  const exists = await prisma.promotionEnrollment.findUnique({ where: { id: enrollmentId }, select: { id: true } });
  if (!exists) fail("not_found", 404);
  const blocked = await blockedGalleries(enrollmentId);

  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`promotion-phase4:${enrollmentId}`}))`;
        const enrollment = await loadEnrollment(tx, enrollmentId);
        if (!enrollment) fail("not_found", 404);
        const ctx: Context = { tx, enrollment: enrollment!, blocked, operator };
        if (update) {
          if (update.type === "reply") return updateReply(ctx, update.id, input);
          if (update.type === "outcome") return updateOutcome(ctx, update.id, input);
          if (update.type === "no_reply") return updateNoReply(ctx, update.id, input);
          return fail("invalid_record_type");
        }
        if (input.kind === "reply") return createReply(ctx, input);
        if (input.kind === "outcome") return createOutcome(ctx, input);
        if (input.kind === "interest_add" || input.kind === "interest_remove") return changeInterest(ctx, input);
        return fail("invalid_record_type");
      },
      { timeout: 30000, maxWait: 10000 },
    );
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String((error as { code?: string }).code) : "";
    if (code === "P2002") fail("duplicate_relationship_record", 409);
    throw error;
  }
}

export async function listRelationships(enrollmentId: string) {
  const enrollment = await prisma.promotionEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      artistProfile: { select: { id: true, name: true, artistId: true, artistEntity: { select: { id: true } } } },
    },
  });
  if (!enrollment) fail("not_found", 404);
  const e = enrollment!;
  const artist = e.artistProfileId;

  const galleries = await prisma.promotionGalleryTarget.findMany({
    where: { enrollmentId },
    orderBy: { galleryName: "asc" },
  });
  const contacts = await prisma.promotionContactEvent.findMany({
    where: { enrollmentId },
    orderBy: { sentAt: "desc" },
  });
  const replies = await prisma.promotionReply.findMany({ where: { enrollmentId }, orderBy: { repliedAt: "desc" } });
  const noReplies = await prisma.promotionNoReply.findMany({ where: { enrollmentId }, orderBy: { checkedAt: "desc" } });
  const outcomes = await prisma.promotionOutcome.findMany({
    where: { enrollmentId },
    orderBy: { occurredAt: "desc" },
    include: { history: { orderBy: { createdAt: "asc" } } },
  });
  const interestRows = await prisma.promotionInterest.findMany({
    where: { enrollmentId },
    orderBy: { createdAt: "desc" },
    include: {
      artwork: { select: { id: true, title: true, caption: true, isPublic: true, artistId: true, seriesId: true } },
      series: { select: { id: true, title: true, isPublic: true, artistId: true } },
    },
  });
  const selected = await prisma.promotionSelectedWork.findMany({
    where: { enrollmentId },
    include: { artwork: { select: { id: true, title: true, caption: true, isPublic: true, artistId: true, seriesId: true } } },
  });
  const usableWorks = selected
    .map((s) => s.artwork)
    .filter((a) => a.isPublic && a.artistId === artist);
  const selectedIds = new Set(usableWorks.map((a) => a.id));
  const seriesIds = [...new Set(usableWorks.map((a) => a.seriesId).filter((s): s is string => Boolean(s)))];
  const series = seriesIds.length
    ? await prisma.artworkSeries.findMany({
        where: { id: { in: seriesIds }, artistId: artist, isPublic: true },
        select: { id: true, title: true },
        orderBy: { title: "asc" },
      })
    : [];
  const usableSeries = new Set(series.map((s) => s.id));

  const enrollmentBlock = enrollmentContactBlockError(e);
  const blocked = await blockedGalleries(enrollmentId);

  const interests = interestRows.map((row) => {
    const publicAndSelected =
      row.kind === "artwork"
        ? Boolean(row.artwork && row.artwork.isPublic && row.artwork.artistId === artist && selectedIds.has(row.artwork.id))
        : Boolean(row.series && row.series.isPublic && row.series.artistId === artist && usableSeries.has(row.series.id));
    const usable = publicAndSelected && !enrollmentBlock && !blocked.get(row.galleryTargetId);
    return {
      id: row.id,
      galleryTargetId: row.galleryTargetId,
      replyId: row.replyId,
      outcomeId: row.outcomeId,
      kind: row.kind,
      referenceId: row.referenceId,
      title: publicAndSelected
        ? row.artwork?.title || row.artwork?.caption || row.series?.title || row.referenceId
        : null,
      usable,
      withdrawn: !publicAndSelected,
      recordedBy: row.recordedBy,
      createdAt: row.createdAt,
    };
  });

  const exhibitions = await prisma.exhibition.findMany({
    where: {
      OR: [
        { artists: { some: { artistId: artist } } },
        { artists: { none: {} }, createdBy: artist },
        { artists: { none: {} }, createdBy: null },
      ],
    },
    select: { id: true, title: true, spaceId: true, startDate: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const artEvents = await prisma.artEvent.findMany({
    where: { artistId: artist },
    select: { id: true, title: true, year: true },
    orderBy: { year: "desc" },
    take: 100,
  });
  const spaces = await prisma.space.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
    take: 200,
  });

  const institutionTargets = galleries.length
    ? await prisma.promotionGalleryTarget.findMany({
        where: { OR: galleries.map((g) => ({ sourceType: g.sourceType, sourceId: g.sourceId })) },
        select: {
          id: true,
          sourceType: true,
          sourceId: true,
          enrollmentId: true,
          enrollment: { select: { artistProfile: { select: { id: true, name: true } } } },
        },
      })
    : [];
  const otherTargets = institutionTargets.filter((t) => t.enrollmentId !== enrollmentId);
  const otherIds = otherTargets.map((t) => t.id);
  const otherContacts = otherIds.length
    ? await prisma.promotionContactEvent.findMany({
        where: { galleryTargetId: { in: otherIds } },
        select: { id: true, galleryTargetId: true, sentAt: true, result: true, channel: true },
      })
    : [];
  const otherReplies = otherIds.length
    ? await prisma.promotionReply.findMany({
        where: { galleryTargetId: { in: otherIds } },
        select: { id: true, galleryTargetId: true, repliedAt: true, status: true, provenance: true },
      })
    : [];
  const otherOutcomes = otherIds.length
    ? await prisma.promotionOutcome.findMany({
        where: { galleryTargetId: { in: otherIds } },
        select: { id: true, galleryTargetId: true, occurredAt: true, stage: true, title: true, provenance: true },
      })
    : [];

  type TimelineItem = {
    id: string;
    type: string;
    at: Date;
    galleryTargetId: string;
    contactEventId: string;
    label: string;
    detail: string | null;
    provenance: string;
    recordedBy: string;
  };
  const timeline: TimelineItem[] = [];
  for (const c of contacts) {
    timeline.push({
      id: `contact:${c.id}`, type: "contact", at: c.sentAt, galleryTargetId: c.galleryTargetId,
      contactEventId: c.id, label: c.result, detail: c.channel, provenance: "OPERATOR_RECORDED", recordedBy: c.operatorEmail,
    });
  }
  for (const r of replies) {
    timeline.push({
      id: `reply:${r.id}`, type: "reply", at: r.repliedAt, galleryTargetId: r.galleryTargetId,
      contactEventId: r.contactEventId, label: r.status, detail: r.summary, provenance: r.provenance, recordedBy: r.recordedBy,
    });
  }
  for (const n of noReplies) {
    timeline.push({
      id: `no_reply:${n.id}`, type: "no_reply", at: n.checkedAt, galleryTargetId: n.galleryTargetId,
      contactEventId: n.contactEventId, label: "NO_REPLY", detail: n.notes, provenance: n.provenance, recordedBy: n.recordedBy,
    });
  }
  for (const o of outcomes) {
    for (const h of o.history) {
      timeline.push({
        id: `outcome:${h.id}`, type: "outcome", at: h.occurredAt, galleryTargetId: o.galleryTargetId,
        contactEventId: o.contactEventId, label: h.stage, detail: o.title, provenance: h.provenance, recordedBy: h.recordedBy,
      });
    }
  }
  timeline.sort((a, b) => b.at.getTime() - a.at.getTime());

  const repliedContactIds = [
    ...new Set(replies.filter((r) => r.provenance !== "AI_INFERRED").map((r) => r.contactEventId)),
  ];
  const replied = new Set(repliedContactIds);

  type FollowUp = {
    id: string;
    source: "contact" | "reply" | "no_reply" | "outcome";
    recordId: string;
    galleryTargetId: string;
    at: Date;
    detail: string | null;
    blocked: string | null;
  };
  const followUps: FollowUp[] = [];
  const addFollowUp = (
    source: FollowUp["source"],
    recordId: string,
    galleryTargetId: string,
    at: Date | null,
    detail: string | null,
  ) => {
    if (!at) return;
    followUps.push({
      id: `${source}:${recordId}`,
      source,
      recordId,
      galleryTargetId,
      at,
      detail,
      blocked: enrollmentBlock || (blocked.get(galleryTargetId) ? "gallery_contact_blocked" : null),
    });
  };
  for (const c of contacts) {
    // A recorded reply supersedes the original contact's follow-up reminder.
    if (c.result === "sent" && !replied.has(c.id) && !noReplies.some((n) => n.contactEventId === c.id && n.followUpAt)) {
      addFollowUp("contact", c.id, c.galleryTargetId, c.followUpAt, c.notes);
    }
  }
  for (const r of replies) {
    if (!r.followUpCompletedAt && r.status !== "NOT_INTERESTED") {
      addFollowUp("reply", r.id, r.galleryTargetId, r.followUpAt, r.followUpRequest || r.summary);
    }
  }
  for (const n of noReplies) {
    if (!n.followUpCompletedAt && !replied.has(n.contactEventId)) {
      addFollowUp("no_reply", n.id, n.galleryTargetId, n.followUpAt, n.notes);
    }
  }
  for (const o of outcomes) {
    if (!o.followUpCompletedAt && o.stage !== "closed") {
      addFollowUp("outcome", o.id, o.galleryTargetId, o.followUpAt, o.title);
    }
  }
  followUps.sort((a, b) => a.at.getTime() - b.at.getTime());

  const galleryHistory = galleries.map((g) => {
    const others = otherTargets.filter((t) => t.sourceType === g.sourceType && t.sourceId === g.sourceId);
    const artistByTarget = new Map(others.map((t) => [t.id, t.enrollment.artistProfile]));
    const entries = [
      ...timeline
        .filter((t) => t.galleryTargetId === g.id)
        .map((t) => ({ id: t.id, at: t.at, type: t.type, label: t.label, artistName: e.artistProfile.name, currentArtist: true })),
      ...otherContacts
        .filter((c) => artistByTarget.has(c.galleryTargetId))
        .map((c) => ({ id: `contact:${c.id}`, at: c.sentAt, type: "contact", label: c.result, artistName: artistByTarget.get(c.galleryTargetId)!.name, currentArtist: false })),
      ...otherReplies
        .filter((r) => artistByTarget.has(r.galleryTargetId))
        .map((r) => ({ id: `reply:${r.id}`, at: r.repliedAt, type: "reply", label: r.status, artistName: artistByTarget.get(r.galleryTargetId)!.name, currentArtist: false })),
      ...otherOutcomes
        .filter((o) => artistByTarget.has(o.galleryTargetId))
        .map((o) => ({ id: `outcome:${o.id}`, at: o.occurredAt, type: "outcome", label: o.stage, artistName: artistByTarget.get(o.galleryTargetId)!.name, currentArtist: false })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
    return { galleryTargetId: g.id, galleryName: g.galleryName, entries };
  });

  return {
    enrollmentBlock,
    artist: {
      artistProfileId: artist,
      artistEntityId: e.artistEntityId || e.artistProfile.artistEntity?.id || null,
      name: e.artistProfile.name,
    },
    galleries: galleries.map((g) => ({
      id: g.id,
      galleryName: g.galleryName,
      sourceType: g.sourceType,
      sourceId: g.sourceId,
      contactBlocked: Boolean(blocked.get(g.id)),
    })),
    contacts: contacts.map((c) => ({
      id: c.id,
      galleryTargetId: c.galleryTargetId,
      artworkId: c.artworkId,
      channel: c.channel,
      sentAt: c.sentAt,
      result: c.result,
      draftVersion: c.draftVersion,
    })),
    replies,
    noReplies: noReplies.map((n) => ({ ...n, status: "NO_REPLY", superseded: replied.has(n.contactEventId) })),
    outcomes,
    interests,
    timeline,
    followUps,
    galleryHistory,
    options: {
      artworks: usableWorks.map((a) => ({ id: a.id, title: a.title || a.caption || a.id })),
      series,
      exhibitions,
      artEvents,
      spaces,
    },
    summary: summarizeRelationships({ replies, noReplies, contacts, repliedContactIds, outcomes, interests }),
  };
}
