export function isMissingPromotionSchema(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || "");
  return /PromotionEnrollment|PromotionSelectedWork|PromotionContentItem|PromotionGalleryTarget|PromotionGalleryTargetWork|PromotionContactDraft|PromotionContactEvent|does not exist|P2021/i.test(message);
}
