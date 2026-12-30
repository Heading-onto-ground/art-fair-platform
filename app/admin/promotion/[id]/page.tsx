"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";
import { useLanguage } from "@/lib/useLanguage";
import RelationshipDesk from "./RelationshipDesk";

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
  selectedWorks: Array<{
    artworkId: string;
    usableForPromotion?: boolean;
    artwork?: { title: string | null; caption: string | null; isPublic: boolean };
  }>;
};

type ContentRow = {
  id: string;
  artworkId: string | null;
  contentType: string;
  platform: string | null;
  title: string;
  planNotes: string | null;
  status: string;
  publishUrl: string | null;
  publishedAt: string | null;
  productionMinutes: number | null;
  productionCost: number | null;
  usableForPromotion: boolean;
  artwork: { title: string | null; caption: string | null; isPublic: boolean } | null;
};

type GalleryHit = {
  sourceType: string;
  sourceId: string;
  galleryName: string;
  country: string | null;
  city: string | null;
  website: string | null;
  officialContact: string | null;
  contactBlocked: boolean;
};

type GalleryRow = {
  id: string;
  sourceType: string;
  galleryName: string;
  country: string | null;
  city: string | null;
  website: string | null;
  officialContact: string | null;
  introductionReason: string | null;
  fitRationale: string | null;
  status: string;
  contactReady: boolean;
  contactBlocked: boolean;
  artwork: { title: string | null; isPublic: boolean } | null;
};

type ContactDraftRow = {
  id: string;
  galleryTargetId: string;
  artworkId: string | null;
  channel: string;
  recipient: string | null;
  language: string;
  subject: string | null;
  body: string;
  portfolioUrl: string | null;
  status: string;
  reviewedBy: string | null;
  approvedAt: string | null;
  artistConsentConfirmed: boolean;
  consentScopeNote: string | null;
  version: number;
  needsReapproval: boolean;
  usableForPromotion: boolean;
  gallery: { galleryName: string; contactBlocked: boolean; status: string };
  artwork: { title: string | null; caption: string | null; isPublic: boolean } | null;
};

type ContactEventRow = {
  id: string;
  draftId: string;
  galleryTargetId: string;
  channel: string;
  recipient: string;
  sentAt: string;
  operatorEmail: string;
  result: string;
  followUpAt: string | null;
  notes: string | null;
  gallery: { galleryName: string };
  artwork: { title: string | null; caption: string | null } | null;
};

