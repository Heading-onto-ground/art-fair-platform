"use client";

import Link from "next/link";
import TopBar from "@/app/components/TopBar";
import { communityText } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";

export function CommunityChrome({
  lang,
  active,
  writeHref = "/community/topics",
  children,
}: {
  lang: string;
  active: "home" | "topics" | "discussions" | "works" | "archive";
  writeHref?: string;
  children: React.ReactNode;
}) {
  const copy = communityText(lang);
  const tabs = [
    { id: "topics", href: "/community/topics", label: copy.topics },
    { id: "discussions", href: "/community#discussions", label: copy.discussions },
    { id: "works", href: "/community/works", label: copy.works },
    { id: "archive", href: "/community/archive", label: copy.archive },
  ] as const;

  return (
    <div style={{ minHeight: "100vh", background: colors.bgPrimary, color: colors.textPrimary }}>
      <TopBar />
      <main style={{ maxWidth: 1040, margin: "0 auto", padding: "28px 16px 80px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div>
            <Link href="/community" style={{ textDecoration: "none", color: "inherit" }}>
              <h1 style={{ fontFamily: S, fontSize: "clamp(36px, 6vw, 56px)", fontWeight: 400, margin: 0 }}>{copy.community}</h1>
            </Link>
            <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, margin: "8px 0 0", maxWidth: 560 }}>{copy.noJoin}</p>
          </div>
          <Link href={writeHref} style={primaryLink}>{copy.newPost}</Link>
        </div>
        <nav aria-label={copy.community} style={{ display: "flex", gap: 8, overflowX: "auto", marginTop: 22, paddingBottom: 4 }}>
          {tabs.map((tab) => (
            <Link key={tab.id} href={tab.href} style={tab.id === active || (active === "home" && tab.id === "topics") ? tabOn : tabOff}>
              {tab.label}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: 28 }}>{children}</div>
        <p style={{ marginTop: 36 }}>
          <Link href="/community/board" style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{copy.earlierBoard}</Link>
        </p>
      </main>
    </div>
  );
}

const primaryLink: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 44,
  padding: "0 18px",
  background: "#1A1A1A",
  color: "#FDFBF7",
  textDecoration: "none",
  fontFamily: F,
  fontSize: 13,
};

const tabOff: React.CSSProperties = {
  flex: "0 0 auto",
  minHeight: 40,
  display: "inline-flex",
  alignItems: "center",
  padding: "0 14px",
  border: `1px solid ${colors.border}`,
  textDecoration: "none",
  color: colors.textSecondary,
  fontFamily: F,
  fontSize: 13,
  background: "transparent",
};

const tabOn: React.CSSProperties = {
  ...tabOff,
  background: "#1A1A1A",
  color: "#FDFBF7",
  borderColor: "#1A1A1A",
};

export const fieldStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  border: `1px solid ${colors.border}`,
  background: "#fff",
  padding: "12px 14px",
  fontFamily: F,
  fontSize: 14,
  color: colors.textPrimary,
};

export const buttonStyle: React.CSSProperties = {
  minHeight: 44,
  padding: "0 16px",
  border: "none",
  background: "#1A1A1A",
  color: "#FDFBF7",
  fontFamily: F,
  fontSize: 13,
  cursor: "pointer",
};

export function timeAgo(value: string, lang: string) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(1, Math.round(diff / 60000));
  if (lang === "ko") {
    if (minutes < 60) return `${minutes}분 전`;
    if (minutes < 1440) return `${Math.round(minutes / 60)}시간 전`;
    if (minutes < 2880) return "어제";
    return `${Math.round(minutes / 1440)}일 전`;
  }
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
  if (minutes < 2880) return "Yesterday";
  return `${Math.round(minutes / 1440)}d ago`;
}
