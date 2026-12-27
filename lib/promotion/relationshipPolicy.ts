export const ACTUAL_REPLY_STATUSES = [
  "INTERESTED",
  "MORE_INFORMATION_REQUESTED",
  "MEETING_REQUESTED",
  "NOT_INTERESTED",
  "OTHER",
] as const;

export const OUTCOME_STAGES = [
  "artwork_inquiry",
  "meeting_online",
  "meeting_offline",
  "exhibition_proposed",
  "exhibition_negotiating",
  "exhibition_confirmed",
  "exhibition_completed",
  "collaboration",
  "sales_inquiry",
  "closed",
] as const;

export type OutcomeStage = (typeof OUTCOME_STAGES)[number];

export function isActualReplyStatus(value: unknown): value is (typeof ACTUAL_REPLY_STATUSES)[number] {
  return typeof value === "string" && (ACTUAL_REPLY_STATUSES as readonly string[]).includes(value);
}

export function isOutcomeStage(value: unknown): value is OutcomeStage {
  return typeof value === "string" && (OUTCOME_STAGES as readonly string[]).includes(value);
}

export function outcomeCategory(stage: string): string | null {
  if (stage.startsWith("exhibition_")) return "exhibition";
  if (stage === "meeting_online" || stage === "meeting_offline") return "meeting";
  if (stage === "artwork_inquiry" || stage === "sales_inquiry" || stage === "collaboration") return stage;
  return null;
}

const EXHIBITION_ORDER = [
  "exhibition_proposed",
  "exhibition_negotiating",
  "exhibition_confirmed",
  "exhibition_completed",
];

export function outcomeTransitionError(current: string, next: string): string | null {
  if (!isOutcomeStage(next)) return "invalid_outcome_stage";
  if (current === "closed") return "outcome_closed";
  if (next === "closed") return current === "exhibition_completed" ? "invalid_outcome_transition" : null;
  if (current === next) return null;
  const from = EXHIBITION_ORDER.indexOf(current);
  const to = EXHIBITION_ORDER.indexOf(next);
  if (from >= 0 && to > from) return null;
  return "invalid_outcome_transition";
}

export function outcomeConfirmed(stage: string, requested: boolean): boolean {
  if (stage === "exhibition_confirmed" || stage === "exhibition_completed") return true;
  if (stage === "collaboration" || stage === "meeting_online" || stage === "meeting_offline") return requested;
  return false;
}

export function normalizeOutcomeTitle(title: string): string {
  return title.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

export function summarizeRelationships(input: {
  replies: Array<{ status: string; provenance: string }>;
  noReplies: Array<{ contactEventId: string }>;
  contacts: Array<{ id: string; result: string }>;
  repliedContactIds: string[];
  outcomes: Array<{ stage: string; category: string; confirmed: boolean; provenance: string }>;
  interests: Array<{ galleryTargetId: string; kind: string; referenceId: string; usable: boolean }>;
}) {
  const verifiedReplies = input.replies.filter((r) => r.provenance === "OPERATOR_RECORDED");
  const replied = new Set(input.repliedContactIds);
  const verifiedOutcomes = input.outcomes.filter((o) => o.provenance === "OPERATOR_RECORDED");
  const exhibitions = verifiedOutcomes.filter((o) => o.category === "exhibition");
  const interestKeys = new Set(
    input.interests.filter((i) => i.usable).map((i) => `${i.galleryTargetId}:${i.kind}:${i.referenceId}`),
  );
  return {
    replyCount: verifiedReplies.length,
    interestedCount: verifiedReplies.filter((r) => r.status === "INTERESTED").length,
    informationRequestCount: verifiedReplies.filter((r) => r.status === "MORE_INFORMATION_REQUESTED").length,
    meetingRequestCount: verifiedReplies.filter((r) => r.status === "MEETING_REQUESTED").length,
    declinedCount: verifiedReplies.filter((r) => r.status === "NOT_INTERESTED").length,
    otherReplyCount: verifiedReplies.filter((r) => r.status === "OTHER").length,
    noReplyCount: input.noReplies.filter((n) => !replied.has(n.contactEventId)).length,
    awaitingReplyCount: input.contacts.filter((c) => c.result === "sent" && !replied.has(c.id)).length,
    interestCount: interestKeys.size,
    withdrawnInterestCount: input.interests.filter((i) => !i.usable).length,
    exhibitionProposedCount: exhibitions.filter((o) => o.stage === "exhibition_proposed").length,
    exhibitionNegotiatingCount: exhibitions.filter((o) => o.stage === "exhibition_negotiating").length,
    exhibitionConfirmedCount: exhibitions.filter((o) => o.stage === "exhibition_confirmed").length,
    exhibitionCompletedCount: exhibitions.filter((o) => o.stage === "exhibition_completed").length,
    achievedExhibitionCount: exhibitions.filter(
      (o) => o.confirmed && (o.stage === "exhibition_confirmed" || o.stage === "exhibition_completed"),
    ).length,
    meetingHeldCount: verifiedOutcomes.filter((o) => o.category === "meeting" && o.confirmed && o.stage !== "closed").length,
    collaborationConfirmedCount: verifiedOutcomes.filter(
      (o) => o.category === "collaboration" && o.confirmed && o.stage !== "closed",
    ).length,
    inquiryCount: verifiedOutcomes.filter((o) => o.category === "artwork_inquiry" || o.category === "sales_inquiry").length,
    closedCount: verifiedOutcomes.filter((o) => o.stage === "closed").length,
    publicRecordCount:
      input.replies.filter((r) => r.provenance === "PUBLIC").length +
      input.outcomes.filter((o) => o.provenance === "PUBLIC").length,
    inferredRecordCount:
      input.replies.filter((r) => r.provenance === "AI_INFERRED").length +
      input.outcomes.filter((o) => o.provenance === "AI_INFERRED").length,
  };
}
