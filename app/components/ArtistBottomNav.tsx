"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePublicHref } from "@/app/components/history/LocaleUrl";
import { splitLocalePath } from "@/lib/history/localeUrl";
import { F, colors } from "@/lib/design";
import { fetchMe } from "@/lib/authClient";

type Tab = "home" | "discover" | "community" | "calls" | "profile" | "ritual" | "explore" | "now";

type Props = {
  lang: string;
  activeTab?: Tab;
  onCreate?: () => void;
};

const labels = {
  en: { menu: "Main menu", home: "Home", discover: "Discover", community: "Community", calls: "Open Calls", profile: "Profile" },
  ko: { menu: "주요 메뉴", home: "홈", discover: "발견", community: "커뮤니티", calls: "오픈콜", profile: "프로필" },
  ja: { menu: "主なメニュー", home: "ホーム", discover: "発見", community: "コミュニティ", calls: "公募", profile: "プロフィール" },
  "zh-Hans": { menu: "主菜单", home: "首页", discover: "发现", community: "社区", calls: "公开征集", profile: "资料" },
  "zh-Hant": { menu: "主選單", home: "首頁", discover: "發現", community: "社群", calls: "公開徵集", profile: "資料" },
} as const;

export default function ArtistBottomNav({ lang, activeTab }: Props) {
  const copy = labels[lang as keyof typeof labels] ?? labels.en;
  const pathname = usePathname();
  const publicHref = usePublicHref();
  const path = splitLocalePath(pathname || "/").path;
  const [isArtist, setIsArtist] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    fetchMe({ preferCache: true })
      .then((me) => {
        if (me?.error === "temporary_unavailable") return;
        setIsLoggedIn(!!me?.session);
        setIsArtist(me?.session?.role === "artist");
      })
      .catch(() => {
        setIsLoggedIn(false);
        setIsArtist(false);
      });
  }, []);

  const tab = activeTab ?? (
    path === "/" ? "home"
    : path.startsWith("/now") || path.startsWith("/discover") ? "discover"
    : path.startsWith("/community") ? "community"
    : path.startsWith("/open-calls") ? "calls"
    : path.startsWith("/artist/me") ? "profile"
    : "home"
  );

  const itemStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    padding: "8px 2px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    color: active ? colors.textPrimary : colors.textMuted,
    fontFamily: F,
    fontSize: 10,
    fontWeight: active ? 600 : 400,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    textDecoration: "none",
    minWidth: 0,
    touchAction: "manipulation",
  });

  const profileHref = isLoggedIn && isArtist ? "/artist/me" : "/login?role=artist&redirect=/artist/me";

  return (
    <nav
      className="artist-bottom-nav"
      aria-label={copy.menu}
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 90,
        background: colors.bgPrimary,
        borderTop: `1px solid ${colors.border}`,
        alignItems: "stretch",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <Link href={publicHref("/")} style={itemStyle(tab === "home")}>
        {copy.home}
      </Link>
      <Link href="/community" style={itemStyle(tab === "community")}>
        {copy.community}
      </Link>
      <Link href={publicHref("/open-calls")} style={itemStyle(tab === "calls")}>
        {copy.calls}
      </Link>
      <Link href={publicHref(profileHref)} style={itemStyle(tab === "profile")}>
        {copy.profile}
      </Link>
    </nav>
  );
}