type Summary = {
  totals: {
    contentCount: number;
    publishedCount: number;
    productionMinutes: number;
    productionCost: number;
    galleryCount: number;
    selectedGalleryCount: number;
    blockedGalleryCount: number;
    withdrawnArtworkContentCount: number;
  };
  months: Array<{
    month: string;
    contentCount: number;
    publishedCount: number;
    productionMinutes: number;
    productionCost: number;
    galleryCount: number;
    selectedGalleryCount: number;
  }>;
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
  const [contents, setContents] = useState<ContentRow[]>([]);
  const [galleries, setGalleries] = useState<GalleryRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [contentTitle, setContentTitle] = useState("");
  const [contentType, setContentType] = useState("reel");
  const [contentPlatform, setContentPlatform] = useState("instagram");
  const [contentArtworkId, setContentArtworkId] = useState("");
  const [contentNotes, setContentNotes] = useState("");
  const [contentMinutes, setContentMinutes] = useState("");
  const [contentCost, setContentCost] = useState("");
  const [galleryQuery, setGalleryQuery] = useState("");
  const [galleryCountry, setGalleryCountry] = useState("");
  const [galleryCity, setGalleryCity] = useState("");
  const [galleryHits, setGalleryHits] = useState<GalleryHit[]>([]);
  const [galleryReason, setGalleryReason] = useState("");
  const [galleryFit, setGalleryFit] = useState("");
  const [galleryArtworkId, setGalleryArtworkId] = useState("");
  const [contactDrafts, setContactDrafts] = useState<ContactDraftRow[]>([]);
  const [contactEvents, setContactEvents] = useState<ContactEventRow[]>([]);
  const [followUps, setFollowUps] = useState<ContactEventRow[]>([]);
  const [priorByGallery, setPriorByGallery] = useState<Record<string, ContactEventRow[]>>({});
  const [enrollmentBlock, setEnrollmentBlock] = useState<string | null>(null);
  const [draftGalleryId, setDraftGalleryId] = useState("");
  const [draftArtworkId, setDraftArtworkId] = useState("");
  const [draftChannel, setDraftChannel] = useState("email");
  const [draftRecipient, setDraftRecipient] = useState("");
  const [draftLanguage, setDraftLanguage] = useState("en");
  const [draftSubject, setDraftSubject] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [draftReason, setDraftReason] = useState("");
  const [draftFit, setDraftFit] = useState("");
  const [draftConsent, setDraftConsent] = useState(false);
  const [draftConsentNote, setDraftConsentNote] = useState("");
  const [eventFollowUp, setEventFollowUp] = useState("");
  const [eventNotes, setEventNotes] = useState("");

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
    const [detailRes, worksRes, contentsRes, galleriesRes, summaryRes, contactsRes] = await Promise.all([
      fetch(`/api/admin/promotion/enrollments/${params.id}`, { cache: "no-store", credentials: "include" }),
      fetch(`/api/admin/promotion/enrollments/${params.id}/works`, { cache: "no-store", credentials: "include" }),
      fetch(`/api/admin/promotion/enrollments/${params.id}/contents`, { cache: "no-store", credentials: "include" }),
      fetch(`/api/admin/promotion/enrollments/${params.id}/galleries`, { cache: "no-store", credentials: "include" }),
      fetch(`/api/admin/promotion/enrollments/${params.id}/summary`, { cache: "no-store", credentials: "include" }),
      fetch(`/api/admin/promotion/enrollments/${params.id}/contacts`, { cache: "no-store", credentials: "include" }),
    ]);
    const detail = await detailRes.json().catch(() => null);
    const works = await worksRes.json().catch(() => null);
    const contentData = await contentsRes.json().catch(() => null);
    const galleryData = await galleriesRes.json().catch(() => null);
    const summaryData = await summaryRes.json().catch(() => null);
    const contactData = await contactsRes.json().catch(() => null);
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
    setContents(Array.isArray(contentData?.contents) ? contentData.contents : []);
    setGalleries(Array.isArray(galleryData?.galleries) ? galleryData.galleries : []);
    setSummary(summaryData?.summary || null);
    setContactDrafts(Array.isArray(contactData?.drafts) ? contactData.drafts : []);
    setContactEvents(Array.isArray(contactData?.events) ? contactData.events : []);
    setFollowUps(Array.isArray(contactData?.followUps) ? contactData.followUps : []);
    setPriorByGallery(contactData?.priorByGallery && typeof contactData.priorByGallery === "object" ? contactData.priorByGallery : {});
    setEnrollmentBlock(contactData?.enrollmentBlock || null);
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

  const selectedPublicWorks = artworks.filter((artwork) => artwork.selected);
  const withdrawnSelected = (enrollment?.selectedWorks || []).filter((item) => item.usableForPromotion === false);
  const contactTargets = galleries.filter((row) => row.status === "selected");

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMsg(tr("Copied. This does not record a send.", "복사했습니다. 발송 기록은 되지 않습니다.", "コピーしました。送信記録にはなりません。", "Copie. Cela n enregistre pas un envoi."));
    } catch {
      setMsg("copy_failed");
    }
  }

  async function createDraft() {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          galleryTargetId: draftGalleryId,
          artworkId: draftArtworkId,
          channel: draftChannel,
          recipient: draftRecipient,
          language: draftLanguage,
          subject: draftSubject,
          body: draftBody,
          introductionReason: draftReason,
          fitRationale: draftFit,
          artistConsentConfirmed: draftConsent,
          consentScopeNote: draftConsentNote,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "draft_create_failed");
      setDraftBody("");
      setDraftSubject("");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "draft_create_failed");
    }
  }

  async function patchDraft(draftId: string, payload: Record<string, unknown>) {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/contacts/${draftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "draft_update_failed");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "draft_update_failed");
    }
  }

  async function recordManualContact(draft: ContactDraftRow, result: "sent" | "failed") {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          kind: "event",
          draftId: draft.id,
          result,
          channel: draft.channel,
          recipient: draft.recipient,
          followUpAt: eventFollowUp || null,
          notes: eventNotes || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "contact_record_failed");
      setEventNotes("");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "contact_record_failed");
    }
  }

  async function createContent() {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/contents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: contentTitle,
          contentType,
          platform: contentPlatform,
          artworkId: contentArtworkId || null,
          planNotes: contentNotes,
          productionMinutes: contentMinutes || null,
          productionCost: contentCost || null,
          status: "planned",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "content_create_failed");
      setContentTitle("");
      setContentNotes("");
      setContentMinutes("");
      setContentCost("");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "content_create_failed");
    }
  }

  async function markContentPublished(item: ContentRow) {
    const publishUrl = window.prompt(tr("Publish URL", "게시 URL", "公開URL", "URL de publication"), item.publishUrl || "");
    if (!publishUrl) return;
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/contents/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          status: "published",
          publishUrl,
          publishedAt: new Date().toISOString(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "content_update_failed");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "content_update_failed");
    }
  }

  async function searchGalleries() {
    setMsg(null);
    const paramsQuery = new URLSearchParams();
    if (galleryQuery.trim()) paramsQuery.set("q", galleryQuery.trim());
    if (galleryCountry.trim()) paramsQuery.set("country", galleryCountry.trim());
    if (galleryCity.trim()) paramsQuery.set("city", galleryCity.trim());
    const res = await fetch(`/api/admin/promotion/lookup/galleries?${paramsQuery.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });
    const data = await res.json().catch(() => null);
    setGalleryHits(Array.isArray(data?.galleries) ? data.galleries : []);
  }

  async function addGallery(hit: GalleryHit) {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/galleries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          sourceType: hit.sourceType,
          sourceId: hit.sourceId,
          artworkId: galleryArtworkId || null,
          introductionReason: galleryReason,
          fitRationale: galleryFit,
          status: "candidate",
          interestArtworkIds: galleryArtworkId ? [galleryArtworkId] : [],
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "gallery_create_failed");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "gallery_create_failed");
    }
  }

  async function updateGalleryStatus(row: GalleryRow, nextStatus: string) {
    setMsg(null);
    const payload: Record<string, unknown> = { status: nextStatus };
    if (nextStatus === "selected") {
      payload.introductionReason = row.introductionReason || galleryReason;
      payload.fitRationale = row.fitRationale || galleryFit;
    }
    if (nextStatus === "hold") payload.holdReason = window.prompt(tr("Hold reason", "보류 사유", "保留理由", "Motif de reserve")) || "";
    if (nextStatus === "excluded") payload.excludeReason = window.prompt(tr("Exclude reason", "제외 사유", "除外理由", "Motif d exclusion")) || "";
    try {
      const res = await fetch(`/api/admin/promotion/enrollments/${params.id}/galleries/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "gallery_update_failed");
      await loadDesk();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "gallery_update_failed");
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
          {enrollment
            ? ` · ${tr("Selected", "선택", "選択", "Selection")} ${selectedPublicWorks.length}${
                withdrawnSelected.length
                  ? ` · ${tr("Withdrawn kept", "공개 철회 보존", "非公開を保持", "Retrait conserve")} ${withdrawnSelected.length}`
                  : ""
              }`
            : ""}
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

        {withdrawnSelected.length > 0 && (
          <section style={{ marginTop: 28 }}>
            <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
              {tr("Withdrawn selected works", "공개 철회된 선택 작품", "非公開になった選択作品", "Oeuvres retirees")}
            </h2>
            <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>
              {tr(
                "Past promotion records stay. These works cannot be used for new content or gallery targeting.",
                "과거 활동 기록은 남기고, 신규 콘텐츠와 갤러리 연결에는 쓰지 않습니다.",
                "過去の記録は残し、新しい制作やギャラリー対象には使いません。",
                "L historique reste, sans nouvel usage promotionnel.",
              )}
            </p>
            {withdrawnSelected.map((item) => (
              <div key={item.artworkId} style={{ padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
                <div style={{ fontFamily: F, fontSize: 14 }}>{item.artwork?.title || item.artwork?.caption || item.artworkId}</div>
              </div>
            ))}
          </section>
        )}

        <section style={{ marginTop: 28, padding: 20, border: "1px solid #E8E3DB", background: "#FFFFFF" }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 0 }}>
            {tr("Monthly activity", "월별 활동", "月次活動", "Activite mensuelle")}
          </h2>
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>
            {tr("Contents", "콘텐츠", "コンテンツ", "Contenus")} {summary?.totals.contentCount ?? 0}
            {` · ${tr("Published", "게시", "公開", "Publie")} ${summary?.totals.publishedCount ?? 0}`}
            {` · ${tr("Minutes", "제작 시간", "制作時間", "Minutes")} ${summary?.totals.productionMinutes ?? 0}`}
            {` · ${tr("Cost", "비용", "費用", "Cout")} ${summary?.totals.productionCost ?? 0}`}
            {` · ${tr("Galleries", "갤러리", "ギャラリー", "Galeries")} ${summary?.totals.galleryCount ?? 0}`}
          </p>
          {(summary?.months || []).map((month) => (
            <div key={month.month} style={{ fontFamily: F, fontSize: 12, color: "#8A8580", marginTop: 6 }}>
              {month.month} · {month.contentCount} / {month.publishedCount} · {month.productionMinutes}m · {month.productionCost} · {month.galleryCount}
            </div>
          ))}
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {tr("Content history", "콘텐츠 제작 이력", "コンテンツ履歴", "Historique des contenus")}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8, marginBottom: 12 }}>
            <input value={contentTitle} onChange={(e) => setContentTitle(e.target.value)} placeholder={tr("Title", "제목", "タイトル", "Titre")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <select value={contentType} onChange={(e) => setContentType(e.target.value)} style={{ padding: 8, border: "1px solid #E8E3DB" }}>
              <option value="reel">Reel</option>
              <option value="carousel">Carousel</option>
              <option value="artist_spotlight">Artist Spotlight</option>
              <option value="interview">Interview</option>
              <option value="other">Other</option>
            </select>
            <input value={contentPlatform} onChange={(e) => setContentPlatform(e.target.value)} placeholder={tr("Platform", "플랫폼", "プラットフォーム", "Plateforme")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <select value={contentArtworkId} onChange={(e) => setContentArtworkId(e.target.value)} style={{ padding: 8, border: "1px solid #E8E3DB" }}>
              <option value="">{tr("No linked work", "작품 연결 없음", "作品なし", "Sans oeuvre")}</option>
              {selectedPublicWorks.map((artwork) => (
                <option key={artwork.id} value={artwork.id}>{artwork.title || artwork.caption || artwork.id}</option>
              ))}
            </select>
            <input value={contentMinutes} onChange={(e) => setContentMinutes(e.target.value)} placeholder={tr("Minutes", "제작 분", "制作分", "Minutes")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <input value={contentCost} onChange={(e) => setContentCost(e.target.value)} placeholder={tr("Cost", "비용", "費用", "Cout")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
          </div>
          <textarea value={contentNotes} onChange={(e) => setContentNotes(e.target.value)} rows={2} placeholder={tr("Plan notes", "기획 메모", "企画メモ", "Notes")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginBottom: 8 }} />
          <button onClick={createContent} style={{ border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "8px 12px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
            {tr("Record content", "콘텐츠 기록", "コンテンツ記録", "Enregistrer")}
          </button>
          <div style={{ marginTop: 16 }}>
            {contents.map((item) => (
              <div key={item.id} style={{ padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
                <div style={{ fontFamily: F, fontSize: 14 }}>{item.title}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginTop: 4 }}>
                  {item.contentType} · {item.platform || "-"} · {item.status}
                  {item.artwork ? ` · ${item.artwork.title || item.artwork.caption}` : ""}
                  {!item.usableForPromotion ? ` · ${tr("Withdrawn work", "공개 철회 작품", "非公開作品", "Oeuvre retiree")}` : ""}
                </div>
                {item.status !== "published" && item.usableForPromotion && (
                  <button onClick={() => markContentPublished(item)} style={{ marginTop: 8, border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Mark published", "게시 완료", "公開済み", "Marquer publie")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {tr("Gallery candidates", "갤러리 후보", "ギャラリー候補", "Galeries candidates")}
          </h2>
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", lineHeight: 1.7 }}>
            {tr(
              "Search existing directory, gallery profiles, and spaces. A candidate needs a reason to introduce this artist, not only a contact.",
              "기존 디렉터리, 갤러리 프로필, Space를 검색합니다. 연락처만이 아니라 이 작가를 소개할 이유가 있어야 합니다.",
              "既存ディレクトリから探し、紹介理由を記録します。",
              "Cherchez dans les sources existantes et notez la raison d introduction.",
            )}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
            <input value={galleryQuery} onChange={(e) => setGalleryQuery(e.target.value)} placeholder={tr("Name", "이름", "名前", "Nom")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <input value={galleryCountry} onChange={(e) => setGalleryCountry(e.target.value)} placeholder={tr("Country", "국가", "国", "Pays")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <input value={galleryCity} onChange={(e) => setGalleryCity(e.target.value)} placeholder={tr("City", "도시", "都市", "Ville")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <select value={galleryArtworkId} onChange={(e) => setGalleryArtworkId(e.target.value)} style={{ padding: 8, border: "1px solid #E8E3DB" }}>
              <option value="">{tr("Interest work", "관심 작품", "関心作品", "Oeuvre")}</option>
              {selectedPublicWorks.map((artwork) => (
                <option key={artwork.id} value={artwork.id}>{artwork.title || artwork.caption || artwork.id}</option>
              ))}
            </select>
          </div>
          <textarea value={galleryReason} onChange={(e) => setGalleryReason(e.target.value)} rows={2} placeholder={tr("Why introduce this artist", "이 작가를 소개하려는 이유", "紹介理由", "Raison")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <textarea value={galleryFit} onChange={(e) => setGalleryFit(e.target.value)} rows={2} placeholder={tr("Fit rationale", "적합성 근거", "適合根拠", "Adequation")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <button onClick={searchGalleries} style={{ marginTop: 8, border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "8px 12px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
            {tr("Search galleries", "갤러리 검색", "ギャラリー検索", "Chercher")}
          </button>
          {galleryHits.map((hit) => (
            <div key={`${hit.sourceType}:${hit.sourceId}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: 12, border: "1px solid #E8E3DB", background: "#FFFFFF", marginTop: 8 }}>
              <div>
                <div style={{ fontFamily: F, fontSize: 14 }}>{hit.galleryName}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
                  {[hit.city, hit.country].filter(Boolean).join(", ")} · {hit.sourceType}
                  {hit.contactBlocked ? ` · ${tr("Contact blocked", "연락 차단", "連絡停止", "Contact bloque")}` : ""}
                </div>
              </div>
              <button onClick={() => addGallery(hit)} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "8px 12px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                {tr("Add candidate", "후보 추가", "候補追加", "Ajouter")}
              </button>
            </div>
          ))}
          <div style={{ marginTop: 16 }}>
            {galleries.map((row) => (
              <div key={row.id} style={{ padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
                <div style={{ fontFamily: F, fontSize: 14 }}>{row.galleryName}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginTop: 4 }}>
                  {[row.city, row.country].filter(Boolean).join(", ")} · {row.status}
                  {row.contactBlocked ? ` · ${tr("Unsubscribed or blocked", "수신 거부 또는 차단", "配信停止", "Desabonne")}` : ""}
                  {row.introductionReason ? ` · ${row.introductionReason}` : ""}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button onClick={() => updateGalleryStatus(row, "selected")} disabled={row.contactBlocked} style={{ border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Select", "선정", "選定", "Retenir")}
                  </button>
                  <button onClick={() => updateGalleryStatus(row, "hold")} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Hold", "보류", "保留", "Reserve")}
                  </button>
                  <button onClick={() => updateGalleryStatus(row, "excluded")} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Exclude", "제외", "除外", "Exclure")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {tr("Contact drafts", "컨택 초안", "コンタクト下書き", "Brouillons de contact")}
          </h2>
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", lineHeight: 1.7 }}>
            {tr(
              "ROB does not send email or Instagram DM. Copy the approved text, send it yourself, then record the result.",
              "ROB는 이메일이나 Instagram DM을 보내지 않습니다. 승인된 문구를 복사해 직접 보낸 뒤 결과를 기록합니다.",
              "ROBはメールもDMも送りません。承認文をコピーして自分で送り、結果を記録します。",
              "ROB n envoie ni e-mail ni DM. Copiez le texte approuve, envoyez-le, puis enregistrez le resultat.",
            )}
          </p>
          {enrollmentBlock && (
            <p style={{ fontFamily: F, fontSize: 12, color: "#8B7355" }}>
              {tr("New contact is blocked", "신규 컨택이 차단되어 있습니다", "新規連絡は停止中です", "Nouveau contact bloque")}: {enrollmentBlock}
            </p>
          )}
          <div style={{ marginBottom: 12 }}>
            {contactTargets.map((row) => (
              <div key={row.id} style={{ padding: 12, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
                <div style={{ fontFamily: F, fontSize: 14 }}>{row.galleryName}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>
                  {row.officialContact || tr("No contact on file", "연락처 없음", "連絡先なし", "Pas de contact")}
                  {row.contactBlocked ? ` · ${tr("Blocked", "차단", "停止", "Bloque")}` : ""}
                  {` · ${tr("Prior contacts", "이전 연락", "過去の連絡", "Contacts precedents")} ${(priorByGallery[row.id] || []).length}`}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
            <select value={draftGalleryId} onChange={(e) => setDraftGalleryId(e.target.value)} style={{ padding: 8, border: "1px solid #E8E3DB" }}>
              <option value="">{tr("Selected gallery", "선정 갤러리", "選定ギャラリー", "Galerie retenue")}</option>
              {contactTargets.map((row) => (
                <option key={row.id} value={row.id} disabled={row.contactBlocked}>{row.galleryName}</option>
              ))}
            </select>
            <select value={draftArtworkId} onChange={(e) => setDraftArtworkId(e.target.value)} style={{ padding: 8, border: "1px solid #E8E3DB" }}>
              <option value="">{tr("Introduced work", "소개 작품", "紹介作品", "Oeuvre presentee")}</option>
              {selectedPublicWorks.map((artwork) => (
                <option key={artwork.id} value={artwork.id}>{artwork.title || artwork.caption || artwork.id}</option>
              ))}
            </select>
            <select value={draftChannel} onChange={(e) => setDraftChannel(e.target.value)} style={{ padding: 8, border: "1px solid #E8E3DB" }}>
              <option value="email">Email</option>
              <option value="instagram_dm">Instagram DM</option>
              <option value="other">Other</option>
            </select>
            <input value={draftRecipient} onChange={(e) => setDraftRecipient(e.target.value)} placeholder={tr("Recipient", "수신처", "宛先", "Destinataire")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <input value={draftLanguage} onChange={(e) => setDraftLanguage(e.target.value)} placeholder={tr("Language", "언어", "言語", "Langue")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
            <input value={draftSubject} onChange={(e) => setDraftSubject(e.target.value)} placeholder={tr("Subject", "제목", "件名", "Objet")} style={{ padding: 8, border: "1px solid #E8E3DB" }} />
          </div>
          <textarea value={draftReason} onChange={(e) => setDraftReason(e.target.value)} rows={2} placeholder={tr("Why this gallery", "선정 이유", "選定理由", "Raison")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <textarea value={draftFit} onChange={(e) => setDraftFit(e.target.value)} rows={2} placeholder={tr("Fit rationale", "적합성 근거", "適合根拠", "Adequation")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <textarea value={draftBody} onChange={(e) => setDraftBody(e.target.value)} rows={4} placeholder={tr("Introduction body", "소개문 본문", "紹介文", "Texte")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontFamily: F, fontSize: 12 }}>
            <input type="checkbox" checked={draftConsent} onChange={(e) => setDraftConsent(e.target.checked)} />
            {tr("Artist confirmed this promotion scope", "작가가 이 홍보 범위를 확인했습니다", "作家がこの紹介範囲を確認しました", "L artiste a confirme ce perimetre")}
          </label>
          <input value={draftConsentNote} onChange={(e) => setDraftConsentNote(e.target.value)} placeholder={tr("Consent scope note", "동의 범위 메모", "同意範囲メモ", "Note de consentement")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <button onClick={createDraft} disabled={Boolean(enrollmentBlock)} style={{ marginTop: 8, border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "8px 12px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
            {tr("Save draft", "초안 저장", "下書き保存", "Enregistrer le brouillon")}
          </button>

          <div style={{ marginTop: 16 }}>
            {contactDrafts.map((draft) => (
              <div key={draft.id} style={{ padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
                <div style={{ fontFamily: F, fontSize: 14 }}>{draft.gallery.galleryName} · {draft.channel} · v{draft.version}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginTop: 4 }}>
                  {draft.status}
                  {draft.needsReapproval ? ` · ${tr("Needs reapproval", "재승인 필요", "再承認が必要", "Reapprobation requise")}` : ""}
                  {draft.reviewedBy ? ` · ${draft.reviewedBy}` : ""}
                  {draft.approvedAt ? ` · ${draft.approvedAt.slice(0, 10)}` : ""}
                  {draft.artwork ? ` · ${draft.artwork.title || draft.artwork.caption}` : ""}
                  {!draft.usableForPromotion ? ` · ${tr("Withdrawn work", "공개 철회 작품", "非公開作品", "Oeuvre retiree")}` : ""}
                </div>
                <div style={{ fontFamily: F, fontSize: 12, marginTop: 8, whiteSpace: "pre-wrap" }}>{draft.subject ? `${draft.subject}\n\n` : ""}{draft.body}{draft.portfolioUrl ? `\n\n${draft.portfolioUrl}` : ""}</div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button onClick={() => copyText(draft.channel === "email" ? `${draft.subject || ""}\n\n${draft.body}\n\n${draft.portfolioUrl || ""}` : `${draft.body}\n\n${draft.portfolioUrl || ""}`)} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Copy text", "문구 복사", "文面コピー", "Copier")}
                  </button>
                  <button onClick={() => patchDraft(draft.id, { status: "review", artistConsentConfirmed: draft.artistConsentConfirmed || draftConsent })} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Submit review", "검토 요청", "確認依頼", "Soumettre")}
                  </button>
                  <button onClick={() => patchDraft(draft.id, { status: "approved", artistConsentConfirmed: true })} style={{ border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Approve", "승인", "承認", "Approuver")}
                  </button>
                  <button onClick={() => patchDraft(draft.id, { status: "rejected", rejectedReason: window.prompt(tr("Reject reason", "반려 사유", "却下理由", "Motif de rejet")) || "" })} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Reject", "반려", "却下", "Rejeter")}
                  </button>
                  <button onClick={() => recordManualContact(draft, "sent")} style={{ border: "1px solid #1A1A1A", background: "#FFFFFF", color: "#1A1A1A", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Record manual send", "수동 발송 기록", "手動送信を記録", "Enregistrer l envoi")}
                  </button>
                  <button onClick={() => recordManualContact(draft, "failed")} style={{ border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" }}>
                    {tr("Record failure", "실패 기록", "失敗を記録", "Enregistrer l echec")}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <input value={eventFollowUp} onChange={(e) => setEventFollowUp(e.target.value)} type="date" style={{ padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
          <textarea value={eventNotes} onChange={(e) => setEventNotes(e.target.value)} rows={2} placeholder={tr("Operator notes for the next recorded result", "다음 기록에 남길 운영 메모", "次の記録メモ", "Notes")} style={{ width: "100%", padding: 8, border: "1px solid #E8E3DB", marginTop: 8 }} />
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {tr("Contact timeline", "컨택 타임라인", "コンタクト履歴", "Historique des contacts")}
          </h2>
          {contactEvents.map((event) => (
            <div key={event.id} style={{ padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8 }}>
              <div style={{ fontFamily: F, fontSize: 14 }}>{event.gallery.galleryName} · {event.result}</div>
              <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginTop: 4 }}>
                {event.sentAt.slice(0, 16).replace("T", " ")} · {event.channel} · {event.recipient} · {event.operatorEmail}
                {event.artwork ? ` · ${event.artwork.title || event.artwork.caption}` : ""}
                {event.followUpAt ? ` · ${tr("Follow up", "후속", "フォロー", "Suivi")} ${event.followUpAt.slice(0, 10)}` : ""}
              </div>
              {event.notes ? <div style={{ fontFamily: F, fontSize: 12, marginTop: 6 }}>{event.notes}</div> : null}
            </div>
          ))}
          <h3 style={{ fontFamily: F, fontSize: 12, marginTop: 16 }}>{tr("Follow-up schedule", "후속 연락 일정", "フォロー予定", "Planning de suivi")}</h3>
          {followUps.map((event) => (
            <div key={`follow-${event.id}`} style={{ fontFamily: F, fontSize: 12, color: "#8A8580", marginTop: 6 }}>
              {event.followUpAt?.slice(0, 10)} · {event.gallery.galleryName} · {event.recipient}
            </div>
          ))}
        </section>

        {enrollment && (
          <RelationshipDesk
            enrollmentId={enrollment.id}
            refreshKey={JSON.stringify([
              enrollment.status,
              enrollment.consentAt,
              artworks.map((a) => [a.id, a.selected, a.isPublic]),
              galleries.map((g) => [g.id, g.status, g.contactBlocked]),
              contactEvents.map((e) => e.id),
            ])}
          />
        )}
      </main>
    </>
  );
}
