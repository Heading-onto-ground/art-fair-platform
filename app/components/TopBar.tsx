"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import NotificationsBell from "./NotificationsBell";
import { type HistoryLocale } from "@/lib/history/locale";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useLanguage, type Language } from "@/lib/useLanguage";
import { useAutoLocale } from "@/lib/useAutoLocale";
import { t, getAvailableLanguages } from "@/lib/translate";
import { F, S } from "@/lib/design";
import { homeCopy } from "@/lib/locale/homeCopy";
import { isProductionLocale } from "@/lib/i18n/registry";
import { usePublicHref } from "@/app/components/history/LocaleUrl";
import { useUserSupportAlerts } from "@/lib/useUserSupportAlerts";

type Role = "artist" | "gallery" | "curator";
type MeResponse = {
  session: { userId: string; role: Role; email?: string } | null;
  profile: any | null;
};

type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: number;
};

type NavItem = { path: string; label: string };

const ME_CACHE_KEY = "afp_topbar_me_v1";
const ME_CACHE_TTL_MS = 30_000;

function readCachedMe(): MeResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(ME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: MeResponse };
    if (!parsed?.ts || !parsed?.data) return null;
    if (Date.now() - parsed.ts > ME_CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCachedMe(data: MeResponse | null) {
  if (typeof window === "undefined" || !data) return;
  try {
    sessionStorage.setItem(ME_CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore cache errors
  }
}

function SearchIconButton({ label, open, onClick }: { label: string; open: boolean; onClick: () => void }) {
  return (
    <button
      className="header-search"
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls="recent-search"
      onClick={onClick}
      style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 10px", color: "#181818", textTransform: "none", letterSpacing: 0, lineHeight: 0 }}
    >
      <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="7" cy="7" r="4.2" />
        <path d="M10.2 10.2 13.2 13.2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function clearCachedMe() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(ME_CACHE_KEY);
  } catch {
    // ignore cache errors
  }
}

async function fetchMe(options?: { preferCache?: boolean }): Promise<MeResponse | null> {
  if (options?.preferCache) {
    const cached = readCachedMe();
    if (cached) return cached;
  }
  try {
    const res = await fetch("/api/auth/me?lite=1", {
      cache: "no-store",
      credentials: "include",
    });
    const data = (await res.json().catch(() => null)) as MeResponse | null;
    if (data) writeCachedMe(data);
    return data;
  } catch {
    return null;
  }
}

export default function TopBar({ hideOnMobile = false, locale }: { hideOnMobile?: boolean; locale?: HistoryLocale } = {}) {
  const router = useRouter();
  const publicHref = usePublicHref();
  const pathname = usePathname();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [mounted, setMounted] = useState(false);
  const { lang, setLang } = useLanguage(locale);
  const navCopy = homeCopy(isProductionLocale(lang) ? lang : "en");
  const navText = (en: string, ko: string, ja = en, hans = en, hant = en) =>
    lang === "ko" ? ko : lang === "ja" ? ja : lang === "zh-Hans" ? hans : lang === "zh-Hant" ? hant : en;
  function chooseLanguage(next: string) {
    setLang(next as Language);
  }
  const { country } = useAutoLocale();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Mobile menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchLabel = navText("Search recent artworks.", "최근 작업물을 검색하세요.", "最新の作品を検索。");

  useEffect(() => {
    setMounted(true);
    const cached = readCachedMe();
    if (cached) {
      setMe(cached);
    }
    (async () => {
      const m = await fetchMe({ preferCache: !cached });
      if (m) setMe(m);
    })();
  }, []);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.lang = locale || lang;
  }, [lang, mounted, locale]);

  useEffect(() => {
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    document.getElementById("recent-search")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSearchOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  function toggleSearch() {
    setMobileMenuOpen(false);
    setSearchOpen((open) => !open);
  }

  async function fetchNotifications() {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store", credentials: "include" });
      const data = await res.json();
      const mapped = (data.items ?? []).map((item: any) => ({
        id: item.id, type: "community_new_post", title: item.payload?.title ?? "새 글", message: "", read: true, createdAt: item.createdAt,
      }));
      setNotifications(mapped);
    } catch (e) { console.error("Failed to fetch notifications:", e); }
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotifications(false);
    }
    function handleEsc(e: KeyboardEvent) { if (e.key === "Escape") setShowNotifications(false); }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => { document.removeEventListener("mousedown", handleClickOutside); document.removeEventListener("keydown", handleEsc); };
  }, []);

  async function markAsRead(id: string) {
    try {
      await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "mark_read", notificationId: id }) });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (e) { console.error(e); }
  }

  async function markAllAsRead() {
    try {
      await fetch("/api/notifications", { method: "PATCH", credentials: "include" });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (e) { console.error(e); }
  }

  function handleNotificationClick(notif: Notification) {
    if (!notif.read) markAsRead(notif.id);
    if (notif.link) router.push(publicHref(notif.link));
    setShowNotifications(false);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    clearCachedMe();
    const m = await fetchMe({ preferCache: false }); setMe(m);
    router.push(publicHref("/login")); router.refresh();
  }

  function navigate(path: string) {
    setMobileMenuOpen(false);
    router.push(publicHref(path));
  }

  const session = me?.session;

  const trToast = (en: string, ko: string, ja: string, fr: string) =>
    lang === "ko" ? ko : lang === "ja" ? ja : lang === "fr" ? fr : en;
  const { toastOpen, dismissToast, unreadCount: supportUnread } = useUserSupportAlerts(!!session);

  const primaryNav = useMemo((): NavItem[] => [
    { path: "/community", label: navText("Community", "커뮤니티", "コミュニティ", "社区", "社群") },
    { path: "/open-calls", label: navText("Open Calls", "오픈콜", "オープンコール", "开放征集", "開放徵件") },
  ], [lang]);
  const profilePath = session?.role === "gallery" ? "/gallery/me" : session?.role === "curator" ? "/curator" : "/artist/me";

  // All flat nav paths for prefetching
  const allNavPaths = useMemo(() => primaryNav.map((item) => item.path), [primaryNav]);

  useEffect(() => {
    for (const p of allNavPaths) router.prefetch(p);
  }, [router, allNavPaths]);

  function isActive(path: string): boolean {
    const base = path.split("?")[0].split("#")[0];
    if (base === "/") return pathname === "/" || pathname === "/studio";
    return pathname === base || pathname.startsWith(base + "/");
  }

  return (
    <>
      <header className={hideOnMobile ? "topbar-hide-mobile" : undefined} style={{ position: "sticky", top: 0, zIndex: 50, background: "#F5F4F0", borderBottom: "1px solid #D8D6D0", padding: "14px 0" }}>
        <div className="rob-shell" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {/* Logo */}
        <Link href={publicHref("/")} style={{ cursor: "pointer", display: "flex", alignItems: "baseline", gap: 10, flexShrink: 0, textDecoration: "none" }}>
          <span style={{ fontFamily: S, fontSize: 26, fontWeight: 600, color: "#1A1A1A", letterSpacing: "0.05em" }} suppressHydrationWarning>
            ROB
          </span>
          {mounted && country && (
            <span className="hide-mobile" style={{ fontFamily: F, fontSize: 9, fontWeight: 500, color: "#8B7355", letterSpacing: "0.1em" }}>
              {country}
            </span>
          )}
        </Link>

        {/* Desktop Nav */}
        <nav className="desktop-nav" style={{ display: "flex", gap: 0, alignItems: "center" }}>
          <SearchIconButton label={searchLabel} open={searchOpen} onClick={toggleSearch} />
          {session ? (
            <>
              {primaryNav.map((item) => (
                <NavBtn
                  key={item.path}
                  href={publicHref(item.path)}
                  active={isActive(item.path)}
                >
                  {item.label}
                </NavBtn>
              ))}

              {/* Admin support messages */}
              <button
                type="button"
                onClick={() => router.push(publicHref("/support"))}
                aria-label={trToast("Messages to admin", "관리자 쪽지", "管理者メッセージ", "Messages admin")}
                style={{
                  position: "relative",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  fontSize: 16,
                  padding: "8px 10px",
                  color: supportUnread > 0 ? "#8B7355" : "#B0AAA2",
                }}
              >
                💬
                {supportUnread > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: 2,
                      right: 2,
                      background: "#B85450",
                      color: "#FFF",
                      fontSize: 9,
                      fontWeight: 600,
                      minWidth: 14,
                      height: 14,
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: F,
                    }}
                  >
                    {supportUnread > 9 ? "9+" : supportUnread}
                  </span>
                )}
              </button>

              {/* Notification bell */}
              <NotificationsBell />

              <button
                type="button"
                aria-label={navText("Profile", "프로필", "プロフィール", "资料", "資料")}
                onClick={() => router.push(publicHref(profilePath))}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 10px", color: "#1A1A1A" }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <circle cx="8" cy="5.5" r="2.2" />
                  <path d="M3.2 13.2c.8-2.2 2.6-3.3 4.8-3.3s4 1.1 4.8 3.3" />
                </svg>
              </button>
            </>
          ) : (
            <>
              <select
                aria-label={navText("Language", "언어", "言語", "语言", "語言")}
                value={lang}
                onChange={(e) => chooseLanguage(e.target.value)}
                style={{ width: 52, padding: "4px 0", border: "none", background: "transparent", color: "#181818", fontFamily: F, fontSize: 14, fontWeight: 500, cursor: "pointer", outline: "none" }}
              >
                {getAvailableLanguages().map((l) => (
                  <option key={l.code} value={l.code}>{l.code === "zh-Hans" ? "简" : l.code === "zh-Hant" ? "繁" : l.code.slice(0, 2).toUpperCase()}</option>
                ))}
              </select>
              {primaryNav.map((item) => (
                <Link key={item.path} href={publicHref(item.path)} style={{ padding: "8px 12px", border: "none", background: "transparent", color: "#181818", fontFamily: F, fontSize: 14, fontWeight: 500, letterSpacing: "0.04em", textTransform: "uppercase", cursor: "pointer", textDecoration: "none" }}>
                  {item.label}
                </Link>
              ))}
              <Link href={publicHref("/login")} style={{ padding: "8px 16px", border: "1px solid #181818", background: "transparent", color: "#181818", fontFamily: F, fontSize: 14, fontWeight: 500, letterSpacing: "0.04em", textTransform: "uppercase", cursor: "pointer", textDecoration: "none" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "#1A1A1A"; e.currentTarget.style.color = "#FDFBF7"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#1A1A1A"; }}>
                {navCopy.navSignIn}
              </Link>
            </>
          )}
        </nav>

        {/* Mobile: hamburger + lang + notification */}
        <div className="mobile-nav-controls" style={{ display: "none", alignItems: "center", gap: 8 }}>
          <select
            value={lang}
            onChange={(e) => chooseLanguage(e.target.value)}
            style={{ padding: "4px 6px", border: "1px solid #E8E3DB", background: "transparent", color: "#8A8580", fontFamily: F, fontSize: 9, fontWeight: 500, cursor: "pointer", outline: "none", minWidth: 108 }}
          >
            {getAvailableLanguages().map((l) => (
              <option key={l.code} value={l.code}>{l.name}</option>
            ))}
          </select>

          {session && (
            <button
              type="button"
              onClick={() => navigate("/support")}
              aria-label={trToast("Messages to admin", "관리자 쪽지", "管理者メッセージ", "Messages admin")}
              style={{
                position: "relative",
                background: "none",
                border: "none",
                cursor: "pointer",
                fontSize: 16,
                padding: "6px 8px",
                color: supportUnread > 0 ? "#8B7355" : "#B0AAA2",
              }}
            >
              💬
              {supportUnread > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: 0,
                    right: 0,
                    background: "#B85450",
                    color: "#FFF",
                    fontSize: 8,
                    fontWeight: 600,
                    minWidth: 12,
                    height: 12,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: F,
                  }}
                >
                  {supportUnread > 9 ? "+" : supportUnread}
                </span>
              )}
            </button>
          )}

          {session && unreadCount > 0 && (
            <span style={{ background: "#8B7355", color: "#FFF", fontSize: 9, fontWeight: 600, minWidth: 18, height: 18, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F }}>
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}

          <SearchIconButton label={searchLabel} open={searchOpen} onClick={toggleSearch} />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menu"
            style={{
              padding: "8px",
              border: "none",
              background: "transparent",
              color: "#1A1A1A",
              fontSize: 20,
              cursor: "pointer",
              lineHeight: 1,
              textTransform: "none",
              letterSpacing: 0,
            }}
          >
            {mobileMenuOpen ? "✕" : "☰"}
          </button>
        </div>
        </div>
      </header>
      {searchOpen ? (
        <div className="nav-artist-search rob-shell">
          <form className="af-search" role="search" action={publicHref("/search")} method="get">
            <label htmlFor="recent-search">{navText("Search recent artworks.", "최근 작업물을 검색하세요.", "最新の作品を検索。")}</label>
            <input
              id="recent-search"
              name="q"
              placeholder={navText("Artist, artwork, #hashtag", "작가, 작품, #해시태그", "作家、作品、#ハッシュタグ")}
              autoComplete="off"
            />
          </form>
        </div>
      ) : null}

      {/* Mobile slide-down menu */}
      {mobileMenuOpen && (
        <div
          className="mobile-menu-overlay"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.3)", zIndex: 40 }}
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <div
        className="mobile-menu-panel"
        style={{
          position: "fixed",
          top: 52,
          left: 0,
          right: 0,
          background: "#FDFBF7",
          borderBottom: "1px solid #E8E3DB",
          zIndex: 45,
          transform: mobileMenuOpen ? "translateY(0)" : "translateY(-110%)",
          transition: "transform 0.3s ease",
          maxHeight: "calc(100vh - 52px)",
          overflowY: "auto",
          boxShadow: mobileMenuOpen ? "0 8px 32px rgba(0,0,0,0.08)" : "none",
        }}
      >
        {session ? (
          <div style={{ padding: "8px 0" }}>
            {/* Role badge */}
            <div style={{ padding: "16px 24px 8px", fontFamily: F, fontSize: 9, fontWeight: 500, letterSpacing: "0.15em", textTransform: "uppercase", color: "#8B7355" }}>
              {session.role === "artist" ? t("artist", lang) : session.role === "curator" ? t("curator", lang) : t("gallery", lang)}
              {mounted && country && <span style={{ marginLeft: 8, color: "#B0AAA2" }}>{country}</span>}
            </div>

            {primaryNav.map((item) => (
              <Link
                key={item.path}
                href={publicHref(item.path)}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  display: "block",
                  width: "100%",
                  padding: "16px 24px",
                  border: "none",
                  borderLeft: isActive(item.path) ? "3px solid #1A1A1A" : "3px solid transparent",
                  background: "transparent",
                  color: isActive(item.path) ? "#1A1A1A" : "#4A4A4A",
                  fontFamily: F,
                  fontSize: 12,
                  fontWeight: isActive(item.path) ? 600 : 500,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  textAlign: "left",
                  cursor: "pointer",
                  textDecoration: "none",
                  boxSizing: "border-box",
                }}
              >
                {item.label}
              </Link>
            ))}

            {/* Logout */}
            <div style={{ borderTop: "1px solid #E8E3DB", padding: "8px 0" }}>
              <button
                onClick={() => { setMobileMenuOpen(false); logout(); }}
                style={{
                  display: "block",
                  width: "100%",
                  padding: "16px 24px",
                  border: "none",
                  background: "transparent",
                  color: "#8B4A4A",
                  fontFamily: F,
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                {t("nav_logout", lang)}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ padding: "16px 24px" }}>
            {primaryNav.map((item) => (
              <Link key={item.path} href={publicHref(item.path)} onClick={() => setMobileMenuOpen(false)} style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "12px", border: "1px solid #E8E3DB", background: "transparent", color: "#4A4A4A", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.09em", textTransform: "uppercase", cursor: "pointer", marginBottom: 8, textDecoration: "none" }}>
                {item.label}
              </Link>
            ))}
            <Link href={publicHref("/login")} onClick={() => setMobileMenuOpen(false)} style={{ display: "block", width: "100%", boxSizing: "border-box", padding: "14px", border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 11, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer", textDecoration: "none", textAlign: "center" }}>
              {navCopy.navSignIn}
            </Link>
          </div>
        )}
      </div>

      {/* CSS for show/hide desktop vs mobile nav */}
      <style jsx global>{`
        .desktop-nav { display: flex !important; }
        .mobile-nav-controls { display: none !important; }
        .mobile-menu-panel { display: none; }
        .mobile-menu-overlay { display: none; }
        .hide-mobile { display: inline; }

        @media (max-width: 768px) {
          .desktop-nav { display: none !important; }
          .mobile-nav-controls { display: flex !important; }
          .mobile-menu-panel { display: block !important; }
          .mobile-menu-overlay { display: block !important; }
          .hide-mobile { display: none !important; }
          header { padding: 12px 0 !important; }
        }
      `}</style>

      {toastOpen ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 200,
            maxWidth: 360,
            border: "1px solid #E8E3DB",
            background: "#FFFFFF",
            boxShadow: "0 12px 40px rgba(0,0,0,0.12)",
            padding: "16px 18px",
          }}
        >
          <p style={{ fontFamily: F, fontSize: 13, lineHeight: 1.6, color: "#1A1A1A", margin: "0 0 12px" }}>
            {trToast(
              "You have a new message from the ROB team. Open Messages to read it.",
              "ROB 관리자로부터 새 쪽지가 도착했습니다. 쪽지에서 확인하세요.",
              "ROB管理者から新しいメッセージがあります。メッセージ画面でご確認ください。",
              "Nouveau message de l'equipe ROB. Ouvrez Messages pour le lire."
            )}
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => { dismissToast(); router.push(publicHref("/support")); }}
              style={{ padding: "8px 16px", border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer" }}
            >
              {trToast("Open messages", "쪽지 열기", "メッセージを開く", "Ouvrir")}
            </button>
            <button
              type="button"
              onClick={dismissToast}
              style={{ padding: "8px 16px", border: "1px solid #E8E3DB", background: "transparent", color: "#8A8580", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer" }}
            >
              {trToast("Dismiss", "닫기", "閉じる", "Fermer")}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

// ── NavBtn with active indicator ─────────────────────────────────────────
function NavBtn({ href, children, active }: { href: string; children: React.ReactNode; active?: boolean }) {
  return (
    <Link
      href={href}
      style={{
        textDecoration: "none",
        position: "relative",
        padding: "8px 14px",
        border: "none",
        background: "transparent",
        color: "#181818",
        fontFamily: F,
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        cursor: "pointer",
        transition: "color 0.2s ease",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.color = "#1A1A1A"; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = active ? "#1A1A1A" : "#8A8580"; }}
    >
      {children}
      {active && (
        <span style={{
          position: "absolute",
          bottom: 2,
          left: "50%",
          transform: "translateX(-50%)",
          width: 16,
          height: 1,
          background: "#1A1A1A",
        }} />
      )}
    </Link>
  );
}
