import { NextResponse } from "next/server";
import { findUserByEmailRole, getProfileByUserId } from "@/lib/auth";
import { isAccountRole, type AccountRole } from "@/lib/accountRole";
import { sendWelcomeEmail } from "@/lib/email";
import { verifyByToken } from "@/lib/emailVerification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VerificationLang = "en" | "ko" | "ja" | "fr";

function verificationLang(value: string | null): VerificationLang | null {
  const lang = String(value || "").trim().toLowerCase();
  if (lang.startsWith("ko")) return "ko";
  if (lang.startsWith("ja")) return "ja";
  if (lang.startsWith("fr")) return "fr";
  if (lang.startsWith("en")) return "en";
  return null;
}

function redirectToLogin(
  status: "success" | "expired" | "invalid" | "server",
  role?: AccountRole | null,
  lang?: VerificationLang | null
) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://rob-roleofbridge.com";
  const url = new URL("/login", appUrl);
  url.searchParams.set("verified", status);
  if (role) url.searchParams.set("role", role);
  if (lang) url.searchParams.set("lang", lang);
  return NextResponse.redirect(url);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = String(url.searchParams.get("token") || "").trim();
  const email = String(url.searchParams.get("email") || "").trim().toLowerCase();
  const roleValue = String(url.searchParams.get("role") || "").trim();
  const lang = verificationLang(url.searchParams.get("lang"));
  const role = isAccountRole(roleValue) ? roleValue : null;
  try {
    if (!token || !email || !role) {
      return redirectToLogin("invalid", role, lang);
    }

    const result = await verifyByToken({ token, email, role });
    if (!result.ok) {
      return redirectToLogin(result.reason === "expired" ? "expired" : "invalid", role, lang);
    }

    if (!result.alreadyVerified) {
      const user = await findUserByEmailRole(email, role);
      if (user) {
        const profile = await getProfileByUserId(user.id).catch(() => null);
        const name = String((profile as { name?: string } | null)?.name || "");
        sendWelcomeEmail({ to: email, role, name, lang: lang || "en" }).catch(() => null);
      }
    }
    return redirectToLogin("success", role, lang);
  } catch (e) {
    console.error("GET /api/auth/verify failed:", e);
    return redirectToLogin("server", role, lang);
  }
}
