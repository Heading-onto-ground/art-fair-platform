import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "fs";
import path from "path";

const mocks = vi.hoisted(() => ({
  findUserByEmailRole: vi.fn(),
  verifyPassword: vi.fn(),
  createSignedSessionValue: vi.fn(() => "signed-session"),
  getProfileByUserId: vi.fn(async () => ({ name: "Example" })),
  getEmailVerificationState: vi.fn(),
  createOrRefreshVerificationToken: vi.fn(),
  verifyByToken: vi.fn(),
  sendVerificationEmail: vi.fn(async () => ({ ok: true })),
  sendWelcomeEmail: vi.fn(async () => ({ ok: true })),
  sendPlatformEmail: vi.fn(async () => ({ ok: true })),
  findUnique: vi.fn(),
  upsert: vi.fn(async () => ({})),
  findOtp: vi.fn(),
  updateOtp: vi.fn(async () => ({})),
  updateUser: vi.fn(async () => ({})),
}));

vi.mock("@/lib/auth", () => ({
  findUserByEmailRole: mocks.findUserByEmailRole,
  verifyPassword: mocks.verifyPassword,
  createSignedSessionValue: mocks.createSignedSessionValue,
  getProfileByUserId: mocks.getProfileByUserId,
}));

vi.mock("@/lib/emailVerification", () => ({
  getEmailVerificationState: mocks.getEmailVerificationState,
  createOrRefreshVerificationToken: mocks.createOrRefreshVerificationToken,
  verifyByToken: mocks.verifyByToken,
}));

vi.mock("@/lib/email", () => ({
  detectEmailLang: () => "ko",
  sendVerificationEmail: mocks.sendVerificationEmail,
  sendWelcomeEmail: mocks.sendWelcomeEmail,
  sendPlatformEmail: mocks.sendPlatformEmail,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.findUnique, update: mocks.updateUser },
    passwordResetOtp: { upsert: mocks.upsert, findUnique: mocks.findOtp, update: mocks.updateOtp, findFirst: mocks.findOtp },
    $executeRawUnsafe: vi.fn(async () => 1),
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
  },
}));

import { POST as login } from "@/app/api/auth/login/route";
import { GET as verify } from "@/app/api/auth/verify/route";
import { POST as resend } from "@/app/api/auth/verify/resend/route";
import { NextRequest } from "next/server";
import { POST as requestReset } from "@/app/api/auth/password-reset/request/route";
import { POST as verifyReset } from "@/app/api/auth/password-reset/verify/route";
import { authErrorMessage } from "@/lib/authMessages";

const roles = ["artist", "gallery", "curator"] as const;

function loginRequest(role: string) {
  return new Request("https://rob-roleofbridge.com/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `198.51.100.${role.length}` },
    body: JSON.stringify({ role, email: `${role}@example.com`, password: "secret12" }),
  });
}

