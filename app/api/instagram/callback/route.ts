import { NextRequest, NextResponse } from "next/server";
import { readSignedOAuthState } from "@/lib/instagram/security";
import { loadInstagramConfig, oauthStateSecret } from "@/lib/instagram/config";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { AUTO_SYNC_PAGE } from "@/lib/instagram/autoSync";
import { connectFromOAuthCode, runManualSync } from "@/lib/instagram/connectionService";
import { getInstagramStore } from "@/lib/instagram/store";
import { prefixPublicPath } from "@/lib/history/localeUrl";
import { ROB_LOCALE_COOKIE, type HistoryLocale } from "@/lib/history/locale";

export const dynamic = "force-dynamic";

function artistMeRedirect(req: NextRequest, query: string, locale: HistoryLocale | null) {
  const path = prefixPublicPath(`/artist/me?${query}`, locale);
  const response = NextResponse.redirect(new URL(path, req.url));
  if (locale) {
    response.cookies.set(ROB_LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
      secure: new URL(req.url).protocol === "https:",
    });
    response.cookies.set("rob_locale_src", "user", {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
      secure: new URL(req.url).protocol === "https:",
    });
  }
  response.cookies.set("rob_instagram_oauth", "", {
    httpOnly: true,
    secure: new URL(req.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/instagram",
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

function safeReason(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  return /^[a-z][a-z0-9_]{0,63}$/.test(message) ? message : fallback;
}

/** GET /api/instagram/callback */
export async function GET(req: NextRequest) {
  const auth = await requireArtistProfile();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const oauthError = url.searchParams.get("error");
  const signed = readSignedOAuthState(state, oauthStateSecret());
  const locale = signed?.userId === auth.artist.id ? signed.locale : null;

  const config = loadInstagramConfig();
  if (!config) {
    return artistMeRedirect(req, "instagram=error&reason=not_configured", locale);
  }

  const browserState = req.cookies.get("rob_instagram_oauth")?.value;
  if (!signed || signed.userId !== auth.artist.id || !browserState || browserState !== state) {
    return artistMeRedirect(req, "instagram=error&reason=invalid_state", locale);
  }
  if (oauthError) {
    const reason = /^[a-z][a-z0-9_]{0,63}$/.test(oauthError) ? oauthError : "authorization_denied";
    return artistMeRedirect(req, `instagram=error&reason=${encodeURIComponent(reason)}`, locale);
  }
  if (!code) {
    return artistMeRedirect(req, "instagram=error&reason=invalid_state", locale);
  }

  const store = (() => {
    try {
      return getInstagramStore();
    } catch {
      return null;
    }
  })();
  if (!store) return artistMeRedirect(req, "instagram=error&reason=not_configured", locale);

  try {
    await connectFromOAuthCode(store, { artistProfileId: auth.artist.id, code });
  } catch (e) {
    return artistMeRedirect(req, `instagram=error&reason=${encodeURIComponent(safeReason(e, "connect_failed"))}`, locale);
  }

  try {
    // The service reserves every call from the same daily budget as manual and automatic sync.
    await runManualSync(store, auth.artist.id, { budget: AUTO_SYNC_PAGE, usageSource: "oauth" });
    return artistMeRedirect(req, "instagram=connected&tab=works", locale);
  } catch (e) {
    return artistMeRedirect(
      req,
      `instagram=connected&tab=works&sync_error=${encodeURIComponent(safeReason(e, "sync_failed"))}`,
      locale,
    );
  }
}
