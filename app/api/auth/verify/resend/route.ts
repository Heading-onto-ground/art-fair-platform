import { NextResponse } from "next/server";
import { findUserByEmailRole } from "@/lib/auth";
import { isAccountRole } from "@/lib/accountRole";
import { sendVerificationEmail, detectEmailLang } from "@/lib/email";
import { createOrRefreshVerificationToken, getEmailVerificationState } from "@/lib/emailVerification";
import { consumeRateLimit, getClientIp } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESEND_COOLDOWN_MS = 2 * 60 * 1000;
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const RESEND_MAX = 5;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const email = String(body?.email || "").trim().toLowerCase();
    const role = String(body?.role || "").trim();
    const lang = detectEmailLang(String(body?.lang || req.headers.get("accept-language") || "en"));

    if (!email || !isAccountRole(role)) {
      return NextResponse.json({ ok: false, error: "invalid request" }, { status: 400 });
    }

    const ip = getClientIp(req);
    const rate = consumeRateLimit({
      key: `auth-verify-resend:${ip}:${email}:${role}`,
      max: RESEND_MAX,
      windowMs: RESEND_WINDOW_MS,
    });
    if (!rate.allowed) {
      const retryAfter = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        { ok: false, error: "too many requests", retryAfterSeconds: retryAfter },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

    const user = await findUserByEmailRole(email, role);
    if (!user) {
      return NextResponse.json({ ok: false, error: "user not found" }, { status: 404 });
    }

    const state = await getEmailVerificationState({ email, role });
    if (state.exists && state.verified) {
      return NextResponse.json({ ok: true, message: "already verified" });
    }

    const lastUpdatedAt = state.updatedAt?.getTime?.() || 0;
    const cooldownPassed = !state.exists || Date.now() - lastUpdatedAt >= RESEND_COOLDOWN_MS;
    if (state.exists && !state.expired && !cooldownPassed) {
      return NextResponse.json({
        ok: true,
        alreadySent: true,
        message: "verification email already sent",
      });
    }

    const issued = await createOrRefreshVerificationToken({ email, role });
    if (issued.alreadyVerified || !issued.token) {
      return NextResponse.json({ ok: true, message: "already verified" });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://rob-roleofbridge.com";
    const verifyUrl = `${appUrl}/api/auth/verify?token=${encodeURIComponent(issued.token)}&email=${encodeURIComponent(email)}&role=${encodeURIComponent(role)}&lang=${encodeURIComponent(lang)}`;
    const sent = await sendVerificationEmail({
      to: email,
      role,
      verifyUrl,
      lang,
    });
    if (!sent.ok) {
      return NextResponse.json(
        { ok: false, error: sent.error || "failed to send email" },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("POST /api/auth/verify/resend failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