describe("auth verification routes", () => {
  beforeEach(() => {
    process.env.DATABASE_URL ||= "postgres://127.0.0.1/rob_auth_test";
    vi.clearAllMocks();
    mocks.verifyPassword.mockReturnValue(true);
    mocks.findUserByEmailRole.mockImplementation(async (email: string, role: string) => ({ id: `${role}-user`, email, role }));
    mocks.createSignedSessionValue.mockReturnValue("signed-session");
  });

  it("does not replace a verification token when login is repeated", async () => {
    const source = readFileSync(path.join(process.cwd(), "app/api/auth/login/route.ts"), "utf8");
    expect(source).not.toContain("createOrRefreshVerificationToken");
    for (const role of roles) {
      mocks.getEmailVerificationState.mockResolvedValueOnce({
        exists: true,
        verified: false,
        expired: false,
        expiresAt: new Date(Date.now() + 60_000),
        updatedAt: new Date(Date.now() - 10 * 60_000),
      });
      const res = await login(loginRequest(role));
      const body = await res.json();
      expect(res.status).toBe(403);
      expect(body.error).toBe("email not verified");
      expect(body.autoResent).toBe(false);
    }
    expect(mocks.createOrRefreshVerificationToken).not.toHaveBeenCalled();
  });

  it.each(roles)("issues a session cookie for a verified %s", async (role) => {
    mocks.getEmailVerificationState.mockResolvedValue({
      exists: true,
      verified: true,
      expired: false,
      expiresAt: new Date(),
      updatedAt: new Date(),
    });
    const res = await login(loginRequest(role));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("afp_session=");
    expect(mocks.createOrRefreshVerificationToken).not.toHaveBeenCalled();
  });

  it.each(roles)("accepts a %s verification link and returns that role", async (role) => {
    mocks.verifyByToken.mockResolvedValue({ ok: true, alreadyVerified: false });
    const res = await verify(new Request(
      `https://rob-roleofbridge.com/api/auth/verify?token=abc&email=${role}%40example.com&role=${role}&lang=ko`
    ));
    expect(res.status).toBe(307);
    const location = res.headers.get("location") || "";
    expect(location).toContain("verified=success");
    expect(location).toContain(`role=${role}`);
    expect(location).toContain("lang=ko");
    expect(mocks.verifyByToken).toHaveBeenCalledWith({
      token: "abc",
      email: `${role}@example.com`,
      role,
    });
    expect(mocks.sendWelcomeEmail).toHaveBeenCalledWith(expect.objectContaining({ role, lang: "ko" }));
  });

  it("distinguishes expired, invalid, and server verification results", async () => {
    mocks.verifyByToken.mockResolvedValueOnce({ ok: false, reason: "expired" });
    const expired = await verify(new Request("https://rob-roleofbridge.com/api/auth/verify?token=old&email=artist%40example.com&role=artist"));
    expect(expired.headers.get("location")).toContain("verified=expired");

    mocks.verifyByToken.mockResolvedValueOnce({ ok: false, reason: "invalid" });
    const invalid = await verify(new Request("https://rob-roleofbridge.com/api/auth/verify?token=bad&email=artist%40example.com&role=artist"));
    expect(invalid.headers.get("location")).toContain("verified=invalid");

    const rejected = await verify(new Request("https://rob-roleofbridge.com/api/auth/verify?token=bad&email=artist%40example.com&role=visitor"));
    expect(rejected.headers.get("location")).toContain("verified=invalid");
    expect(mocks.verifyByToken).toHaveBeenCalledTimes(2);
  });

  it.each(roles)("resends a verification email for %s only from the resend route", async (role) => {
    mocks.getEmailVerificationState.mockResolvedValue({
      exists: true,
      verified: false,
      expired: true,
      expiresAt: new Date(Date.now() - 1000),
      updatedAt: new Date(Date.now() - 60 * 60_000),
    });
    mocks.createOrRefreshVerificationToken.mockResolvedValue({
      token: "fresh-token",
      expiresAt: new Date(Date.now() + 86_400_000),
      alreadyVerified: false,
    });
    const res = await resend(new Request("https://rob-roleofbridge.com/api/auth/verify/resend", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `203.0.113.${role.length}` },
      body: JSON.stringify({ email: `${role}@example.com`, role, lang: "ko" }),
    }));
    expect(res.status).toBe(200);
    expect(mocks.sendVerificationEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: `${role}@example.com`,
      role,
      lang: "ko",
      verifyUrl: expect.stringContaining(`https://rob-roleofbridge.com/api/auth/verify?token=fresh-token&email=${encodeURIComponent(`${role}@example.com`)}&role=${role}`),
    }));
  });

  it("keeps a fresh verification link when resend is requested again immediately", async () => {
    mocks.getEmailVerificationState.mockResolvedValue({
      exists: true,
      verified: false,
      expired: false,
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: new Date(),
    });
    const res = await resend(new Request("https://rob-roleofbridge.com/api/auth/verify/resend", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.50" },
      body: JSON.stringify({ email: "artist@example.com", role: "artist" }),
    }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.alreadySent).toBe(true);
    expect(mocks.createOrRefreshVerificationToken).not.toHaveBeenCalled();
  });

  it("does not refresh a token after the address is already verified", async () => {
    mocks.getEmailVerificationState.mockResolvedValue({
      exists: true,
      verified: true,
      expired: false,
      expiresAt: new Date(),
      updatedAt: new Date(0),
    });
    const res = await resend(new Request("https://rob-roleofbridge.com/api/auth/verify/resend", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.60" },
      body: JSON.stringify({ email: "gallery@example.com", role: "gallery" }),
    }));
    const body = await res.json();
    expect(body.message).toBe("already verified");
    expect(mocks.createOrRefreshVerificationToken).not.toHaveBeenCalled();
  });

  it.each(roles)("sends a password reset code for %s and not for an unknown account", async (role) => {
    mocks.findUnique.mockResolvedValueOnce({ id: "user", role });
    const sent = await requestReset(new NextRequest("https://rob-roleofbridge.com/api/auth/password-reset/request", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `192.0.2.${role.length}` },
      body: JSON.stringify({ email: `${role}@example.com`, role }),
    }));
    expect(sent.status).toBe(200);
    expect(mocks.sendPlatformEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: `${role}@example.com`,
      emailType: "password_reset_otp",
    }));

    mocks.findUnique.mockResolvedValueOnce(null);
    mocks.sendPlatformEmail.mockClear();
    const hidden = await requestReset(new NextRequest("https://rob-roleofbridge.com/api/auth/password-reset/request", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `192.0.2.${role.length + 10}` },
      body: JSON.stringify({ email: `missing-${role}@example.com`, role }),
    }));
    expect(hidden.status).toBe(200);
    expect(mocks.sendPlatformEmail).not.toHaveBeenCalled();
  });

  it("rejects a curator reset code that does not match and accepts the role", async () => {
    mocks.findOtp.mockResolvedValue({
      otpHash: "not-the-code",
      otpExpiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
    });
    const res = await verifyReset(new NextRequest("https://rob-roleofbridge.com/api/auth/password-reset/verify", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "192.0.2.40" },
      body: JSON.stringify({ email: "curator@example.com", role: "curator", otp: "000000" }),
    }));
    expect(res.status).toBe(400);
    expect(mocks.updateOtp).toHaveBeenCalled();
  });

  it("localizes the auth errors in Korean and English without changing the codes", () => {
    expect(authErrorMessage("email not verified", "ko")).toContain("이메일 인증이 완료되지 않았습니다");
    expect(authErrorMessage("user exists", "ko")).toContain("이미 가입된 계정입니다");
    expect(authErrorMessage("invalid credentials", "en")).toContain("password");
    expect(authErrorMessage("invalid verification link", "ko")).toContain("유효하지 않은");
    expect(authErrorMessage("expired verification link", "en")).toContain("expired");
    expect(authErrorMessage("failed to send email", "ko")).toContain("인증 메일");
    expect(authErrorMessage("email not verified", "en")).not.toBe("email not verified");
  });
});
