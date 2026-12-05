import { nativeInstagramGalleryEnabled } from "@/lib/gallery/nativeGate";

export type GallerySourceKind =
  | "ROB_DIRECT_ARTWORK"
  | "ROB_PORTFOLIO_ARTWORK"
  | "AUTHORIZED_INSTAGRAM_IMAGE"
  | "AUTHORIZED_INSTAGRAM_VIDEO_THUMBNAIL"
  | "OFFICIAL_INSTAGRAM_EMBED"
  | "LOCAL_PREVIEW_ARTWORK";

export type GalleryRenderKind = "NATIVE_ARTWORK_CARD" | "OFFICIAL_EMBED" | "SAFE_FALLBACK" | "HIDDEN";

export type GalleryMediaInput = {
  source: GallerySourceKind;
  isPublic?: boolean;
  inPortfolio?: boolean;
  publicConsent?: boolean;
  nativeCardConsent?: boolean;
  connectionActive?: boolean;
  deleted?: boolean;
  expired?: boolean;
  imageAvailable?: boolean;
  permalink?: string | null;
};

export type GalleryMediaDecision = {
  render: GalleryRenderKind;
  feedEligible: boolean;
};

export type GalleryMediaEnv = {
  production: boolean;
  nativeInstagram?: boolean;
};

function embedAllowed(input: GalleryMediaInput): boolean {
  return Boolean(input.permalink) && input.publicConsent === true && input.connectionActive !== false && input.deleted !== true;
}

export function resolveGalleryMedia(input: GalleryMediaInput, env: GalleryMediaEnv): GalleryMediaDecision {
  if (input.deleted) return { render: "HIDDEN", feedEligible: false };

  if (input.source === "LOCAL_PREVIEW_ARTWORK") {
    if (env.production || !input.imageAvailable) return { render: "HIDDEN", feedEligible: false };
    return { render: "NATIVE_ARTWORK_CARD", feedEligible: false };
  }

  if (input.source === "ROB_DIRECT_ARTWORK") {
    if (input.isPublic === true && input.imageAvailable) return { render: "NATIVE_ARTWORK_CARD", feedEligible: false };
    return { render: "HIDDEN", feedEligible: false };
  }

  if (input.source === "ROB_PORTFOLIO_ARTWORK") {
    if (input.isPublic === true && input.inPortfolio === true && input.imageAvailable) {
      return { render: "NATIVE_ARTWORK_CARD", feedEligible: false };
    }
    return { render: "HIDDEN", feedEligible: false };
  }

  if (input.source === "OFFICIAL_INSTAGRAM_EMBED") {
    return embedAllowed(input)
      ? { render: "OFFICIAL_EMBED", feedEligible: true }
      : { render: "HIDDEN", feedEligible: false };
  }

  const nativeOn = env.nativeInstagram ?? nativeInstagramGalleryEnabled();
  const nativeReady =
    nativeOn &&
    input.publicConsent === true &&
    input.nativeCardConsent === true &&
    input.connectionActive === true &&
    input.imageAvailable === true &&
    input.expired !== true &&
    input.isPublic !== false;

  if (nativeReady) return { render: "NATIVE_ARTWORK_CARD", feedEligible: true };
  if (input.expired && embedAllowed(input)) return { render: "SAFE_FALLBACK", feedEligible: true };
  if (embedAllowed(input)) return { render: "OFFICIAL_EMBED", feedEligible: true };
  return { render: "HIDDEN", feedEligible: false };
}
