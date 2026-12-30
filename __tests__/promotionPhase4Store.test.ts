import { beforeEach, describe, expect, it, vi } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db: Record<string, any[]> = {};
let seq = 0;

function matches(row: any, where: any): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]: [string, any]) => {
    if (key === "OR") return (cond as any[]).some((w) => matches(row, w));
    if (key === "AND") return (cond as any[]).every((w) => matches(row, w));
    if (key === "enrollmentId_artworkId") {
      return row.enrollmentId === cond.enrollmentId && row.artworkId === cond.artworkId;
    }
    if (key === "parentKey_kind_referenceId") {
      return row.parentKey === cond.parentKey && row.kind === cond.kind && row.referenceId === cond.referenceId;
    }
    if (key === "artwork") return matches(find("artwork", row.artworkId), cond);
    const value = row[key];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      if ("in" in cond) return cond.in.includes(value);
      if ("not" in cond) return value !== cond.not;
      if ("some" in cond) return (value || []).some((v: any) => matches(v, cond.some));
      if ("none" in cond) return !(value || []).some((v: any) => matches(v, cond.none));
    }
    return value === cond;
  });
}

function find(model: string, id: string | null) {
  return id ? (db[model] || []).find((r) => r.id === id) || null : null;
}

function expand(model: string, row: any, include?: any): any {
  if (!row) return null;
  const out = { ...row };
  if (!include) return out;
  for (const [key, spec] of Object.entries<any>(include)) {
    if (!spec) continue;
    const nested = spec === true ? undefined : spec.include || (spec.select ? spec.select : undefined);
    if (key === "galleryTarget") out[key] = find("promotionGalleryTarget", row.galleryTargetId);
    else if (key === "artistProfile") out[key] = expand("artistProfile", find("artistProfile", row.artistProfileId), nested);
    else if (key === "artistEntity") out[key] = (db.artistEntity || []).find((e) => e.profileId === row.id) || null;
    else if (key === "artwork") out[key] = find("artwork", row.artworkId);
    else if (key === "series") out[key] = find("artworkSeries", row.seriesId);
    else if (key === "history") out[key] = (db.promotionOutcomeHistory || []).filter((h) => h.outcomeId === row.id);
    else if (key === "enrollment") out[key] = expand("promotionEnrollment", find("promotionEnrollment", row.enrollmentId), nested);
    else if (key === "artists") out[key] = row.artists || [];
  }
  return out;
}

