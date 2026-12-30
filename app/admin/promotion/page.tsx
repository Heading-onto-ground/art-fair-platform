"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";
import { useLanguage } from "@/lib/useLanguage";

type ArtistHit = {
  id: string;
  artistId: string;
  name: string;
  country: string | null;
  city: string | null;
  enrollmentId: string | null;
  enrollmentStatus: string | null;
};

type EnrollmentRow = {
  id: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  consentAt: string | null;
  selectedWorkCount: number;
  artist: { artistId: string; name: string };
};

export default function AdminPromotionPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const tr = (en: string, ko: string, ja: string, fr: string) =>
    lang === "ko" ? ko : lang === "ja" ? ja : lang === "fr" ? fr : en;

  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ArtistHit[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [working, setWorking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [schemaMissing, setSchemaMissing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store", credentials: "include" });
        const data = await res.json();
        if (data?.authenticated) setAuthenticated(true);
        else {
          setAuthenticated(false);
          router.replace("/admin/login");
        }
      } catch {
        setAuthenticated(false);
        router.replace("/admin/login");
      }
    })();
  }, [router]);

  async function loadEnrollments() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/promotion/enrollments", { cache: "no-store", credentials: "include" });
      const data = await res.json().catch(() => null);
      if (res.status === 503 && data?.error === "schema_missing") {
        setSchemaMissing(true);
        setEnrollments([]);
        return;
      }
      setSchemaMissing(false);
      setEnrollments(Array.isArray(data?.enrollments) ? data.enrollments : []);
    } catch {
      setEnrollments([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!authenticated) return;
    loadEnrollments();
  }, [authenticated]);

  async function searchArtists() {
    setSearching(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/lookup/artists?q=${encodeURIComponent(query.trim())}`, {
        cache: "no-store",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (res.status === 503 && data?.error === "schema_missing") {
        setSchemaMissing(true);
        setHits([]);
        return;
      }
      setHits(Array.isArray(data?.artists) ? data.artists : []);
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  }

  async function enroll(artist: ArtistHit) {
    if (artist.enrollmentId) {
      router.push(`/admin/promotion/${artist.enrollmentId}`);
      return;
    }
    setWorking(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/promotion/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ artistProfileId: artist.id, status: "draft" }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 409) {
        setMsg(tr("This artist is already enrolled.", "이미 등록된 작가입니다.", "すでに登録済みです。", "Cet artiste est deja inscrit."));
        await loadEnrollments();
        return;
      }
      if (!res.ok || !data?.enrollment?.id) throw new Error(data?.error || "enroll_failed");
      router.push(`/admin/promotion/${data.enrollment.id}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "enroll_failed");
    } finally {
      setWorking(false);
    }
  }

  if (authenticated === null) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#FDFBF7" }}>
        <p style={{ fontFamily: F, fontSize: 13, color: "#B0AAA2" }}>{tr("Authenticating...", "인증 중...", "認証中...", "Authentification...")}</p>
      </main>
    );
  }
  if (!authenticated) return null;

  return (
    <>
      <AdminTopBar />
      <main style={{ maxWidth: 1040, margin: "0 auto", padding: "48px 32px 72px", background: "#FDFBF7", minHeight: "100vh" }}>
        <span style={{ fontFamily: F, fontSize: 10, letterSpacing: "0.2em", textTransform: "uppercase", color: "#8B7355" }}>Admin</span>
        <h1 style={{ fontFamily: S, fontSize: 36, fontWeight: 300, marginTop: 8, marginBottom: 8 }}>
          {tr("Artist Promotion", "작가 프로모션", "アーティストプロモーション", "Promotion artistes")}
        </h1>
        <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", lineHeight: 1.7, marginTop: 0 }}>
          {tr(
            "Enroll participating artists and choose public works for later outreach records.",
            "참여 작가를 등록하고, 이후 소개 기록에 쓸 공개 작품을 고릅니다.",
            "参加アーティストを登録し、後の紹介記録に使う公開作品を選びます。",
            "Inscrivez les artistes et choisissez les oeuvres publiques pour les dossiers suivants.",
          )}
        </p>

        {schemaMissing && (
          <p style={{ fontFamily: F, fontSize: 12, color: "#8B4A4A" }}>
            {tr(
              "Promotion tables are not on this database yet. Apply the Phase 1 SQL on the isolated preview database.",
              "이 데이터베이스에는 아직 프로모션 테이블이 없습니다. 격리된 preview DB에 Phase 1 SQL을 적용하세요.",
              "このDBにはまだプロモーション用テーブルがありません。",
              "Les tables promotion ne sont pas encore sur cette base.",
            )}
          </p>
        )}

        <section style={{ marginTop: 28, padding: 20, border: "1px solid #E8E3DB", background: "#FFFFFF" }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 0 }}>
            {tr("Find artist", "작가 검색", "アーティスト検索", "Trouver un artiste")}
          </h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("Name or artist ID", "이름 또는 작가 ID", "名前またはID", "Nom ou identifiant")}
              style={{ flex: 1, minWidth: 220, border: "1px solid #E8E3DB", padding: "10px 12px", fontFamily: F, fontSize: 13 }}
            />
            <button
              onClick={searchArtists}
              disabled={searching || !query.trim()}
              style={{ border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "10px 16px", fontFamily: F, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer" }}
            >
              {searching ? tr("Searching", "검색 중", "検索中", "Recherche") : tr("Search", "검색", "検索", "Chercher")}
            </button>
          </div>
          <div style={{ marginTop: 16 }}>
            {hits.map((artist) => (
              <div key={artist.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderTop: "1px solid #E8E3DB" }}>
                <div>
                  <div style={{ fontFamily: F, fontSize: 14 }}>{artist.name}</div>
                  <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
                    {artist.artistId}
                    {artist.city || artist.country ? ` · ${[artist.city, artist.country].filter(Boolean).join(", ")}` : ""}
                    {artist.enrollmentStatus ? ` · ${artist.enrollmentStatus}` : ""}
                  </div>
                </div>
                <button
                  onClick={() => enroll(artist)}
                  disabled={working}
                  style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "8px 12px", fontFamily: F, fontSize: 11, cursor: "pointer" }}
                >
                  {artist.enrollmentId
                    ? tr("Open desk", "데스크 열기", "デスクを開く", "Ouvrir")
                    : tr("Enroll", "등록", "登録", "Inscrire")}
                </button>
              </div>
            ))}
          </div>
        </section>

        {msg && <p style={{ fontFamily: F, fontSize: 12, color: "#8B4A4A" }}>{msg}</p>}

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {tr("Participating artists", "참여 작가", "参加アーティスト", "Artistes participants")}
          </h2>
          {loading ? (
            <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>{tr("Loading...", "불러오는 중...", "読込中...", "Chargement...")}</p>
          ) : enrollments.length === 0 ? (
            <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>{tr("No enrolled artists yet.", "아직 등록된 작가가 없습니다.", "まだ登録がありません。", "Aucun artiste inscrit.")}</p>
          ) : (
            enrollments.map((row) => (
              <button
                key={row.id}
                onClick={() => router.push(`/admin/promotion/${row.id}`)}
                style={{ display: "block", width: "100%", textAlign: "left", border: "1px solid #E8E3DB", background: "#FFFFFF", padding: 16, marginBottom: 8, cursor: "pointer" }}
              >
                <div style={{ fontFamily: F, fontSize: 14 }}>{row.artist.name}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginTop: 4 }}>
                  {row.artist.artistId} · {row.status} · {tr("Selected works", "선택 작품", "選択作品", "Oeuvres")} {row.selectedWorkCount}
                  {row.consentAt ? ` · ${tr("Consent recorded", "동의 기록됨", "同意済み", "Consentement enregistre")}` : ` · ${tr("Consent pending", "동의 대기", "同意待ち", "Consentement en attente")}`}
                </div>
              </button>
            ))
          )}
        </section>
      </main>
    </>
  );
}
