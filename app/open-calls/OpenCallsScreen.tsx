"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import SignupPromptModal from "@/app/components/SignupPromptModal";
import { CardSkeleton } from "@/app/components/Skeleton";
import OpenCallPoster from "@/app/components/OpenCallPoster";
import { useFetch } from "@/lib/useFetch";
import { useLanguage } from "@/lib/useLanguage";
import { t } from "@/lib/translate";
import { F, S } from "@/lib/design";
import { listingFacts, locationLine, themeRepeatsTitle } from "@/lib/openCall/listingFacts";
import { preparationStatusLabel, type PreparationStatus } from "@/lib/openCall/preparationStatus";

type OpenCall = {
  id: string; galleryId: string; gallery: string; city: string; country: string;
  theme: string; deadline: string; exhibitionDate?: string; posterImage?: string | null;
  isExternal?: boolean; externalUrl?: string;
  galleryWebsite?: string; galleryDescription?: string;
};

type MeResponse = { session: { userId: string; role: string } | null; profile: any | null };

function normalizeCountry(input: string): string {
  const v = String(input || "").trim();
  if (!v) return v;
  const compact = v.replace(/\s+/g, "").toLowerCase();
  if (compact === "대한민국" || compact === "한국" || compact === "southkorea" || compact === "republicofkorea") {
    return "한국";
  }
  return v;
}

function formatDeadlineLocal(deadline: string, lang: string): string {
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return deadline;
  const locale = lang === "ko" ? "ko-KR" : lang === "ja" ? "ja-JP" : lang === "zh-Hans" ? "zh-CN" : lang === "zh-Hant" ? "zh-TW" : lang === "fr" ? "fr-FR" : "en-US";
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(d);
}