function delegate(model: string) {
  const rows = () => (db[model] ||= []);
  return {
    findUnique: async ({ where, include }: any) => expand(model, rows().find((r) => matches(r, where)), include),
    findFirst: async ({ where, include }: any) => expand(model, rows().find((r) => matches(r, where)), include),
    findMany: async ({ where, include, select }: any = {}) =>
      rows().filter((r) => matches(r, where)).map((r) => expand(model, r, include || select)),
    create: async ({ data }: any) => {
      const row: any = {
        id: `${model}-${++seq}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        followUpCompletedAt: null,
        ...data,
      };
      rows().push(row);
      return { ...row };
    },
    update: async ({ where, data }: any) => {
      const row = rows().find((r) => matches(r, where));
      if (!row) throw new Error("missing row");
      Object.assign(row, data);
      return { ...row };
    },
    delete: async ({ where }: any) => {
      const index = rows().findIndex((r) => matches(r, where));
      return rows().splice(index, 1)[0];
    },
  };
}

const client: any = new Proxy(
  {},
  {
    get(_target, prop: string) {
      if (prop === "$transaction") return async (fn: any) => fn(client);
      if (prop === "$executeRaw") return async () => 0;
      if (prop === "then") return undefined;
      return delegate(prop);
    },
  },
);

const resolveGallerySource = vi.fn();
const refreshContactBlocked = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: (_target, prop) => client[prop] }),
}));
vi.mock("@/lib/promotion/galleryLookup", () => ({
  resolveGallerySource: (...args: unknown[]) => resolveGallerySource(...args),
  refreshContactBlocked: (...args: unknown[]) => refreshContactBlocked(...args),
}));

import { listRelationships, writeRelationship } from "@/lib/promotion/relationshipStore";

const admin = "admin@rob-roleofbridge.com";
const sentAt = new Date(Date.now() - 60 * 60 * 1000);

function reply(extra: Record<string, unknown> = {}) {
  return writeRelationship(
    "enroll-1",
    {
      kind: "reply",
      contactEventId: "contact-1",
      status: "INTERESTED",
      channel: "email",
      summary: "The gallery likes the work.",
      evidence: "Operator checked email",
      ...extra,
    },
    admin,
  );
}

function outcome(extra: Record<string, unknown> = {}) {
  return writeRelationship(
    "enroll-1",
    {
      kind: "outcome",
      contactEventId: "contact-1",
      stage: "exhibition_proposed",
      title: "Spring exhibition",
      evidence: "Operator checked proposal",
      ...extra,
    },
    admin,
  ) as Promise<any>;
}

describe("promotion phase 4 relationships", () => {
  beforeEach(() => {
    for (const key of Object.keys(db)) delete db[key];
    seq = 0;
    resolveGallerySource.mockReset().mockResolvedValue({ contactBlocked: false, officialContact: null });
    refreshContactBlocked.mockReset().mockResolvedValue(false);

    db.artistProfile = [
      { id: "artist-1", name: "Artist One", artistId: "one" },
      { id: "artist-2", name: "Artist Two", artistId: "two" },
    ];
    db.artistEntity = [{ id: "entity-1", profileId: "artist-1" }];
    db.promotionEnrollment = [
      { id: "enroll-1", artistProfileId: "artist-1", artistEntityId: "entity-1", status: "active", consentAt: new Date() },
      { id: "enroll-2", artistProfileId: "artist-2", artistEntityId: null, status: "active", consentAt: new Date() },
    ];
    db.galleryProfile = [{ id: "gp-1" }, { id: "gp-2" }];
    db.space = [{ id: "space-1" }, { id: "space-2" }];
    db.promotionGalleryTarget = [
      { id: "gal-1", enrollmentId: "enroll-1", sourceType: "gallery_profile", sourceId: "gp-1", galleryName: "Gallery One", officialContact: null },
      { id: "gal-2", enrollmentId: "enroll-1", sourceType: "gallery_profile", sourceId: "gp-2", galleryName: "Gallery Two", officialContact: null },
      { id: "gal-3", enrollmentId: "enroll-2", sourceType: "gallery_profile", sourceId: "gp-1", galleryName: "Gallery One", officialContact: null },
    ];
    db.promotionContactEvent = [
      { id: "contact-1", enrollmentId: "enroll-1", galleryTargetId: "gal-1", artworkId: "work-1", result: "sent", channel: "email", sentAt, operatorEmail: admin, followUpAt: null },
      { id: "contact-2", enrollmentId: "enroll-1", galleryTargetId: "gal-2", artworkId: "work-1", result: "sent", channel: "email", sentAt, operatorEmail: admin, followUpAt: null },
      { id: "contact-3", enrollmentId: "enroll-2", galleryTargetId: "gal-3", artworkId: "work-other", result: "sent", channel: "email", sentAt, operatorEmail: admin, followUpAt: null },
      { id: "contact-failed", enrollmentId: "enroll-1", galleryTargetId: "gal-1", artworkId: "work-1", result: "failed", channel: "email", sentAt, operatorEmail: admin, followUpAt: null },
    ];
    db.artworkSeries = [
      { id: "series-1", artistId: "artist-1", title: "Series One", isPublic: true },
      { id: "series-2", artistId: "artist-2", title: "Series Two", isPublic: true },
    ];
    db.artwork = [
      { id: "work-1", artistId: "artist-1", title: "Work One", isPublic: true, seriesId: "series-1" },
      { id: "work-private", artistId: "artist-1", title: "Private Work", isPublic: false, seriesId: null },
      { id: "work-other", artistId: "artist-2", title: "Other Work", isPublic: true, seriesId: "series-2" },
    ];
    db.promotionSelectedWork = [
      { id: "sel-1", enrollmentId: "enroll-1", artworkId: "work-1" },
      { id: "sel-2", enrollmentId: "enroll-1", artworkId: "work-private" },
    ];
    db.exhibition = [
      { id: "ex-1", title: "Own exhibition", createdBy: "artist-1", spaceId: "space-1", artists: [{ artistId: "artist-1" }] },
      { id: "ex-2", title: "Other exhibition", createdBy: "artist-2", spaceId: null, artists: [{ artistId: "artist-2" }] },
    ];
    db.artEvent = [
      { id: "event-1", artistId: "artist-1", title: "Own event", year: 2026 },
      { id: "event-2", artistId: "artist-2", title: "Other event", year: 2026 },
    ];
  });

  it("links a reply to the artist, gallery, contact, work, and series", async () => {
    const result: any = await reply({ artworkIds: ["work-1"], seriesIds: ["series-1"], followUpAt: "2027-01-10" });
    expect(result.reply).toMatchObject({
      artistProfileId: "artist-1",
      artistEntityId: "entity-1",
      galleryTargetId: "gal-1",
      galleryProfileId: "gp-1",
      contactEventId: "contact-1",
      recordedBy: admin,
      provenance: "OPERATOR_RECORDED",
    });
    const desk = await listRelationships("enroll-1");
    expect(desk.interests).toHaveLength(2);
    expect(desk.summary.replyCount).toBe(1);
    expect(desk.followUps).toHaveLength(1);
    expect(desk.timeline.some((t) => t.type === "reply")).toBe(true);
  });

  it("blocks links to another artist or institution", async () => {
    await expect(reply({ contactEventId: "contact-3" })).rejects.toMatchObject({ message: "contact_mismatch", status: 403 });
    await expect(reply({ galleryTargetId: "gal-2" })).rejects.toMatchObject({ message: "galleryTargetId_mismatch" });
    await expect(reply({ artistProfileId: "artist-2" })).rejects.toMatchObject({ message: "artistProfileId_mismatch" });
    await expect(reply({ artworkIds: ["work-other"] })).rejects.toMatchObject({ message: "artwork_not_owned" });
    await expect(reply({ seriesIds: ["series-2"] })).rejects.toMatchObject({ message: "series_not_owned" });
    await expect(outcome({ exhibitionId: "ex-2" })).rejects.toMatchObject({ message: "exhibition_artist_mismatch" });
    await expect(outcome({ artEventId: "event-2" })).rejects.toMatchObject({ message: "art_event_artist_mismatch" });

    const first: any = await reply();
    await expect(outcome({ contactEventId: "contact-2", replyId: first.reply.id })).rejects.toMatchObject({
      message: "reply_contact_mismatch",
    });
    await expect(reply({ contactEventId: "contact-failed" })).rejects.toMatchObject({ message: "contact_not_sent" });
  });

  it("stores no reply separately from an explicit decline", async () => {
    await reply({ contactEventId: "contact-2", status: "NO_REPLY", summary: "No response after one week" });
    expect(db.promotionReply || []).toHaveLength(0);
    expect(db.promotionNoReply).toHaveLength(1);

    await expect(reply({ status: "NOT_INTERESTED" })).rejects.toMatchObject({ message: "declineReason_required" });
    await reply({ status: "NOT_INTERESTED", declineReason: "Program already scheduled" });

    let desk = await listRelationships("enroll-1");
    expect(desk.summary.declinedCount).toBe(1);
    expect(desk.summary.noReplyCount).toBe(1);

    await reply({ contactEventId: "contact-2", summary: "Later reply" });
    desk = await listRelationships("enroll-1");
    expect(desk.summary.noReplyCount).toBe(0);
    expect(desk.noReplies[0].superseded).toBe(true);
    await expect(reply({ status: "NO_REPLY", summary: "" })).rejects.toMatchObject({ message: "contact_already_replied" });
  });

  it("rejects raw email content and duplicate replies", async () => {
    await expect(reply({ rawEmail: "full message" })).rejects.toMatchObject({ message: "raw_message_not_allowed" });
    await reply();
    await expect(reply()).rejects.toMatchObject({ message: "duplicate_reply" });
  });

  it("counts only confirmed exhibitions and prevents duplicate outcomes", async () => {
    const first: any = await reply({ artworkIds: ["work-1"] });
    const created = await outcome({ replyId: first.reply.id, artworkIds: ["work-1"], exhibitionId: "ex-1" });
    expect(created.outcome.confirmed).toBe(false);
    expect(created.outcome.spaceId).toBe("space-1");

    let desk = await listRelationships("enroll-1");
    expect(desk.summary.exhibitionProposedCount).toBe(1);
    expect(desk.summary.achievedExhibitionCount).toBe(0);

    await expect(outcome({ title: "  SPRING   exhibition " })).rejects.toMatchObject({ message: "duplicate_outcome" });
    await expect(outcome({ title: "Another title", exhibitionId: "ex-1" })).rejects.toMatchObject({ message: "duplicate_outcome" });

    await writeRelationship(
      "enroll-1",
      { stage: "exhibition_confirmed", evidence: "Gallery confirmed dates" },
      admin,
      { type: "outcome", id: created.outcome.id },
    );
    await writeRelationship(
      "enroll-1",
      { stage: "exhibition_completed", evidence: "Exhibition ended" },
      admin,
      { type: "outcome", id: created.outcome.id },
    );
    desk = await listRelationships("enroll-1");
    expect(desk.outcomes).toHaveLength(1);
    expect(desk.outcomes[0].history).toHaveLength(3);
    expect(desk.summary.achievedExhibitionCount).toBe(1);

    await outcome({ title: "Inferred exhibition", stage: "exhibition_confirmed", provenance: "AI_INFERRED" });
    desk = await listRelationships("enroll-1");
    expect(desk.summary.achievedExhibitionCount).toBe(1);
    expect(desk.summary.inferredRecordCount).toBe(1);
  });

  it("preserves history and blocks new use after a work becomes private", async () => {
    await expect(reply({ artworkIds: ["work-private"] })).rejects.toMatchObject({ message: "artwork_not_public" });
    const created = await outcome({ artworkIds: ["work-1"] });
    db.artwork[0].isPublic = false;

    await expect(
      writeRelationship("enroll-1", { stage: "exhibition_confirmed", evidence: "Confirmed" }, admin, {
        type: "outcome",
        id: created.outcome.id,
      }),
    ).rejects.toMatchObject({ message: "artwork_not_public" });

    const desk = await listRelationships("enroll-1");
    expect(desk.interests[0]).toMatchObject({ withdrawn: true, usable: false, title: null });
    expect(desk.outcomes).toHaveLength(1);
  });

  it("blocks new activity after consent withdrawal while allowing a decline to be recorded", async () => {
    const created = await outcome();
    db.promotionEnrollment[0].status = "draft";
    db.promotionEnrollment[0].consentAt = null;

    await expect(reply()).rejects.toMatchObject({ message: "consent_withdrawn" });
    await expect(outcome({ title: "New proposal" })).rejects.toMatchObject({ message: "consent_withdrawn" });
    await reply({ status: "NOT_INTERESTED", declineReason: "Not a fit", summary: "Declined" });
    await writeRelationship(
      "enroll-1",
      { stage: "closed", closureReason: "Consent withdrawn", evidence: "Artist request" },
      admin,
      { type: "outcome", id: created.outcome.id },
    );
    const desk = await listRelationships("enroll-1");
    expect(desk.outcomes[0].stage).toBe("closed");
    expect(desk.summary.achievedExhibitionCount).toBe(0);
  });

  it("blocks positive records for blocked galleries and shows cross-artist institution history", async () => {
    resolveGallerySource.mockResolvedValueOnce({ contactBlocked: true, officialContact: null });
    await expect(reply()).rejects.toMatchObject({ message: "gallery_contact_blocked" });

    const desk = await listRelationships("enroll-1");
    const history = desk.galleryHistory.find((g) => g.galleryTargetId === "gal-1");
    expect(history?.entries.some((e) => e.artistName === "Artist Two" && !e.currentArtist)).toBe(true);
  });
});
