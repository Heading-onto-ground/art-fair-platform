"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";
import { useLanguage } from "@/lib/useLanguage";

type ArtworkRow = {
  id: string;
  title: string | null;
  caption: string | null;
  medium: string | null;
  isPublic: boolean;
  inPortfolio: boolean;
  selected: boolean;
  series: { id: string; title: string } | null;
};

type EnrollmentDetail = {
  id: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  consentAt: string | null;
  notes: string | null;
  artist: { artistId: string; name: string };
  selectedWorks: Array<{ artworkId: string }>;
};

function toDateInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

export default function AdminPromotionDeskPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { lang } = useLanguage();
  const tr = (en: string, ko: string, ja: string, fr: string) =>
    lang === "ko" ? ko : lang === "ja" ? ja : lang === "fr" ? fr : en;

  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [enrollment, setEnrollment] = useState<EnrollmentDetail | null>(null);
  const [artworks, setArtworks] = useState<ArtworkRow[]>([]);
  const [status, setStatus] = useState("draft");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [consentAt, setConsentAt] = useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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

  async function loadDesk() {
    const [detailRes, worksRes] = await Promise.all([
      fetch(`/api/admin/promotion/enrollments/${params.id}`, { cache: "no-store", credentials: "include" }),
      fetch(`/api/admin/promotion/enrollments/${params.id}/works`, { cache: "no-store", credentials: "include" }),
    ]);
    const detail = await detailRes.json().catch(() => null);
    const works = await worksRes.json().catch(() => null);
    if (!detailRes.ok || !detail?.enrollment) {
      setMsg(detail?.error || "not_found");
      return;
    }
    setEnrollment(detail.enrollment);
    setStatus(detail.enrollment.status);
    setStartsAt(toDateInput(detail.enrollment.startsAt));
    setEndsAt(toDateInput(detail.enrollment.endsAt));
    setConsentAt(toDateInput(detail.enrollment.consentAt));
    setNotes(detail.enrollment.notes || "");
    setArtworks(Array.isArray(works?.artworks) ? works.artworks : []);
  }

  useEffect(() => {
    if (!authenticated) return;
    loadDesk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, params.id]);

  async function saveEnrollment() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          status,
          startsAt: startsAt || null,
          endsAt: endsAt || null,
          consentAt: consentAt || null,
          notes,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "save_failed");
      setMsg(tr("Saved.", "저장했습니다.", "保存しました。", "Enregistre."));
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "save_failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggleWork(artwork: ArtworkRow) {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/works`, {
        method: artwork.selected ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ artworkId: artwork.id }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "work_update_failed");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "work_update_failed");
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
        <button
          onClick={() => router.push("/admin/promotion")}
          style={{ border: "none", background: "transparent", color: "#8B7355", fontFamily: F, fontSize: 11, cursor: "pointer", padding: 0 }}
        >
          {tr("Back to roster", "명부로 돌아가기", "名簿へ戻る", "Retour")}
        </button>
        <h1 style={{ fontFamily: S, fontSize: 36, fontWeight: 300, marginTop: 12 }}>
          {enrollment?.artist.name || tr("Artist desk", "작가 데스크", "アーティストデスク", "Dossier artiste")}
        </h1>
        <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>
          {enrollment?.artist.artistId}
          {enrollment ? ` · ${tr("Selected", "선택", "選択", "Selection")} ${enrollment.selectedWorks.length}` : ""}
        </p>
        <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", lineHeight: 1.7 }}>
          {tr(
            "This desk records which public works will be introduced. It does not change portfolio visibility.",
            "이 데스크는 소개할 공개 작품을 기록합니다. 포트폴리오 공개 상태는 바꾸지 않습니다.",
            "紹介する公開作品を記録します。ポートフォリオの公開状態は変えません。",
            "Ce dossier enregistre les oeuvres publiques a presenter, sans changer leur visibilite.",
          )}
        </p>

        {msg && <p style={{ fontFamily: F, fontSize: 12, color: "#8B7355" }}>{msg}</p>}

        <section style={{ marginTop: 20, padding: 20, border: "1px solid #E8E3DB", background: "#FFFFFF" }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 0 }}>
            {tr("Enrollment", "참여 정보", "参加情報", "Inscription")}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            <label style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
              {tr("Status", "상태", "状態", "Statut")}
              <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, border: "1px solid #E8E3DB" }}>
                <option value="draft">draft</option>
                <option value="active">active</option>
                <option value="paused">paused</option>
                <option value="ended">ended</option>
              </select>
            </label>
            <label style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
              {tr("Start", "시작", "開始", "Debut")}
              <input type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, border: "1px solid #E8E3DB" }} />
            </label>
            <label style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
              {tr("End", "종료", "終了", "Fin")}
              <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, border: "1px solid #E8E3DB" }} />
            </label>
            <label style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
              {tr("Consent date", "동의일", "同意日", "Date de consentement")}
              <input type="date" value={consentAt} onChange={(e) => setConsentAt(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, border: "1px solid #E8E3DB" }} />
            </label>
          </div>
          <label style={{ display: "block", marginTop: 12, fontFamily: F, fontSize: 11, color: "#8A8580" }}>
            {tr("Notes", "메모", "メモ", "Notes")}
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} style={{ display: "block", width: "100%", marginTop: 6, padding: 8, border: "1px solid #E8E3DB", fontFamily: F }} />
          </label>
          <button
            onClick={saveEnrollment}
            disabled={saving}
            style={{ marginTop: 12, border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "10px 16px", fontFamily: F, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer" }}
          >
            {saving ? tr("Saving", "저장 중", "保存中", "Enregistrement") : tr("Save", "저장", "保存", "Enregistrer")}
          </button>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {tr("Public works", "공개 작품", "公開作品", "Oeuvres publiques")}
          </h2>
          {artworks.length === 0 ? (
            <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>
              {tr("No public works are available for this artist.", "이 작가의 공개 작품이 없습니다.", "公開作品がありません。", "Aucune oeuvre publique.")}
            </p>
          ) : (
            artworks.map((artwork) => (
              <div key={artwork.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
                <div>
                  <div style={{ fontFamily: F, fontSize: 14 }}>{artwork.title || artwork.caption || artwork.id}</div>
                  <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginTop: 4 }}>
                    {artwork.series?.title || tr("No series", "시리즈 없음", "シリーズなし", "Sans serie")}
                    {artwork.inPortfolio
                      ? ` · ${tr("In Selected Works", "Selected Works 포함", "Selected Works 掲載", "Dans Selected Works")}`
                      : ` · ${tr("Not in Selected Works", "Selected Works 미포함", "Selected Works 未掲載", "Hors Selected Works")}`}
                  </div>
                </div>
                <button
                  onClick={() => toggleWork(artwork)}
                  style={{
                    border: artwork.selected ? "1px solid #8B7355" : "1px solid #1A1A1A",
                    background: artwork.selected ? "#FFFFFF" : "#1A1A1A",
                    color: artwork.selected ? "#8B7355" : "#FDFBF7",
                    padding: "8px 12px",
                    fontFamily: F,
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {artwork.selected ? tr("Selected", "선택됨", "選択済み", "Selectionnee") : tr("Select", "선택", "選択", "Choisir")}
                </button>
              </div>
            ))
          )}
        </section>
      </main>
    </>
  );
}
