import { NextRequest, NextResponse } from "next/server";
import { localeSimulationEnabled } from "@/lib/i18n/simulation";
import { aliasSlugRedirect } from "@/lib/history/identity";
import type { HistoryLocale } from "@/lib/history/locale";
import { splitLocalePath, withLocalePrefix } from "@/lib/history/localeUrl";
import { legacyNoindexPath, PROTECTED_PREFIXES } from "@/lib/routes";

// Admin routes (require admin session cookie)
const ADMIN_PREFIX = "/admin";
const ADMIN_LOGIN = "/admin/login";

// Auth pages — always allow access.
// Rationale: cookie presence alone does not guarantee a valid session,
// and strict redirect here can lock users out of the login screen.
const AUTH_PATHS = ["/login", "/forgot-password", "/reset-password"];

async function previewDigest(password: string) {
  const data = new TextEncoder().encode(`rob-preview:${password}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function previewAccessResponse(req: NextRequest): Promise<NextResponse | null> {
  const { path } = splitLocalePath(req.nextUrl.pathname);
  const publicReviewPath =
    path === "/privacy" ||
    path === "/terms" ||
    path === "/data-deletion" ||
    path.startsWith("/data-deletion/") ||
    path === "/api/instagram/data-deletion" ||
    path === "/api/instagram/deauthorize";
  if (publicReviewPath) return null;
  const password = process.env.PREVIEW_ACCESS_PASSWORD || "";
  if (!password) {
    return new NextResponse("Preview access is not configured.", { status: 401 });
  }
  const expected = await previewDigest(password);
  if (req.cookies.get("rob_preview_ok")?.value === expected) return null;
  if (req.method === "POST") {
    const form = await req.formData().catch(() => null);
    if (form?.get("password") === password) {
      const response = NextResponse.redirect(req.nextUrl, 303);
      response.cookies.set("rob_preview_ok", expected, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return response;
    }
  }
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "preview authentication required" }, { status: 401 });
  }
  const html = `<!doctype html><html><head><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROB preview</title></head><body style="margin:0;background:#F7F6F2;color:#181818;font-family:Georgia,serif"><main style="max-width:420px;margin:12vh auto;padding:24px"><p style="letter-spacing:.14em;text-transform:uppercase;font:12px sans-serif">ROB preview</p><h1 style="font-weight:400;font-size:42px;margin:12px 0">This preview is private.</h1><form method="post"><input name="password" type="password" required autocomplete="current-password" style="width:100%;box-sizing:border-box;border:1px solid #DAD6CE;background:#fff;padding:12px;font:16px sans-serif"><button style="margin-top:12px;border:0;background:#181818;color:#F7F6F2;padding:12px 16px;font:12px sans-serif;letter-spacing:.08em;text-transform:uppercase">Enter</button></form></main></body></html>`;
  return new NextResponse(html, { status: 401, headers: { "content-type": "text/html; charset=utf-8" } });
}

function applySecurityHeaders(res: NextResponse, isProduction: boolean, allowFraming = false) {
  if (allowFraming) {
    // Embed widget pages must be iframe-able from any site.
    // CSP frame-ancestors takes precedence over X-Frame-Options in modern browsers.
    res.headers.set("Content-Security-Policy", "frame-ancestors *");
  } else {
    res.headers.set("X-Frame-Options", "SAMEORIGIN");
  }
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (isProduction) {
    res.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  }
  if (process.env.VERCEL_ENV === "preview") {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

function edgeCountry(req: NextRequest): string | null {
  if (localeSimulationEnabled()) {
    const simulated = req.cookies.get("rob_country_sim")?.value?.toUpperCase();
    if (simulated && /^[A-Z]{2}$/.test(simulated)) return simulated;
  }
  const header = req.headers.get("x-vercel-ip-country");
  if (header && /^[A-Za-z]{2}$/.test(header)) return header.toUpperCase();
  const geo = req.geo?.country;
  if (geo && /^[A-Za-z]{2}$/.test(geo)) return geo.toUpperCase();
  return null;
}

function forwardHeaders(req: NextRequest, locale: HistoryLocale | null, path: string) {
  const requestHeaders = new Headers(req.headers);
  const country = edgeCountry(req);
  if (country) requestHeaders.set("x-vercel-ip-country", country);
  requestHeaders.set("x-rob-path", path || "/");
  if (locale) {
    requestHeaders.set("x-rob-locale", locale);
    requestHeaders.set("x-rob-locale-pinned", "1");
  }
  return requestHeaders;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isProduction = process.env.NODE_ENV === "production";
  if (process.env.VERCEL_ENV === "preview") {
    const blocked = await previewAccessResponse(req);
    if (blocked) return applySecurityHeaders(blocked, isProduction);
  }
  const { locale, path } = splitLocalePath(pathname);

  const artistPath = path.match(/^\/artists\/([^/]+)$/);
  if (artistPath) {
    let requested = artistPath[1];
    try {
      requested = decodeURIComponent(requested);
    } catch {
      requested = artistPath[1];
    }
    const canonical = aliasSlugRedirect(requested);
    if (canonical) {
      const url = req.nextUrl.clone();
      url.pathname = withLocalePrefix(`/artists/${canonical}`, locale);
      return applySecurityHeaders(NextResponse.redirect(url, 308), isProduction);
    }
  }

  const nextFor = (allowFraming = false) => {
    const requestHeaders = forwardHeaders(req, locale, path);
    // Explicit /en and /ko stay on that language. Country never redirects them.
    const response = locale
      ? NextResponse.rewrite((() => {
          const url = req.nextUrl.clone();
          url.pathname = path;
          return url;
        })(), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
    if (path === "/research" || path.startsWith("/research/")) response.headers.set("X-Robots-Tag", "noindex, nofollow");
    else if (legacyNoindexPath(path)) response.headers.set("X-Robots-Tag", "noindex, follow");
    return applySecurityHeaders(response, isProduction, allowFraming);
  };

  // ── Embeddable widget routes (public, iframe-able) ────────────────────────
  if (path.startsWith("/embed/")) {
    return nextFor(true);
  }

  const hasSession = req.cookies.has("afp_session");
  const hasAdminSession = req.cookies.has("afp_admin_session");
  const isAdminArtistPreview =
    path === "/artist/me" &&
    req.nextUrl.searchParams.get("adminView") === "1";

  // ── Admin routes ──────────────────────────────────────────────────────────
  if (path.startsWith(ADMIN_PREFIX) && path !== ADMIN_LOGIN) {
    if (!hasAdminSession) {
      return applySecurityHeaders(
        NextResponse.redirect(new URL(ADMIN_LOGIN, req.url)),
        isProduction
      );
    }
    return nextFor();
  }

  // ── Auth pages ─────────────────────────────────────────────────────────────
  if (AUTH_PATHS.some((p) => path === p)) {
    return nextFor();
  }

  // ── Protected user routes ─────────────────────────────────────────────────
  if (PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    // Allow admin read-only preview on artist page when admin session exists.
    if (isAdminArtistPreview && hasAdminSession) {
      return nextFor();
    }
    if (!hasSession) {
      const loginUrl = new URL(withLocalePrefix("/login", locale), req.url);
      // Preserve the destination so login can redirect back after auth
      if (path !== "/") {
        loginUrl.searchParams.set("redirect", path);
      }
      return applySecurityHeaders(NextResponse.redirect(loginUrl), isProduction);
    }
    return nextFor();
  }

  return nextFor();
}

export const config = {
  // Skip middleware for static assets (files with extensions), Next internals, and API routes.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*|\\.well-known/workflow).*)"],
};
