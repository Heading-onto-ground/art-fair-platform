"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";
import { useLanguage } from "@/lib/useLanguage";

type AdminCategory = {
  title: string;
  description: string;
  href: string;
};

type BotPost = {
  id: string;
  authorName: string;
  category: string;
  title: string;
  createdAt: number;
};

type HealthSummary = {
  signups: {
    last7Days: { artist: number; gallery: number; curator: number; total: number };
    last30Days: { artist: number; gallery: number; curator: number; total: number };
  };
  profileHealth: {
    artists: { total: number; completed: number; completionRate: number; activated: number };
    galleries: { total: number; completed: number; completionRate: number };
  };
  funnel30d: {
    artists: { signups: number; profileStarted: number; profileCompleted: number; activatedPortfolio: number };
    galleries: { signups: number; profileStarted: number; profileCompleted: number };
  };
  operations: {
    supportNeedsReply: number;
    pendingExternalOutreach: number;
    failedEmails24h: number;
    openCallsCreated7d: number;
  };
  actions: Array<{ label: string; href: string; level: "high" | "medium" | "low" }>;
};

type DailyIngestSummary = {
  ok: boolean;
  hours: number;
  since: string;
  counts: { openCalls: number; platformGalleries: number; directoryGalleries: number };
  openCalls: Array<{
    id: string;
    theme: string;
    gallery: string;
    city: string;
    country: string;
    deadline: string;
    isExternal: boolean;
    createdAt: number;
    updatedAt: number;
    change: "new" | "updated";
  }>;
  platformGalleries: Array<{
    userId: string;
    email: string;
    galleryId: string;
    name: string;
    city: string;
    country: string;
    change: "signup" | "profile_touch";
    userCreatedAt: number;
    profileUpdatedAt: number | null;
  }>;
  directoryGalleries: Array<{
    id: string;
    email: string;
    galleryName: string;
    country: string | null;
    city: string | null;
    source: string;
    createdAt: number;
    updatedAt: number;
    change: "new" | "updated";
  }>;
};

