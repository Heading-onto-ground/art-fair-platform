"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import TopBar from "@/app/components/TopBar";
import { PasswordInput } from "@/app/components/ui/PasswordInput";
import { useLanguage } from "@/lib/useLanguage";
import { usePublicHref } from "@/app/components/history/LocaleUrl";
import { t } from "@/lib/translate";
import { F, S } from "@/lib/design";
import { clearMeCache } from "@/lib/authClient";

type Role = "artist" | "gallery" | "curator";
type MeResponse = { session: { userId: string; role: Role; email?: string } | null; profile: any | null };

function allowsReturn(redirectTo: string, role: string | null | undefined) {
  if (!redirectTo.startsWith("/") || redirectTo.startsWith("//") || redirectTo.includes("..") || redirectTo.includes("\\")) {
    return false;
  }
  if (redirectTo.startsWith("/pro/")) return true;
  if (role === "artist" && (redirectTo.startsWith("/exhibitions") || redirectTo.startsWith("/artist") || redirectTo.startsWith("/community"))) return true;
  if (role === "gallery" && redirectTo.startsWith("/gallery")) return true;
  if (role === "curator" && redirectTo.startsWith("/curator")) return true;
  return false;
}

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang } = useLanguage();
  const publicHref = usePublicHref();
  const [role, setRole] = useState<Role>("artist");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [artistId, setArtistId] = useState("");
  const [galleryId, setGalleryId] = useState("");
  const [name, setName] = useState("");
  const [startedYear, setStartedYear] = useState("");
  const [genre, setGenre] = useState("");
  const [instagram, setInstagram] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [address, setAddress] = useState("");
  const [foundedYear, setFoundedYear] = useState("");
  const [curatorId, setCuratorId] = useState("");
  const [curatorType, setCuratorType] = useState<"independent" | "institutional">("independent");
  const [organization, setOrganization] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);

  const zhLine: Record<string, [string, string]> = {
    "Email verified. You can now sign in.": ["邮箱已验证。现在可以登录。", "電子郵件已驗證。現在可以登入。"],
    "Verification link expired. Please resend verification email.": ["验证链接已过期。请重新发送验证邮件。", "驗證連結已過期。請重新發送驗證郵件。"],
    "Invalid verification link.": ["验证链接无效。", "驗證連結無效。"],
    "Enter your email first.": ["请先输入邮箱。", "請先輸入電子郵件。"],
    "Curator": ["策展人", "策展人"],
    "Curator ID": ["策展人 ID", "策展人 ID"],
    "Curator Type": ["策展人类型", "策展人類型"],
    "Independent": ["独立策展人", "獨立策展人"],
    "Institutional": ["机构策展人", "機構策展人"],
    "Organization": ["所属机构", "所屬機構"],
    "Resend Verification Email": ["重新发送验证邮件", "重新發送驗證郵件"],
    "Forgot your password?": ["忘记密码？", "忘記密碼？"],
  };
  const tr = (en: string, ko: string, ja: string, fr: string) => {
    if (lang === "ko") return ko;
    if (lang === "ja") return ja;
    if (lang === "fr") return fr;
    const zh = zhLine[en];
    if (lang === "zh-Hans") return zh?.[0] ?? en;
    if (lang === "zh-Hant") return zh?.[1] ?? en;
    return en;
  };

  useEffect(() => {
    const roleParam = searchParams.get("role");
    if (roleParam === "artist" || roleParam === "gallery" || roleParam === "curator") setRole(roleParam);
    const redirectTo = searchParams.get("redirect");
    if (redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//") && !redirectTo.includes("..")) {
      fetch("/api/auth/me?lite=1", { cache: "no-store" })
        .then(r => r.json())
        .then((d: MeResponse) => {
          const r = d?.session?.role;
          if (allowsReturn(redirectTo, r)) router.replace(publicHref(redirectTo));
        })
        .catch(() => {});
    }
    const verified = searchParams.get("verified");
    if (verified === "success") {
      setInfo(tr("Email verified. You can now sign in.", "이메일 인증이 완료되었습니다. 이제 로그인할 수 있습니다.", "メール認証が完了しました。ログインできます。", "Email verifie. Vous pouvez maintenant vous connecter."));
      setMode("login");
    } else if (verified === "expired") {
      setErr(tr("Verification link expired. Please resend verification email.", "인증 링크가 만료되었습니다. 인증 메일을 다시 보내주세요.", "認証リンクの有効期限が切れました。認証メールを再送してください。", "Le lien de verification a expire. Veuillez renvoyer l'email de verification."));
      setMode("login");
    } else if (verified === "invalid") {
      setErr(tr("Invalid verification link.", "유효하지 않은 인증 링크입니다.", "無効な認証リンクです。", "Lien de verification invalide."));
      setMode("login");
    }
  }, [searchParams, lang]);

  const gotoByRole = (realRole: string | null | undefined) => {
    const redirectTo = searchParams.get("redirect");
    // Use redirect param if it's a valid path and role matches
    if (redirectTo && allowsReturn(redirectTo, realRole)) {
      router.push(publicHref(redirectTo));
      return;
    }
    if (realRole === "artist") router.push(publicHref("/"));
    else if (realRole === "gallery") router.push(publicHref("/gallery"));
    else if (realRole === "curator") router.push(publicHref("/curator"));
    else router.push(publicHref("/login"));
  };

  const gotoByServerSession = async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    const me = (await meRes.json().catch(() => null)) as MeResponse | null;
    gotoByRole(me?.session?.role);
  };

  const onLogin = async () => {
    setErr(null);
    setInfo(null);
    setNeedsVerification(false);
    const e = email.trim(), p = password.trim();
    if (!e) return setErr(t("login_email_required", lang));
    if (!p) return setErr(t("login_password_required", lang));
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, email: e, password: p }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const serverError = typeof data?.error === "string" ? data.error : null;
        if (serverError === "temporary_unavailable" || res.status === 503) {
          setErr(
            tr(
              "The service is temporarily busy. Please wait a moment and try again.",
              "서버가 일시적으로 바쁩니다. 잠시 후 다시 시도해 주세요.",
              "サーバーが一時的に混み合っています。しばらくしてから再試行してください。",
              "Le service est temporairement occupe. Veuillez reessayer dans un instant."
            )
          );
          return;
        }
        setErr(serverError ?? `Login failed (${res.status})`);
        if (serverError === "email not verified") {
          setNeedsVerification(true);
          if (data?.autoResent) {
            setInfo(
              tr(
                "A new verification email was sent. Please open the latest email.",
                "인증 메일을 새로 보냈습니다. 가장 최근 메일을 열어주세요.",
                "認証メールを再送しました。最新メールを開いてください。",
                "Un nouvel email de verification a ete envoye. Veuillez ouvrir le plus recent."
              )
            );
          } else if (data?.resendError) {
            setInfo(
              tr(
                `Could not auto-resend verification email (${String(data?.resendError)}). Please click 'Resend Verification Email'.`,
                `자동 재발송에 실패했습니다 (${String(data?.resendError)}). 아래 '인증 메일 다시 보내기'를 눌러주세요.`,
                `自動再送に失敗しました (${String(data?.resendError)})。下の「認証メールを再送」を押してください。`,
                `Le renvoi automatique a echoue (${String(data?.resendError)}). Veuillez cliquer sur 'Renvoyer l'email de verification'.`
              )
            );
          }
        }
        return;
      }
      // Invalidate any stale me-cache from a previous session, then redirect
      // using the login payload (avoid an extra /api/auth/me round trip).
      clearMeCache();
      const sessionRole = data?.session?.role;
      if (sessionRole) gotoByRole(sessionRole);
      else await gotoByServerSession();
    } catch { setErr(t("login_server_error", lang)); }
    finally { setLoading(false); }
  };

  const onSignup = async () => {
    setErr(null);
    setInfo(null);
    setNeedsVerification(false);
    const e = email.trim(), p = password.trim();
    if (!e) return setErr(t("login_email_required", lang));
    if (!p || p.length < 6) return setErr(t("login_password_min", lang));
    if (role === "artist" && (!artistId || !name || !startedYear || !genre)) return setErr(t("login_fill_required", lang));
    if (role === "gallery" && (!galleryId || !name || !address || !foundedYear || !instagram)) return setErr(t("login_fill_required", lang));
    if (role === "curator" && (!curatorId || !name || !curatorType)) return setErr(t("login_fill_required", lang));
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, email: e, password: p, artistId: role === "artist" ? artistId : undefined, galleryId: role === "gallery" ? galleryId : undefined, curatorId: role === "curator" ? curatorId : undefined, curatorType: role === "curator" ? curatorType : undefined, organization: role === "curator" ? organization : undefined, name, startedYear: role === "artist" ? Number(startedYear) : undefined, genre: role === "artist" ? genre : undefined, instagram, portfolioUrl: role === "artist" ? portfolioUrl : undefined, address: role === "gallery" ? address : undefined, foundedYear: role === "gallery" ? Number(foundedYear) : undefined }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) { setErr(data?.error ?? `Signup failed (${res.status})`); return; }
      if (data?.requiresEmailVerification) {
        if (data?.verificationEmailSent === false) {
          setNeedsVerification(true);
          setErr(
            tr(
              `Signup completed, but verification email could not be sent automatically (${String(data?.details || data?.error || "unknown")}).`,
              `가입은 완료되었지만 인증 메일 자동 발송에 실패했습니다 (${String(data?.details || data?.error || "unknown")}).`,
              `登録は完了しましたが、認証メールの自動送信に失敗しました (${String(data?.details || data?.error || "unknown")})。`,
              `L'inscription est terminee, mais l'envoi automatique de l'email de verification a echoue (${String(data?.details || data?.error || "unknown")}).`
            )
          );
          setInfo(
            tr(
              "Please click 'Resend Verification Email' below.",
              "아래 '인증 메일 다시 보내기' 버튼을 눌러주세요.",
              "下の「認証メールを再送」ボタンを押してください。",
              "Veuillez cliquer sur « Renvoyer l'email de verification » ci-dessous."
            )
          );
        } else {
          setInfo(
            tr(
              "Signup complete. Please check your email and verify your account before login.",
              "가입이 완료되었습니다. 로그인 전에 이메일 인증을 완료해주세요.",
              "登録が完了しました。ログイン前にメール認証を完了してください。",
              "Inscription terminee. Veuillez verifier votre email avant de vous connecter."
            )
          );
        }
        setMode("login");
        setPassword("");
        return;
      }
      setInfo(
        tr(
          "Signup complete. Please sign in.",
          "가입이 완료되었습니다. 로그인해주세요.",
          "登録が完了しました。ログインしてください。",
          "Inscription terminee. Veuillez vous connecter."
        )
      );
      setMode("login");
      setPassword("");
      return;
    } catch { setErr(t("login_server_error", lang)); }
    finally { setLoading(false); }
  };

  const onResendVerification = async () => {
    const e = email.trim();
    if (!e) {
      setErr(tr("Enter your email first.", "먼저 이메일을 입력해주세요.", "先にメールを入力してください。", "Veuillez d'abord saisir votre email."));
      return;
    }
    setResending(true);
    setErr(null);
    setInfo(null);
    setNeedsVerification(false);
    try {
      const res = await fetch("/api/auth/verify/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: e, role, lang }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErr(data?.error ?? "Failed to resend verification email");
        return;
      }
      setInfo(
        tr(
          "Verification email sent. Please check your inbox.",
          "인증 메일을 다시 보냈습니다. 받은편지함을 확인해주세요.",
          "認証メールを再送しました。受信トレイを確認してください。",
          "Email de verification renvoye. Veuillez verifier votre boite de reception."
        )
      );
    } catch {
      setErr(t("login_server_error", lang));
    } finally {
      setResending(false);
    }
  };

  const inp: React.CSSProperties = { width: "100%", padding: "12px 0", background: "transparent", border: "none", borderBottom: "1px solid #191919", color: "#191919", fontFamily: F, fontSize: 15, fontWeight: 400, outline: "none" };

  return (
    <>
      <TopBar />
      <style jsx global>{`
        @media (max-width: 480px) {
          .signup-fields > div[style*="gridTemplateColumns"] {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
      <main className="rob-shell" style={{ maxWidth: 460, padding: "48px 0 72px", minHeight: "calc(100vh - 60px)" }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <h1 style={{ fontFamily: F, fontSize: "clamp(28px, 4vw, 36px)", fontWeight: 500, color: "#191919", marginBottom: 12, letterSpacing: "-0.03em" }}>
            {mode === "login" ? t("login_welcome", lang) : t("login_create", lang)}
          </h1>
          <p style={{ fontFamily: F, fontSize: 13, fontWeight: 300, color: "#8A8580" }}>
            {mode === "login" ? t("login_signin_subtitle", lang) : t("login_signup_subtitle", lang)}
          </p>
        </div>

        <div className="login-card" style={{ background: "transparent", borderTop: "1px solid #D8D6D0", padding: "28px 0 0" }}>
          {/* Role toggle */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 0, marginBottom: 32 }}>
            {(["artist", "gallery", "curator"] as const).map((r) => (
              <button key={r} onClick={() => { setRole(r); setErr(null); }} style={{ padding: "14px", border: "1px solid #E8E3DB", background: role === r ? "#1A1A1A" : "transparent", color: role === r ? "#FDFBF7" : "#8A8580", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.12em", textTransform: "uppercase", cursor: "pointer", transition: "all 0.3s" }}>
                {r === "curator" ? tr("Curator", "큐레이터", "キュレーター", "Curateur") : t(r, lang)}
              </button>
            ))}
          </div>

          {/* Mode toggle */}
          <div style={{ display: "flex", gap: 24, marginBottom: 32, justifyContent: "center" }}>
            {(["login", "signup"] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} style={{ padding: "4px 0", border: "none", borderBottom: mode === m ? "1px solid #1A1A1A" : "1px solid transparent", background: "transparent", color: mode === m ? "#1A1A1A" : "#B0AAA2", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer" }}>
                {m === "login" ? t("login_signin", lang) : t("login_signup", lang)}
              </button>
            ))}
          </div>

          {err && (
            <p
              style={{
                marginTop: 0,
                marginBottom: 16,
                padding: "12px 16px",
                background: "rgba(139,74,74,0.06)",
                border: "1px solid rgba(139,74,74,0.2)",
                color: "#8B4A4A",
                fontFamily: F,
                fontSize: 12,
                fontWeight: 400,
              }}
            >
              {err}
            </p>
          )}

          <div className="signup-fields" style={{ display: "grid", gap: 18 }}>
            <Lbl label={t("email", lang)}><input value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("login_email_placeholder", lang)} autoComplete="email" style={inp} /></Lbl>
            <Lbl label={t("password", lang)}><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("login_password_placeholder", lang)} autoComplete="current-password" inputStyle={inp} onKeyDown={(e) => { if (e.key === "Enter" && mode === "login") onLogin(); }} /></Lbl>

            {mode === "signup" && (
              <>
                <div style={{ height: 1, background: "#E8E3DB", margin: "4px 0" }} />
                {role === "artist" ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                      <Lbl label={`${t("login_artist_id", lang)} *`}><input value={artistId} onChange={(e) => setArtistId(e.target.value)} placeholder="art-0001" style={inp} /></Lbl>
                      <Lbl label={`${t("name", lang)} *`}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={lang === "ko" ? "이름" : lang === "ja" ? "氏名" : lang === "zh-Hans" ? "姓名" : lang === "zh-Hant" ? "姓名" : "Full name"} style={inp} /></Lbl>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                      <Lbl label={`${t("login_start_year", lang)} *`}><input value={startedYear} onChange={(e) => setStartedYear(e.target.value)} placeholder="2018" style={inp} /></Lbl>
                      <Lbl label={`${t("login_genre", lang)} *`}><input value={genre} onChange={(e) => setGenre(e.target.value)} placeholder={lang === "ko" ? "회화" : lang === "ja" ? "絵画" : lang === "zh-Hans" ? "绘画" : lang === "zh-Hant" ? "繪畫" : "Painting"} style={inp} /></Lbl>
                    </div>
                    <Lbl label="Instagram"><input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@username" style={inp} /></Lbl>
                  </>
                ) : role === "gallery" ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                      <Lbl label={`${t("login_gallery_id", lang)} *`}><input value={galleryId} onChange={(e) => setGalleryId(e.target.value)} placeholder="gal-0001" style={inp} /></Lbl>
                      <Lbl label={`${t("name", lang)} *`}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={lang === "ko" ? "갤러리 이름" : lang === "ja" ? "ギャラリー名" : lang === "zh-Hans" ? "画廊名称" : lang === "zh-Hant" ? "畫廊名稱" : "Gallery name"} style={inp} /></Lbl>
                    </div>
                    <Lbl label={`${t("login_address", lang)} *`}><input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={lang === "ko" ? "도시, 국가" : lang === "ja" ? "都市、国" : lang === "zh-Hans" ? "城市、国家" : lang === "zh-Hant" ? "城市、國家" : "City, Country"} style={inp} /></Lbl>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                      <Lbl label={`${t("login_founded_year", lang)} *`}><input value={foundedYear} onChange={(e) => setFoundedYear(e.target.value)} placeholder="2010" style={inp} /></Lbl>
                      <Lbl label="Instagram *"><input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@gallery" style={inp} /></Lbl>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                      <Lbl label={`${tr("Curator ID", "큐레이터 ID", "キュレーターID", "ID Curateur")} *`}><input value={curatorId} onChange={(e) => setCuratorId(e.target.value)} placeholder="cur-0001" style={inp} /></Lbl>
                      <Lbl label={`${t("name", lang)} *`}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={lang === "ko" ? "이름" : lang === "ja" ? "氏名" : lang === "zh-Hans" ? "姓名" : lang === "zh-Hant" ? "姓名" : "Full name"} style={inp} /></Lbl>
                    </div>
                    <Lbl label={`${tr("Curator Type", "큐레이터 유형", "キュレータータイプ", "Type de curateur")} *`}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0 }}>
                        {(["independent", "institutional"] as const).map((ct) => (
                          <button key={ct} type="button" onClick={() => setCuratorType(ct)} style={{ padding: "14px 8px", border: "1px solid #E8E3DB", background: curatorType === ct ? "#1A1A1A" : "transparent", color: curatorType === ct ? "#FDFBF7" : "#8A8580", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer", transition: "all 0.3s" }}>
                            {ct === "independent"
                              ? tr("Independent", "독립 큐레이터", "インディペンデント", "Indépendant")
                              : tr("Institutional", "기관 큐레이터", "機関キュレーター", "Institutionnel")}
                          </button>
                        ))}
                      </div>
                    </Lbl>
                    {curatorType === "institutional" && (
                      <Lbl label={tr("Organization", "소속 기관", "所属機関", "Organisation")}><input value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder={lang === "ko" ? "미술관, 기관명" : lang === "ja" ? "美術館、機関名" : lang === "zh-Hans" ? "美术馆、机构名称" : lang === "zh-Hant" ? "美術館、機構名稱" : "Museum, Institution name"} style={inp} /></Lbl>
                    )}
                    <Lbl label="Instagram"><input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@username" style={inp} /></Lbl>
                  </>
                )}
              </>
            )}
          </div>

          {info && (
            <div style={{ marginTop: 20, padding: "12px 16px", background: "rgba(90,122,90,0.08)", border: "1px solid rgba(90,122,90,0.24)", color: "#3D5A3D", fontFamily: F, fontSize: 12, fontWeight: 400 }}>
              {info}
            </div>
          )}
          {mode === "login" && needsVerification && (
            <button
              onClick={onResendVerification}
              disabled={resending}
              style={{
                marginTop: 10,
                border: "1px solid #E8E3DB",
                background: "#FFFFFF",
                color: "#8A8580",
                padding: "10px 12px",
                width: "100%",
                fontFamily: F,
                fontSize: 10,
                fontWeight: 500,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                cursor: resending ? "wait" : "pointer",
              }}
            >
              {resending
                ? "..."
                : tr("Resend Verification Email", "인증 메일 다시 보내기", "認証メールを再送", "Renvoyer l'email de verification")}
            </button>
          )}

          {mode === "login" && (
            <div style={{ textAlign: "center", marginTop: 10, marginBottom: 10 }}>
              <Link
                href={publicHref("/forgot-password")}
                style={{
                  display: "inline-block",
                  color: "#8B7355",
                  fontFamily: F,
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: "pointer",
                  padding: 0,
                  textDecoration: "underline",
                  textTransform: "none",
                  letterSpacing: "normal",
                  margin: 0,
                }}
              >
                {tr("Forgot your password?", "비밀번호를 잊으셨나요?", "パスワードをお忘れですか?", "Mot de passe oublie ?")}
              </Link>
            </div>
          )}

          <button onClick={mode === "login" ? onLogin : onSignup} disabled={loading} style={{ marginTop: 28, width: "100%", padding: "16px", border: "none", background: loading ? "#E8E3DB" : "#1A1A1A", color: loading ? "#8A8580" : "#FDFBF7", fontFamily: F, fontSize: 11, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: loading ? "not-allowed" : "pointer", transition: "all 0.3s" }}
            onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = "#8B7355"; }}
            onMouseLeave={(e) => { if (!loading) e.currentTarget.style.background = "#1A1A1A"; }}>
            {loading ? "..." : mode === "login" ? t("login_signin", lang) : t("login_create", lang)}
          </button>
        </div>

        <p style={{ textAlign: "center", marginTop: 28, fontFamily: F, fontSize: 12, color: "#B0AAA2" }}>
          {mode === "login" ? (
            <>{t("login_new_here", lang)} <button onClick={() => setMode("signup")} style={{ background: "none", border: "none", color: "#8B7355", fontFamily: F, fontSize: 12, fontWeight: 500, cursor: "pointer", padding: 0, textDecoration: "underline", textTransform: "none", letterSpacing: "normal" }}>{t("login_signup", lang)}</button></>
          ) : (
            <>{t("login_have_account", lang)} <button onClick={() => setMode("login")} style={{ background: "none", border: "none", color: "#8B7355", fontFamily: F, fontSize: 12, fontWeight: 500, cursor: "pointer", padding: 0, textDecoration: "underline", textTransform: "none", letterSpacing: "normal" }}>{t("login_signin", lang)}</button></>
          )}
        </p>
      </main>
    </>
  );
}

function Lbl({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: "block", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.12em", textTransform: "uppercase", color: "#8A8580", marginBottom: 8 }}>{label}</label>
      {children}
    </div>
  );
}
