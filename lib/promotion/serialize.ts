export function serializeContentItem(row: {
  id: string;
  enrollmentId: string;
  artworkId: string | null;
  contentType: string;
  platform: string | null;
  title: string;
  planNotes: string | null;
  status: string;
  publishUrl: string | null;
  publishedAt: Date | null;
  viewCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  saveCount: number | null;
  shareCount: number | null;
  productionMinutes: number | null;
  productionCost: number | null;
  metricsMeasuredAt: Date | null;
  metricsSource: string | null;
  provenance: string;
  createdAt: Date;
  updatedAt: Date;
  artwork: { id: string; title: string | null; caption: string | null; isPublic: boolean; inPortfolio: boolean } | null;
}) {
  return {
    id: row.id,
    enrollmentId: row.enrollmentId,
    artworkId: row.artworkId,
    contentType: row.contentType,
    platform: row.platform,
    title: row.title,
    planNotes: row.planNotes,
    status: row.status,
    publishUrl: row.publishUrl,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    viewCount: row.viewCount,
    likeCount: row.likeCount,
    commentCount: row.commentCount,
    saveCount: row.saveCount,
    shareCount: row.shareCount,
    productionMinutes: row.productionMinutes,
    productionCost: row.productionCost,
    metricsMeasuredAt: row.metricsMeasuredAt?.toISOString() ?? null,
    metricsSource: row.metricsSource,
    provenance: row.provenance,
    artwork: row.artwork,
    usableForPromotion: row.artwork ? row.artwork.isPublic : true,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeGalleryTarget(row: {
  id: string;
  enrollmentId: string;
  artworkId: string | null;
  sourceType: string;
  sourceId: string;
  galleryName: string;
  country: string | null;
  city: string | null;
  website: string | null;
  officialContact: string | null;
  exhibitionFocus: string | null;
  representedArtists: string | null;
  introductionReason: string | null;
  fitRationale: string | null;
  sourceLinks: string | null;
  researchedAt: Date | null;
  contactVerifiedAt: Date | null;
  status: string;
  holdReason: string | null;
  excludeReason: string | null;
  contactReady: boolean;
  contactBlocked: boolean;
  provenance: string;
  createdAt: Date;
  updatedAt: Date;
  artwork: { id: string; title: string | null; caption: string | null; isPublic: boolean } | null;
  interestWorks: Array<{
    artworkId: string;
    artwork: { id: string; title: string | null; caption: string | null; isPublic: boolean };
  }>;
}) {
  return {
    id: row.id,
    enrollmentId: row.enrollmentId,
    artworkId: row.artworkId,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    galleryName: row.galleryName,
    country: row.country,
    city: row.city,
    website: row.website,
    officialContact: row.officialContact,
    exhibitionFocus: row.exhibitionFocus,
    representedArtists: row.representedArtists,
    introductionReason: row.introductionReason,
    fitRationale: row.fitRationale,
    sourceLinks: row.sourceLinks,
    researchedAt: row.researchedAt?.toISOString() ?? null,
    contactVerifiedAt: row.contactVerifiedAt?.toISOString() ?? null,
    status: row.status,
    holdReason: row.holdReason,
    excludeReason: row.excludeReason,
    contactReady: row.contactReady,
    contactBlocked: row.contactBlocked,
    provenance: row.provenance,
    artwork: row.artwork,
    usableForPromotion: row.artwork ? row.artwork.isPublic : true,
    interestWorks: row.interestWorks.map((item) => ({
      artworkId: item.artworkId,
      artwork: item.artwork,
      usableForPromotion: item.artwork.isPublic,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeContactDraft(row: {
  id: string;
  enrollmentId: string;
  galleryTargetId: string;
  artworkId: string | null;
  introductionReason: string | null;
  fitRationale: string | null;
  channel: string;
  recipient: string | null;
  language: string;
  subject: string | null;
  body: string;
  portfolioUrl: string | null;
  status: string;
  reviewedBy: string | null;
  approvedAt: Date | null;
  rejectedReason: string | null;
  artistConsentConfirmed: boolean;
  consentScopeNote: string | null;
  approvedFingerprint: string | null;
  version: number;
  provenance: string;
  createdAt: Date;
  updatedAt: Date;
  galleryTarget: {
    id: string;
    galleryName: string;
    sourceType: string;
    sourceId: string;
    officialContact: string | null;
    status: string;
    contactBlocked: boolean;
    introductionReason: string | null;
    fitRationale: string | null;
  };
  artwork: { id: string; title: string | null; caption: string | null; isPublic: boolean; inPortfolio: boolean } | null;
}) {
  const currentFingerprint = [
    row.channel,
    row.recipient || "",
    row.subject || "",
    row.body,
    row.artworkId || "",
    row.galleryTargetId,
    row.portfolioUrl || "",
  ].join("\n");
  return {
    id: row.id,
    enrollmentId: row.enrollmentId,
    galleryTargetId: row.galleryTargetId,
    artworkId: row.artworkId,
    introductionReason: row.introductionReason,
    fitRationale: row.fitRationale,
    channel: row.channel,
    recipient: row.recipient,
    language: row.language,
    subject: row.subject,
    body: row.body,
    portfolioUrl: row.portfolioUrl,
    status: row.status,
    reviewedBy: row.reviewedBy,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    rejectedReason: row.rejectedReason,
    artistConsentConfirmed: row.artistConsentConfirmed,
    consentScopeNote: row.consentScopeNote,
    version: row.version,
    provenance: row.provenance,
    needsReapproval: row.status === "approved" && row.approvedFingerprint !== currentFingerprint,
    usableForPromotion: row.artwork ? row.artwork.isPublic : false,
    gallery: row.galleryTarget,
    artwork: row.artwork,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeContactEvent(row: {
  id: string;
  enrollmentId: string;
  draftId: string;
  galleryTargetId: string;
  artworkId: string | null;
  draftVersion: number;
  channel: string;
  recipient: string;
  sentAt: Date;
  operatorEmail: string;
  result: string;
  followUpAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  galleryTarget: { id: string; galleryName: string; sourceType: string; sourceId: string };
  artwork: { id: string; title: string | null; caption: string | null; isPublic: boolean } | null;
  draft: { id: string; version: number; subject: string | null; status: string };
}) {
  return {
    id: row.id,
    enrollmentId: row.enrollmentId,
    draftId: row.draftId,
    galleryTargetId: row.galleryTargetId,
    artworkId: row.artworkId,
    draftVersion: row.draftVersion,
    channel: row.channel,
    recipient: row.recipient,
    sentAt: row.sentAt.toISOString(),
    operatorEmail: row.operatorEmail,
    result: row.result,
    followUpAt: row.followUpAt?.toISOString() ?? null,
    notes: row.notes,
    gallery: row.galleryTarget,
    artwork: row.artwork,
    draft: row.draft,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
