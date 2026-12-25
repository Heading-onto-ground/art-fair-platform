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