export default function AdminHomePage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const [botsSeeded, setBotsSeeded] = useState(false);
  const [botPosts, setBotPosts] = useState<BotPost[]>([]);
  const [botRunning, setBotRunning] = useState(false);
  const [botRunMsg, setBotRunMsg] = useState<string | null>(null);
  const [botExists, setBotExists] = useState(0);
  const [botDeleting, setBotDeleting] = useState(false);
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [dailyIngest, setDailyIngest] = useState<DailyIngestSummary | null>(null);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [ingestHours, setIngestHours] = useState(24);
  const [ingestNonce, setIngestNonce] = useState(0);

  const BOT_LIST = [
    { name: "Yuna Kim", genre: "Photography", location: "Seoul, Korea" },
    { name: "Marco Rossi", genre: "Painting", location: "Milan, Italy" },
    { name: "Aiko Tanaka", genre: "Sculpture", location: "Tokyo, Japan" },
    { name: "Léa Dubois", genre: "Mixed Media", location: "Paris, France" },
    { name: "Sofia Moreau", genre: "Drawing", location: "Lyon, France" },
    { name: "James Park", genre: "Video Art", location: "Busan, Korea" },
    { name: "Nina Vogel", genre: "Textile", location: "Berlin, Germany" },
    { name: "Carlos Vega", genre: "Printmaking", location: "Barcelona, Spain" },
    { name: "Mia Chen", genre: "Ceramics", location: "Shanghai, China" },
    { name: "Oliver Berg", genre: "Installation", location: "Stockholm, Sweden" },
  ];

  useEffect(() => {
    if (!authenticated) return;
    fetch("/api/admin/seed-bots", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d.bots) && d.bots.length > 0) setBotsSeeded(true); })
      .catch(() => {});
    fetch("/api/admin/community-bot", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.botsExist) setBotExists(d.botsExist);
        if (Array.isArray(d.recentPosts)) setBotPosts(d.recentPosts);
      })
      .catch(() => {});
    fetch("/api/admin/health", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) setHealth(d);
      })
      .catch(() => {});
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    (async () => {
      setDailyLoading(true);
      try {
        const res = await fetch(`/api/admin/daily-ingest?hours=${ingestHours}`, {
          credentials: "include",
          cache: "no-store",
        });
        const d = await res.json().catch(() => null);
        if (!cancelled && d?.ok) setDailyIngest(d as DailyIngestSummary);
        else if (!cancelled) setDailyIngest(null);
      } catch {
        if (!cancelled) setDailyIngest(null);
      } finally {
        if (!cancelled) setDailyLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authenticated, ingestHours, ingestNonce]);

  const tr = (en: string, ko: string, ja: string, fr: string) =>
    lang === "ko" ? ko : lang === "ja" ? ja : lang === "fr" ? fr : en;

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/me", {
          cache: "no-store",
          credentials: "include",
        });
        const data = await res.json();
        if (data?.authenticated) {
          setAuthenticated(true);
        } else {
          setAuthenticated(false);
          router.replace("/admin/login");
        }
      } catch {
        setAuthenticated(false);
        router.replace("/admin/login");
      }
    })();
  }, [router]);

  if (authenticated === null) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#FDFBF7",
        }}
      >
        <p style={{ fontFamily: F, fontSize: 13, color: "#B0AAA2" }}>
          {tr("Authenticating...", "인증 중...", "認証中...", "Authentification...")}
        </p>
      </main>
    );
  }

  if (!authenticated) return null;

  const categories: AdminCategory[] = [
    {
      title: tr("Growth Dashboard", "성장 대시보드", "成長ダッシュボード", "Tableau croissance"),
      description: tr(
        "Run outreach, crawlers, and reminder automations.",
        "아웃리치, 크롤러, 리마인더 자동화를 운영합니다.",
        "アウトリーチ、クローラー、リマインダー自動化を運用します。",
        "Pilotez outreach, crawler et rappels automatiques."
      ),
      href: "/admin/outreach",
    },
    {
      title: tr("Users", "가입자", "ユーザー", "Utilisateurs"),
      description: tr(
        "Check artist/gallery signups and profile completion.",
        "작가/갤러리 가입 현황과 프로필 완성도를 확인합니다.",
        "アーティスト/ギャラリー登録状況とプロフィール完成度を確認します。",
        "Consultez inscriptions et completion des profils."
      ),
      href: "/admin/users",
    },
    {
      title: tr("User messages", "가입자 쪽지", "ユーザー側メモ", "Messages utilisateurs"),
      description: tr(
        "View and reply to in-platform notes from artists, galleries, and curators.",
        "로그인 사용자가 보낸 플랫폼 내 쪽지를 확인하고 답장합니다.",
        "ログインユーザーからのプラットフォーム内メッセージを確認・返信します。",
        "Consultez et repondez aux messages des utilisateurs sur la plateforme."
      ),
      href: "/admin/support",
    },
    {
      title: tr("Sources", "소스", "ソース", "Sources"),
      description: tr(
        "Manage gallery source JSON and trigger sync instantly.",
        "갤러리 소스 JSON을 관리하고 즉시 동기화합니다.",
        "ギャラリーソースJSONを管理し、即時同期します。",
        "Gerez le JSON des sources et synchronisez immediatement."
      ),
      href: "/admin/sources",
    },
    {
      title: tr("Preview", "미리보기", "プレビュー", "Apercu"),
      description: tr(
        "Preview artist/gallery pages in admin read-only mode.",
        "아티스트/갤러리 페이지를 관리자 읽기전용으로 미리 봅니다.",
        "アーティスト/ギャラリーページを管理者の閲覧専用でプレビューします。",
        "Previsualisez les pages artiste/galerie en lecture seule."
      ),
      href: "/artist?adminView=1",
    },
    {
      title: tr("About Editor", "소개 편집", "About編集", "Edition About"),
      description: tr(
        "Edit About page text and founder image.",
        "About 페이지 텍스트와 창립자 이미지를 수정합니다.",
        "Aboutページのテキストと創設者画像を編集します。",
        "Modifiez les textes About et l'image du fondateur."
      ),
      href: "/admin/about",
    },
    {
      title: tr("Security", "보안", "セキュリティ", "Securite"),
      description: tr(
        "Apply Supabase RLS hardening and permission cleanup.",
        "Supabase RLS 강화 및 권한 정리를 적용합니다.",
        "Supabase RLS強化と権限クリーンアップを適用します。",
        "Appliquez le renforcement RLS et le nettoyage des droits Supabase."
      ),
      href: "/admin/security",
    },
    {
      title: tr("Mail", "메일", "メール", "Mail"),
      description: tr(
        "Send direct emails from admin with reply-to support.",
        "관리자에서 회신 주소를 포함해 직접 메일을 발송합니다.",
        "管理画面から返信先付きで直接メールを送信します。",
        "Envoyez des emails directs depuis l'admin avec adresse de reponse."
      ),
      href: "/admin/mail",
    },
    {
      title: tr("Agent Logs", "업무일지", "業務ログ", "Journal agent"),
      description: tr(
        "Review daily AI agent work logs generated automatically.",
        "AI 에이전트의 일일 자동 업무 기록을 확인합니다.",
        "AIエージェントの日次自動ログを確認します。",
        "Consultez les journaux quotidiens automatiques des agents IA."
      ),
      href: "/admin/agent-logs",
    },
    {
      title: tr("Gallery Emails", "갤러리 이메일", "ギャラリーメール", "Emails galeries"),
      description: tr(
        "View all gallery email addresses in the directory.",
        "디렉토리에 등록된 모든 갤러리 이메일 주소를 확인합니다.",
        "ディレクトリ登録済みの全ギャラリーメールを確認します。",
        "Consultez tous les emails de galeries dans le repertoire."
      ),
      href: "/admin/gallery-emails",
    },
    {
      title: tr("Community topics", "커뮤니티 주제", "コミュニティ主題", "Sujets"),
      description: tr(
        "Open a topic project, change its status, and review community reports.",
        "공동 작업 주제를 만들고 상태를 바꾸며 신고를 검토합니다.",
        "共同制作の主題を作り、状態を変え、通報を確認します。",
        "Ouvrez un sujet, changez son statut et relisez les signalements."
      ),
      href: "/admin/community/topics",
    },
    {
      title: tr("Community", "커뮤니티 관리", "コミュニティ管理", "Communauté"),
      description: tr(
        "Post comments as admin and delete any user comment.",
        "관리자 이름으로 댓글을 달고 사용자 댓글을 삭제합니다.",
        "管理者名でコメントし、ユーザーコメントを削除します。",
        "Commentez en tant qu'admin et supprimez les commentaires."
      ),
      href: "/admin/community",
    },
    {
      title: tr("Rejected Artists", "거절 사례 검수", "却下事例レビュー", "Revue des cas refuses"),
      description: tr(
        "Review anonymous artist rejection testimonies and publish selected stories.",
        "작가 익명 제보를 검수하고 공개할 사례를 선별합니다.",
        "アーティスト匿名投稿を審査し、公開する事例を選びます。",
        "Examinez les temoignages anonymes et publiez les cas selectionnes."
      ),
      href: "/admin/rejected-artists",
    },
    {
      title: tr("Labor Survey", "노동 설문", "労働アンケート", "Enquete travail"),
      description: tr(
        "Manage pre-event artist labor surveys, view responses, and control campaign status.",
        "간담회 사전 설문 캠페인을 관리하고 응답을 확인합니다.",
        "イベント前アンケートキャンペーンを管理し、回答を確認します。",
        "Gerez les enquetes pre-evenement et consultez les reponses."
      ),
      href: "/admin/labor-survey",
    },
  ];

  return (
    <>
      <AdminTopBar />
      <main style={{ maxWidth: 1040, margin: "0 auto", padding: "56px 40px" }}>
        <div style={{ marginBottom: 34 }}>
          <span
            style={{
              fontFamily: F,
              fontSize: 10,
              fontWeight: 500,
              letterSpacing: "0.2em",
              textTransform: "uppercase",
              color: "#8B7355",
            }}
          >
            {tr("Admin Home", "관리자 홈", "管理ホーム", "Accueil admin")}
          </span>
          <h1
            style={{
              fontFamily: S,
              fontSize: 40,
              fontWeight: 300,
              color: "#1A1A1A",
              marginTop: 8,
            }}
          >
            {tr("Control Center", "컨트롤 센터", "コントロールセンター", "Centre de controle")}
          </h1>
        </div>

        {health && (
          <section style={{ marginBottom: 26, border: "1px solid #E8E3DB", background: "#FFFFFF", padding: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <span
                style={{
                  fontFamily: F,
                  fontSize: 10,
                  fontWeight: 500,
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#8B7355",
                }}
              >
                {tr("Today priorities", "오늘 우선순위", "本日の優先順位", "Priorités du jour")}
              </span>
              <span style={{ fontFamily: F, fontSize: 11, color: "#B0AAA2" }}>
                7d signups: {health.signups.last7Days.total}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 10, marginBottom: 14 }}>
              <div style={{ border: "1px solid #F0EBE3", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Support
                </div>
                <div style={{ fontFamily: S, fontSize: 28, color: "#1A1A1A", marginTop: 6 }}>{health.operations.supportNeedsReply}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>threads needing reply</div>
              </div>
              <div style={{ border: "1px solid #F0EBE3", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Outreach
                </div>
                <div style={{ fontFamily: S, fontSize: 28, color: "#1A1A1A", marginTop: 6 }}>{health.operations.pendingExternalOutreach}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>pending follow-up</div>
              </div>
              <div style={{ border: "1px solid #F0EBE3", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Profile completion
                </div>
                <div style={{ fontFamily: S, fontSize: 28, color: "#1A1A1A", marginTop: 6 }}>
                  {Math.round(health.profileHealth.artists.completionRate * 100)}%
                </div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>artist completion rate</div>
              </div>
              <div style={{ border: "1px solid #F0EBE3", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Failed emails
                </div>
                <div style={{ fontFamily: S, fontSize: 28, color: "#1A1A1A", marginTop: 6 }}>{health.operations.failedEmails24h}</div>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>last 24 hours</div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
              <div style={{ border: "1px solid #F0EBE3", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  Artist funnel (30d)
                </div>
                <div style={{ fontFamily: F, fontSize: 12, color: "#4A4540", lineHeight: 1.9 }}>
                  Signups {health.funnel30d.artists.signups} → Started {health.funnel30d.artists.profileStarted} → Completed {health.funnel30d.artists.profileCompleted} → Activated {health.funnel30d.artists.activatedPortfolio}
                </div>
              </div>
              <div style={{ border: "1px solid #F0EBE3", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  Gallery funnel (30d)
                </div>
                <div style={{ fontFamily: F, fontSize: 12, color: "#4A4540", lineHeight: 1.9 }}>
                  Signups {health.funnel30d.galleries.signups} → Started {health.funnel30d.galleries.profileStarted} → Completed {health.funnel30d.galleries.profileCompleted}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {health.actions.map((a) => (
                <button
                  key={`${a.href}-${a.label}`}
                  onClick={() => router.push(a.href)}
                  style={{
                    border: "1px solid #E8E3DB",
                    background: a.level === "high" ? "#FFF6F5" : a.level === "medium" ? "#FFFBF3" : "#F8F7F4",
                    color: "#4A4540",
                    padding: "8px 12px",
                    fontFamily: F,
                    fontSize: 11,
                    letterSpacing: "0.04em",
                    textTransform: "none",
                    cursor: "pointer",
                  }}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </section>
        )}

        <section style={{ marginBottom: 26, border: "1px solid #E8E3DB", background: "#FFFFFF", padding: 18 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
            <span
              style={{
                fontFamily: F,
                fontSize: 10,
                fontWeight: 500,
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "#8B7355",
              }}
            >
              {tr("Recent crawler & listings", "최근 반영 내역", "最近の反映", "Ajouts récents")}
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              {([24, 48, 168] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setIngestHours(h)}
                  style={{
                    padding: "6px 12px",
                    border: ingestHours === h ? "1px solid #1A1A1A" : "1px solid #E8E3DB",
                    background: ingestHours === h ? "#1A1A1A" : "#FFFFFF",
                    color: ingestHours === h ? "#FDFBF7" : "#4A4540",
                    fontFamily: F,
                    fontSize: 10,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    cursor: "pointer",
                  }}
                >
                  {h === 168 ? tr("7d", "7일", "7日", "7j") : h === 48 ? tr("48h", "48시간", "48時間", "48h") : tr("24h", "24시간", "24時間", "24h")}
                </button>
              ))}
              <button
                type="button"
                disabled={dailyLoading}
                onClick={() => setIngestNonce((n) => n + 1)}
                style={{
                  padding: "6px 12px",
                  border: "1px solid #E8E3DB",
                  background: "transparent",
                  fontFamily: F,
                  fontSize: 10,
                  letterSpacing: "0.06em",
                  cursor: dailyLoading ? "not-allowed" : "pointer",
                  color: "#6A6560",
                }}
                title={tr("Reload", "다시 불러오기", "再読み込み", "Recharger")}
              >
                {dailyLoading ? "…" : tr("Refresh", "새로고침", "更新", "Actualiser")}
              </button>
            </div>
          </div>
          {dailyIngest && (
            <p style={{ fontFamily: F, fontSize: 11, color: "#8A8580", margin: "0 0 14px 0" }}>
              {tr("Window starts at (UTC)", "기준 시각 UTC", "基準 UTC", "Depuis UTC")}: {dailyIngest.since} ·{" "}
              {tr("Open calls", "오픈콜", "オープンコール", "Open calls")}: {dailyIngest.counts.openCalls}
              {" · "}
              {tr("Platform galleries", "플랫폼 갤러리 가입·프로필", "プラットフォームギャラリー", "Galeries plateforme")}:{" "}
              {dailyIngest.counts.platformGalleries}
              {" · "}
              {tr("Directory (crawl)", "이메일 디렉터리(크롤)", "ディレクトリ", "Répertoire")}:{" "}
              {dailyIngest.counts.directoryGalleries}
            </p>
          )}
          {dailyLoading && !dailyIngest ? (
            <p style={{ fontFamily: F, fontSize: 12, color: "#B0AAA2", margin: 0 }}>
              {tr("Loading…", "불러오는 중…", "読み込み中…", "Chargement…")}
            </p>
          ) : dailyIngest ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14 }}>
              <div style={{ border: "1px solid #F0EBE3" }}>
                <div
                  style={{
                    padding: "8px 10px",
                    borderBottom: "1px solid #F0EBE3",
                    fontFamily: F,
                    fontSize: 9,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: "#B0AAA2",
                  }}
                >
                  {tr("Open calls (created/updated)", "오픈콜 (신규·수정)", "オープンコール", "Open calls")}
                </div>
                <div style={{ maxHeight: 280, overflow: "auto" }}>
                  {dailyIngest.openCalls.length === 0 ? (
                    <p style={{ padding: 12, fontFamily: F, fontSize: 11, color: "#B0AAA2", margin: 0 }}>—</p>
                  ) : (
                    dailyIngest.openCalls.map((o) => (
                      <div
                        key={o.id}
                        style={{
                          padding: "8px 10px",
                          borderBottom: "1px solid #F7F4F0",
                          fontFamily: F,
                          fontSize: 11,
                          color: "#4A4540",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                          <span style={{ fontSize: 9, color: o.change === "new" ? "#4A7C59" : "#8B7355", textTransform: "uppercase" }}>
                            {o.change === "new" ? tr("New", "신규", "新規", "Nouv.") : tr("Updated", "수정", "更新", "Maj")}
                            {o.isExternal ? ` · ${tr("ext", "외부", "外部", "ext")}` : ""}
                          </span>
                          <a
                            href={`/open-calls/${o.id}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ fontSize: 9, color: "#8B7355", textDecoration: "none", whiteSpace: "nowrap" }}
                          >
                            {tr("Open", "열기", "開く", "Ouvrir")} →
                          </a>
                        </div>
                        <div style={{ marginTop: 4, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.theme}</div>
                        <div style={{ marginTop: 2, fontSize: 10, color: "#8A8580", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {o.gallery} · {o.city}, {o.country} · DL {o.deadline}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div style={{ border: "1px solid #F0EBE3" }}>
                <div
                  style={{
                    padding: "8px 10px",
                    borderBottom: "1px solid #F0EBE3",
                    fontFamily: F,
                    fontSize: 9,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: "#B0AAA2",
                  }}
                >
                  {tr("Gallery directory (email crawl)", "갤러리 디렉터리", "ギャラリーディレクトリ", "Répertoire emails")}
                </div>
                <div style={{ maxHeight: 280, overflow: "auto" }}>
                  {dailyIngest.directoryGalleries.length === 0 ? (
                    <p style={{ padding: 12, fontFamily: F, fontSize: 11, color: "#B0AAA2", margin: 0 }}>—</p>
                  ) : (
                    dailyIngest.directoryGalleries.map((g) => (
                      <div key={g.id} style={{ padding: "8px 10px", borderBottom: "1px solid #F7F4F0", fontFamily: F, fontSize: 11 }}>
                        <span style={{ fontSize: 9, color: g.change === "new" ? "#4A7C59" : "#8B7355", textTransform: "uppercase" }}>
                          {g.change === "new" ? tr("New", "신규", "新規", "Nouv.") : tr("Updated", "수정", "更新", "Maj")}
                        </span>
                        <div style={{ marginTop: 4, fontWeight: 500 }}>{g.galleryName}</div>
                        <div style={{ marginTop: 2, fontSize: 10, color: "#8A8580", wordBreak: "break-all" }}>{g.email}</div>
                        <div style={{ marginTop: 2, fontSize: 10, color: "#B0AAA2" }}>{g.source}</div>
                      </div>
                    ))
                  )}
                </div>
                <div style={{ padding: "6px 10px", borderTop: "1px solid #F0EBE3" }}>
                  <button
                    type="button"
                    onClick={() => router.push("/admin/gallery-emails")}
                    style={{
                      padding: "4px 0",
                      border: "none",
                      background: "none",
                      color: "#8B7355",
                      fontFamily: F,
                      fontSize: 10,
                      cursor: "pointer",
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                    }}
                  >
                    {tr("Full gallery emails →", "갤러리 이메일 전체 →", "一覧へ →", "Tout voir →")}
                  </button>
                </div>
              </div>

              <div style={{ border: "1px solid #F0EBE3" }}>
                <div
                  style={{
                    padding: "8px 10px",
                    borderBottom: "1px solid #F0EBE3",
                    fontFamily: F,
                    fontSize: 9,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: "#B0AAA2",
                  }}
                >
                  {tr("Platform gallery accounts", "플랫폼 가입 갤러리", "登録ギャラリー", "Galeries inscrites")}
                </div>
                <div style={{ maxHeight: 280, overflow: "auto" }}>
                  {dailyIngest.platformGalleries.length === 0 ? (
                    <p style={{ padding: 12, fontFamily: F, fontSize: 11, color: "#B0AAA2", margin: 0 }}>—</p>
                  ) : (
                    dailyIngest.platformGalleries.map((g) => (
                      <div key={g.userId} style={{ padding: "8px 10px", borderBottom: "1px solid #F7F4F0", fontFamily: F, fontSize: 11 }}>
                        <span style={{ fontSize: 9, color: g.change === "signup" ? "#4A7C59" : "#8B7355", textTransform: "uppercase" }}>
                          {g.change === "signup"
                            ? tr("Signup", "가입", "登録", "Inscr.")
                            : tr("Profile", "프로필", "プロフィール", "Profil")}
                        </span>
                        <div style={{ marginTop: 4, fontWeight: 500 }}>{g.name || g.galleryId || g.email}</div>
                        <div style={{ marginTop: 2, fontSize: 10, color: "#8A8580", wordBreak: "break-all" }}>{g.email}</div>
                        <div style={{ marginTop: 2, fontSize: 10, color: "#B0AAA2" }}>
                          {[g.city, g.country].filter(Boolean).join(", ") || "—"}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div style={{ padding: "6px 10px", borderTop: "1px solid #F0EBE3" }}>
                  <button
                    type="button"
                    onClick={() => router.push("/admin/users")}
                    style={{
                      padding: "4px 0",
                      border: "none",
                      background: "none",
                      color: "#8B7355",
                      fontFamily: F,
                      fontSize: 10,
                      cursor: "pointer",
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                    }}
                  >
                    {tr("Users →", "가입자 →", "ユーザー →", "Utilisateurs →")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p style={{ fontFamily: F, fontSize: 12, color: "#B0AAA2", margin: 0 }}>—</p>
          )}
        </section>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 14,
          }}
        >
          {categories.map((c) => (
            <button
              key={c.href}
              onClick={() => router.push(c.href)}
              style={{
                border: "1px solid #E8E3DB",
                background: "#FFFFFF",
                textAlign: "left",
                padding: "22px 22px 24px",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  fontFamily: S,
                  fontSize: 24,
                  color: "#1A1A1A",
                  marginBottom: 10,
                }}
              >
                {c.title}
              </div>
              <div
                style={{
                  fontFamily: F,
                  fontSize: 12,
                  lineHeight: 1.7,
                  color: "#8A8580",
                }}
              >
                {c.description}
              </div>
            </button>
          ))}
        </div>

        <div style={{ marginTop: 32, paddingTop: 24, borderTop: "1px solid #E8E3DB", display: "flex", alignItems: "center", gap: 16 }}>
          <button
            onClick={async () => {
              setSeedMsg("...");
              const res = await fetch("/api/admin/seed-bots", { method: "POST", credentials: "include" });
              const data = await res.json().catch(() => null);
              setSeedMsg(data?.created?.length ? `봇 생성 완료 (${data.created.length}개)` : "이미 모두 존재합니다.");
              setBotsSeeded(true);
            }}
            style={{ padding: "10px 24px", border: "1px solid #E8E3DB", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer" }}
          >
            {tr("Seed Bot Accounts", "봇 계정 생성", "ボットアカウント生成", "Créer bots")}
          </button>
          {seedMsg && <span style={{ fontFamily: F, fontSize: 12, color: "#8A8580" }}>{seedMsg}</span>}
        </div>
        {botsSeeded && (
          <div style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
            {BOT_LIST.map((b) => (
              <div key={b.name} style={{ padding: "8px 14px", border: "1px solid #E8E3DB", background: "#FFFFFF", fontFamily: F, fontSize: 11, color: "#8A8580" }}>
                <span style={{ color: "#1A1A1A", fontWeight: 500 }}>{b.name}</span> · {b.genre} · {b.location}
              </div>
            ))}
          </div>
        )}

        {/* Community Bot Section */}
        <div style={{ marginTop: 40, paddingTop: 28, borderTop: "1px solid #E8E3DB" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div>
              <span style={{ fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", color: "#8B7355" }}>
                {tr("Community Bot", "커뮤니티 봇", "コミュニティボット", "Bot communauté")}
              </span>
              <div style={{ fontFamily: F, fontSize: 12, color: "#8A8580", marginTop: 4 }}>
                {botExists > 0
                  ? tr(`${botExists} bot accounts active · auto-runs daily 11:00 UTC`, `봇 계정 ${botExists}개 활성 · 매일 UTC 11:00 자동 실행`, `ボット${botExists}件アクティブ · 毎日UTC11:00自動実行`, `${botExists} bots actifs · exécution quotidienne 11h UTC`)
                  : tr("Bot accounts not seeded yet", "봇 계정이 아직 생성되지 않았습니다", "ボットアカウント未作成", "Comptes bots non créés")}
              </div>
            </div>
            <button
              disabled={botDeleting}
              onClick={async () => {
                if (!window.confirm("find_exhibit / find_collab / meetup 카테고리 글을 모두 삭제합니다. 계속하시겠습니까?")) return;
                setBotDeleting(true);
                setBotRunMsg(null);
                try {
                  const res = await fetch("/api/admin/community-bot", { method: "DELETE", credentials: "include" });
                  const data = await res.json().catch(() => null);
                  setBotRunMsg(data?.ok ? `삭제 완료 (${data.deleted}건)` : "삭제 실패");
                  const updated = await fetch("/api/admin/community-bot", { credentials: "include" }).then(r => r.json()).catch(() => null);
                  if (updated?.recentPosts) setBotPosts(updated.recentPosts);
                } finally {
                  setBotDeleting(false);
                }
              }}
              style={{ padding: "10px 24px", border: "1px solid #C44", background: botDeleting ? "#8A8580" : "#C44444", color: "#FDFBF7", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: botDeleting ? "not-allowed" : "pointer", whiteSpace: "nowrap" }}
            >
              {botDeleting ? "삭제 중..." : "비봇 카테고리 글 삭제"}
            </button>
            <button
              disabled={botRunning}
              onClick={async () => {
                setBotRunning(true);
                setBotRunMsg(null);
                try {
                  const res = await fetch("/api/admin/community-bot", { method: "POST", credentials: "include" });
                  const data = await res.json().catch(() => null);
                  if (data?.ok && Array.isArray(data.results)) {
                    setBotRunMsg(
                      data.results.length > 0
                        ? tr(`Posted: ${data.results.map((r: any) => r.bot).join(", ")}`, `포스팅 완료: ${data.results.map((r: any) => r.bot).join(", ")}`, `投稿完了: ${data.results.map((r: any) => r.bot).join(", ")}`, `Publié: ${data.results.map((r: any) => r.bot).join(", ")}`)
                        : tr("No bots found — seed bot accounts first", "봇 계정 없음 — 먼저 봇 계정을 생성하세요", "ボットなし — 先にボットを作成してください", "Aucun bot — créez d'abord les comptes")
                    );
                    const updated = await fetch("/api/admin/community-bot", { credentials: "include" }).then(r => r.json()).catch(() => null);
                    if (updated?.recentPosts) setBotPosts(updated.recentPosts);
                  } else {
                    setBotRunMsg(tr("Run failed", "실행 실패", "実行失敗", "Échec"));
                  }
                } catch {
                  setBotRunMsg(tr("Run failed", "실행 실패", "実行失敗", "Échec"));
                } finally {
                  setBotRunning(false);
                }
              }}
              style={{ padding: "10px 24px", border: "1px solid #E8E3DB", background: botRunning ? "#8A8580" : "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: botRunning ? "not-allowed" : "pointer", whiteSpace: "nowrap" }}
            >
              {botRunning
                ? tr("Running...", "실행 중...", "実行中...", "En cours...")
                : tr("Run Bot Now", "봇 지금 실행", "今すぐ実行", "Lancer le bot")}
            </button>
          </div>
          {botRunMsg && (
            <div style={{ fontFamily: F, fontSize: 12, color: "#5C7A5C", marginBottom: 14 }}>{botRunMsg}</div>
          )}

          {botPosts.length > 0 ? (
            <div style={{ border: "1px solid #E8E3DB", background: "#FFFFFF" }}>
              <div style={{ padding: "10px 16px", borderBottom: "1px solid #E8E3DB", display: "grid", gridTemplateColumns: "140px 100px 1fr 80px", gap: 12 }}>
                {["Bot", "Category", "Title", "Date"].map((h) => (
                  <span key={h} style={{ fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.12em", textTransform: "uppercase", color: "#B0AAA2" }}>{h}</span>
                ))}
              </div>
              {botPosts.map((p) => (
                <div key={p.id} style={{ padding: "10px 16px", borderBottom: "1px solid #F0EDE8", display: "grid", gridTemplateColumns: "140px 100px 1fr 80px", gap: 12, alignItems: "center" }}>
                  <span style={{ fontFamily: F, fontSize: 12, color: "#1A1A1A", fontWeight: 500 }}>{p.authorName}</span>
                  <span style={{ fontFamily: F, fontSize: 11, color: "#8A8580", background: "#F7F4F0", padding: "2px 8px", borderRadius: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.category}</span>
                  <span style={{ fontFamily: F, fontSize: 12, color: "#4A4540", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</span>
                  <span style={{ fontFamily: F, fontSize: 11, color: "#B0AAA2", whiteSpace: "nowrap" }}>
                    {new Date(p.createdAt).toLocaleDateString("ko-KR", { month: "2-digit", day: "2-digit" })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: "20px 0", fontFamily: F, fontSize: 12, color: "#B0AAA2" }}>
              {tr("No bot posts yet. Run the bot to generate posts.", "봇 포스팅 기록 없음. 봇을 실행해 글을 생성하세요.", "ボット投稿なし。ボットを実行して投稿を生成してください。", "Aucune publication bot. Lancez le bot pour générer des posts.")}
            </div>
          )}
        </div>
      </main>
    </>
  );
}