export default function OpenCallsScreen({ initialOpenCalls }: { initialOpenCalls?: OpenCall[] }) {
  const router = useRouter();
  const hasInitial = Array.isArray(initialOpenCalls) && initialOpenCalls.length > 0;
  const { data, error, isLoading, mutate } = useFetch<{ openCalls: OpenCall[] }>("/api/open-calls", hasInitial ? {
    fallbackData: { openCalls: initialOpenCalls },
    revalidateOnMount: false,
    revalidateIfStale: false,
  } : undefined);
  const openCalls = data?.openCalls ?? [];
  const [countryFilter, setCountryFilter] = useState<string>("ALL");
  const [showSignup, setShowSignup] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [preferredCountry, setPreferredCountry] = useState("");
  const [artistProfile, setArtistProfile] = useState<any>(null);
  const [hasAutoSelectedCountry, setHasAutoSelectedCountry] = useState(false);
  const [translatedById, setTranslatedById] = useState<
    Record<string, { theme?: string; galleryDescription?: string }>
  >({});
  const [showOriginalById, setShowOriginalById] = useState<Record<string, boolean>>({});
  const [translatingById, setTranslatingById] = useState<Record<string, boolean>>({});
  const [appliedOpenCallIds, setAppliedOpenCallIds] = useState<Set<string>>(new Set());
  const [prepByOpenCallId, setPrepByOpenCallId] = useState<Record<string, PreparationStatus>>({});
  const { lang } = useLanguage();
  const normalizedPreferredCountry = useMemo(() => normalizeCountry(preferredCountry), [preferredCountry]);

  function load() {
    mutate();
  }

  useEffect(() => {
    // Check login status
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: MeResponse) => {
        setIsLoggedIn(!!data?.session);
        setPreferredCountry((data?.profile?.country ?? "").trim());
        if (data?.session?.role === "artist") {
          setArtistProfile(data?.profile ?? null);
          fetch("/api/applications", { credentials: "include" })
            .then((r) => r.json())
            .then((d) => {
              const ids = new Set<string>((d?.applications ?? []).map((a: any) => a.openCallId as string));
              setAppliedOpenCallIds(ids);
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        setIsLoggedIn(false);
        setPreferredCountry("");
      });
  }, []);

  useEffect(() => {
    if (!artistProfile || openCalls.length === 0) return;
    let cancelled = false;
    Promise.all(openCalls.map(async (oc) => {
      const res = await fetch(`/api/open-calls/${oc.id}/preparation`, { credentials: "include", cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      const status = data?.preparation?.status as PreparationStatus | undefined;
      return status ? [oc.id, status] as const : null;
    })).then((rows) => {
      if (cancelled) return;
      const next: Record<string, PreparationStatus> = {};
      for (const row of rows) if (row) next[row[0]] = row[1];
      setPrepByOpenCallId(next);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [artistProfile, openCalls]);

  const countries = useMemo(() => {
    const set = new Set(
      openCalls.map((o) => normalizeCountry((o.country ?? "").trim())).filter(Boolean)
    );
    const ordered = Array.from(set);
    if (preferredCountry) {
      const idx = ordered.indexOf(normalizeCountry(preferredCountry));
      if (idx > 0) {
        ordered.splice(idx, 1);
        ordered.unshift(normalizeCountry(preferredCountry));
      }
    }
    return ["ALL", ...ordered];
  }, [openCalls, preferredCountry]);

  const openCallCountryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: openCalls.length };
    for (const o of openCalls) {
      const c = normalizeCountry((o.country ?? "").trim());
      if (!c) continue;
      counts[c] = (counts[c] || 0) + 1;
    }
    return counts;
  }, [openCalls]);

  const filtered = useMemo(() => {
    if (countryFilter === "ALL") return openCalls;
    return openCalls.filter((o) => normalizeCountry((o.country ?? "").trim()) === countryFilter);
  }, [openCalls, countryFilter]);

  useEffect(() => {
    // Prefetch likely detail routes to make list -> detail navigation feel instant.
    for (const item of filtered.slice(0, 16)) {
      router.prefetch(`/open-calls/${item.id}`);
    }
  }, [router, filtered]);

  useEffect(() => {
    if (hasAutoSelectedCountry) return;
    if (countryFilter !== "ALL") {
      setHasAutoSelectedCountry(true);
      return;
    }
    if (!normalizedPreferredCountry) return;
    if (!countries.includes(normalizedPreferredCountry)) return;
    setCountryFilter(normalizedPreferredCountry);
    setHasAutoSelectedCountry(true);
  }, [hasAutoSelectedCountry, countryFilter, normalizedPreferredCountry, countries]);

  async function translateOpenCall(id: string, theme: string, galleryDescription?: string) {
    const texts = [theme, galleryDescription?.trim() || ""].filter(Boolean);
    if (texts.length === 0) return;
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts, targetLang: lang }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(data?.translated)) return;
    const translated = data.translated as string[];
    setTranslatedById((prev) => ({
      ...prev,
      [id]: {
        theme: translated[0] || prev[id]?.theme,
        galleryDescription: texts.length > 1 ? translated[1] || prev[id]?.galleryDescription : prev[id]?.galleryDescription,
      },
    }));
  }

  async function toggleTranslation(openCall: OpenCall) {
    if (lang === "en") return;
    const hasTranslated = !!translatedById[openCall.id]?.theme;
    if (hasTranslated) {
      setShowOriginalById((prev) => ({ ...prev, [openCall.id]: !prev[openCall.id] }));
      return;
    }
    setTranslatingById((prev) => ({ ...prev, [openCall.id]: true }));
    try {
      await translateOpenCall(openCall.id, openCall.theme, openCall.galleryDescription);
      setShowOriginalById((prev) => ({ ...prev, [openCall.id]: false }));
    } finally {
      setTranslatingById((prev) => ({ ...prev, [openCall.id]: false }));
    }
  }

  useEffect(() => {
    if (lang !== "ko" || openCalls.length === 0) return;
    const targets = openCalls
      .filter((o) => !translatedById[o.id]?.theme)
      .slice(0, 8);
    if (targets.length === 0) return;
    (async () => {
      for (const item of targets) {
        await translateOpenCall(item.id, item.theme, item.galleryDescription);
      }
    })();
  }, [openCalls, lang, translatedById]);

  return (
    <>
      <TopBar />
      <style jsx global>{`
        @media (max-width: 768px) {
          .oc-list-inner { flex-direction: column !important; }
          .oc-list-poster { width: 100% !important; height: auto !important; aspect-ratio: 3/4 !important; max-height: 300px !important; }
        }
      `}</style>
      <main className="mobile-app-main" style={{ padding: "56px 40px", maxWidth: 960, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 48 }}>
          <div>
            <span style={{ fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.2em", color: "#8B7355", textTransform: "uppercase" }}>{t("oc_opportunities", lang)}</span>
            <h1 style={{ fontFamily: S, fontSize: 42, fontWeight: 300, color: "#1A1A1A", marginTop: 8 }}>{t("oc_title", lang)}</h1>
          </div>
          <button onClick={load} style={{ padding: "10px 20px", border: "1px solid #E8E3DB", background: "transparent", color: "#8A8580", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer" }}>
            {t("refresh", lang)}
          </button>
        </div>

        {/* Country tabs */}
        <div style={{ display: "flex", gap: 0, marginBottom: 40, overflowX: "auto", borderBottom: "1px solid #E8E3DB" }}>
          {countries.map((c) => {
            const active = c === countryFilter;
            return (
              <button
                key={c}
                onClick={() => setCountryFilter(c)}
                style={{
                  padding: "14px 20px",
                  border: "none",
                  borderBottom: active ? "1px solid #1A1A1A" : "1px solid transparent",
                  background: "transparent",
                  fontFamily: F,
                  fontSize: 10,
                  fontWeight: 500,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: active ? "#1A1A1A" : "#B0AAA2",
                  cursor: "pointer",
                  marginBottom: -1,
                  whiteSpace: "nowrap",
                  transition: "all 0.3s",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span>{c}</span>
                <span
                  style={{
                    fontSize: 9,
                    opacity: 0.85,
                    padding: "2px 6px",
                    background: active ? "rgba(26,26,26,0.08)" : "#F5F0EB",
                    color: active ? "#1A1A1A" : "#8A8580",
                  }}
                >
                  {openCallCountryCounts[c] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <CardSkeleton count={5} />
        ) : error ? (
          <div style={{ padding: 20, border: "1px solid rgba(139,74,74,0.2)", background: "rgba(139,74,74,0.04)", color: "#8B4A4A", fontFamily: F, fontSize: 12 }}>{error?.message ?? "Failed to load"}</div>
        ) : (
          <div style={{ display: "grid", gap: 1, background: "#E8E3DB" }}>
            {filtered.map((o) => {
              const place = locationLine(listingFacts(o), o.city);
              const themeText = lang !== "en" && translatedById[o.id]?.theme && !showOriginalById[o.id]
                ? translatedById[o.id]?.theme || o.theme
                : o.theme;
              const showTheme = !themeRepeatsTitle(themeText, o.gallery);
              return (
              <div key={o.id} onClick={() => { if (!isLoggedIn) { setShowSignup(true); return; } router.push(`/open-calls/${o.id}`); }} style={{ background: "#FFFFFF", padding: "32px 36px", cursor: "pointer", transition: "background 0.3s" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "#FAF8F4"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "#FFFFFF"; }}>
                <div className="oc-list-inner" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20 }}>
                  {/* Poster Image */}
                  <OpenCallPoster
                    className="oc-list-poster"
                    posterImage={o.posterImage}
                    gallery={o.gallery}
                    theme={o.theme}
                    city={place.text}
                    country={o.country}
                    width={110}
                    height={148}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                      <span style={{ fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", color: "#8B7355" }}>
                        {o.country} / {place.text}
                      </span>
                    </div>
                    <h3 style={{ fontFamily: S, fontSize: 24, fontWeight: 400, color: "#1A1A1A", marginBottom: 6 }}>
                      {o.gallery}
                    </h3>
                    {showTheme && (
                      <p style={{ fontFamily: F, fontSize: 13, fontWeight: 300, color: "#8A8580" }}>
                        {themeText}
                      </p>
                    )}
                    {o.exhibitionDate && (
                      <p
                        style={{
                          fontFamily: F,
                          fontSize: 12,
                          fontWeight: 300,
                          color: "#6A6660",
                          marginTop: 10,
                          lineHeight: 1.6,
                        }}
                      >
                        {lang === "ko"
                          ? `전시 ${o.exhibitionDate}`
                          : lang === "ja"
                            ? `展示日 ${o.exhibitionDate}`
                            : lang === "zh-Hans"
                              ? `展览 ${o.exhibitionDate}`
                              : lang === "zh-Hant"
                                ? `展覽 ${o.exhibitionDate}`
                                : `Exhibition ${o.exhibitionDate}`}
                      </p>
                    )}
                    {lang === "ko" && (
                      <div style={{ marginTop: 10 }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTranslation(o);
                          }}
                          disabled={!!translatingById[o.id]}
                          style={{
                            fontFamily: F,
                            fontSize: 10,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            color: "#8A8580",
                            border: "1px solid #E8E3DB",
                            padding: "6px 10px",
                            background: "#FFFFFF",
                            cursor: translatingById[o.id] ? "wait" : "pointer",
                          }}
                        >
                          {translatingById[o.id]
                            ? "..."
                            : showOriginalById[o.id]
                              ? t("oc_show_translation", lang)
                              : t("oc_show_original", lang)}
                        </button>
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 24 }}>
                    {prepByOpenCallId[o.id] && (
                      <span style={{ display: "inline-block", marginBottom: 8, marginRight: 6, padding: "4px 10px", background: "#FFFFFF", border: "1px solid #E8E3DB", fontFamily: F, fontSize: 10, fontWeight: 600, color: "#6A6660", letterSpacing: "0.06em" }}>
                        {preparationStatusLabel(prepByOpenCallId[o.id], lang)}
                      </span>
                    )}
                    {appliedOpenCallIds.has(o.id) && (
                      <span style={{ display: "inline-block", marginBottom: 8, padding: "4px 10px", background: "rgba(61,107,61,0.08)", border: "1px solid rgba(61,107,61,0.3)", fontFamily: F, fontSize: 10, fontWeight: 600, color: "#3D6B3D", letterSpacing: "0.06em" }}>
                        ✓ {lang === "ko" ? "지원됨" : lang === "ja" ? "申請済" : "Applied"}
                      </span>
                    )}
                    <span style={{ fontFamily: F, fontSize: 9, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", color: "#B0AAA2" }}>
                      {lang === "ko" ? "작가 지원 마감일" : t("deadline", lang)}
                    </span>
                    <div style={{ fontFamily: S, fontSize: 18, fontWeight: 400, color: "#1A1A1A", marginTop: 4 }}>{formatDeadlineLocal(o.deadline, lang)}</div>
                    <a
                      href={`/api/open-calls/${o.id}/calendar`}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        display: "inline-block",
                        marginTop: 8,
                        fontFamily: F,
                        fontSize: 10,
                        letterSpacing: "0.07em",
                        textTransform: "uppercase",
                        color: "#8A8580",
                        border: "1px solid #E8E3DB",
                        background: "#FFFFFF",
                        padding: "6px 10px",
                        textDecoration: "none",
                      }}
                    >
                    {t("oc_calendar_short", lang)}
                    </a>
                  </div>
                </div>
              </div>
              );
            })}
            {filtered.length === 0 && (
              <div style={{ background: "#FFFFFF", padding: 48, textAlign: "center" }}>
                <p style={{ fontFamily: F, fontSize: 13, color: "#B0AAA2" }}>{t("oc_no_results", lang)}</p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Signup modal for non-logged-in users */}
      <SignupPromptModal isOpen={showSignup} onClose={() => setShowSignup(false)} context="view" />

      <ArtistBottomNav lang={lang} activeTab="calls" onCreate={() => router.push("/artist/ritual")} />
    </>
  );
}
