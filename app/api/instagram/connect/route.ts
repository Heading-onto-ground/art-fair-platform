import { NextRequest, NextResponse } from "next/server";
import { normalizeOAuthLocale, signOAuthState } from "@/lib/instagram/security";
import { loadInstagramConfig, oauthStateSecret } from "@/lib/instagram/config";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { getInstagramAuthProvider, resolveLoginProviderKind } from "@/lib/instagram/providers";
import { splitLocalePath } from "@/lib/history/localeUrl";
import { ROB_LOCALE_COOKIE } from "@/lib/history/locale";

export const dynamic = "force-dynamic";

function localeFromRequest(req: NextRequest) {
  const fromQuery = normalizeOAuthLocale(req.nextUrl.searchParams.get("locale"));
  if (fromQuery) return fromQuery;
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const { locale } = splitLocalePath(new URL(referer).pathname);
      const normalized = normalizeOAuthLocale(locale);
      if (normalized) return normalized;
    } catch {
      // Fall back to the saved language.
    }
  }
  return normalizeOAuthLocale(req.cookies.get(ROB_LOCALE_COOKIE)?.value);
}

/** GET /api/instagram/connect — start OAuth (mock redirects locally when unconfigured). */
export async function GET(req: NextRequest) {
  const auth = await requireArtistProfile();
  if (!auth.ok) return auth.response;
  const config = loadInstagramConfig();
  if (!config) {
    return NextResponse.json({ error: "instagram_not_configured" }, { status: 503 });
  }

  const locale = localeFromRequest(req);
  const state = signOAuthState(auth.artist.id, oauthStateSecret(), new Date(), locale);
  const redirect = new URL(config.redirectUri);
  redirect.searchParams.set("state", state);

  let provider;
  try {
    provider = getInstagramAuthProvider();
  } catch {
    return NextResponse.json({ error: "instagram_not_configured" }, { status: 503 });
  }
  if (!provider) {
    return NextResponse.json({ error: "instagram_provider_missing" }, { status: 503 });
  }

  let response: NextResponse;
  if (config.mockOAuth) {
    const mockCode =
      resolveLoginProviderKind() === "unified_login" ? "mock_unified_success" : "mock_oauth_success";
    redirect.searchParams.set("code", mockCode);
    response = NextResponse.redirect(redirect.toString());
  } else {
    const url = provider.buildAuthorizeUrl({
      clientId: config.appId,
      redirectUri: config.redirectUri,
      state,
    });
    response = NextResponse.redirect(url);
  }
  response.cookies.set("rob_instagram_oauth", state, {
    httpOnly: true,
    secure: new URL(req.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/instagram",
    maxAge: 10 * 60,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
