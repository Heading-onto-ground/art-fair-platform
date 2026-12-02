"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";

type Topic = {
  id: string;
  slug: string;
  title: string;
  description: string;
  question: string;
  status: string;
  visibility: string;
  startsAt: string;
  discussionEndsAt: string | null;
  submissionOpensAt: string | null;
  submissionDeadline: string | null;
  participationNote: string | null;
  allowedMedia: string | null;
  activeArtists: number;
  submittingArtists: number;
  submissionCount: number;
};

type Report = {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  detail: string | null;
  status: string;
  createdAt: string;
};

type Metrics = Record<string, number | null>;

const STATUSES = ["DRAFT", "OPEN", "DISCUSSION", "CREATION", "SUBMISSION", "ARCHIVED"];
const VISIBILITIES = ["ARTISTS", "MEMBERS", "PUBLIC"];

const empty = {
  title: "",
  slug: "",
  description: "",
  question: "",
  status: "DRAFT",
  visibility: "ARTISTS",
  startsAt: "",
  discussionEndsAt: "",
  submissionOpensAt: "",
  submissionDeadline: "",
  participationNote: "",
  allowedMedia: "",
};

function localInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function AdminCommunityTopicsPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [announceSlug, setAnnounceSlug] = useState("");
  const [announceTitle, setAnnounceTitle] = useState("");
  const [announceBody, setAnnounceBody] = useState("");

  async function load() {
    const [topicRes, reportRes, metricRes] = await Promise.all([
      fetch("/api/admin/community/topics", { credentials: "include" }),
      fetch("/api/admin/community/reports", { credentials: "include" }),
      fetch("/api/admin/community/metrics", { credentials: "include" }),
    ]);
    if (topicRes.status === 401) {
      router.replace("/admin/login");
      return;
    }
    const topicData = await topicRes.json();
    const reportData = await reportRes.json();
    const metricData = await metricRes.json();
    setTopics(topicData.topics || []);
    setReports(reportData.reports || []);
    setMetrics(metricData.metrics || null);
  }

  useEffect(() => {
    fetch("/api/admin/me", { credentials: "include", cache: "no-store" })
      .then((res) => {
        if (!res.ok) router.replace("/admin/login");
        else {
          setReady(true);
          load().catch(() => setMessage("load failed"));
        }
      })
      .catch(() => router.replace("/admin/login"));
  }, [router]);

  function setField(key: keyof typeof empty, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const payload = {
      ...form,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : "",
      discussionEndsAt: form.discussionEndsAt ? new Date(form.discussionEndsAt).toISOString() : "",
      submissionOpensAt: form.submissionOpensAt ? new Date(form.submissionOpensAt).toISOString() : "",
      submissionDeadline: form.submissionDeadline ? new Date(form.submissionDeadline).toISOString() : "",
    };
    const res = await fetch(editingId ? `/api/admin/community/topics/${editingId}` : "/api/admin/community/topics", {
      method: editingId ? "PATCH" : "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? "saved" : data.error || "save failed");
    if (res.ok) {
      setForm(empty);
      setEditingId(null);
      await load();
    }
  }

  function edit(topic: Topic) {
    setEditingId(topic.id);
    setAnnounceSlug(topic.slug);
    setForm({
      title: topic.title,
      slug: topic.slug,
      description: topic.description,
      question: topic.question,
      status: topic.status,
      visibility: topic.visibility,
      startsAt: localInput(topic.startsAt),
      discussionEndsAt: localInput(topic.discussionEndsAt),
      submissionOpensAt: localInput(topic.submissionOpensAt),
      submissionDeadline: localInput(topic.submissionDeadline),
      participationNote: topic.participationNote || "",
      allowedMedia: topic.allowedMedia || "",
    });
  }

  async function announce(event: React.FormEvent) {
    event.preventDefault();
    const res = await fetch(`/api/community/topics/${announceSlug}/posts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: announceTitle, content: announceBody, kind: "ANNOUNCEMENT", pinned: true }),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? "announcement saved" : data.error || "announcement failed");
  }

  async function review(id: string, status: string) {
    await fetch("/api/admin/community/reports", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await load();
  }

  async function remind() {
    const res = await fetch("/api/admin/community/reminders", { method: "POST", credentials: "include" });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? `reminders ${data.created ?? 0}` : data.error || "reminder failed");
  }

  if (!ready) return null;

  return (
    <>
      <AdminTopBar />
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "32px 16px 80px" }}>
        <p style={{ fontFamily: F, fontSize: 13 }}><Link href="/admin/community/boards">게시판 관리</Link></p>
        <h1 style={{ fontFamily: S, fontSize: 40, fontWeight: 400 }}>주제 관리</h1>
        <p style={{ fontFamily: F, fontSize: 14, color: "#4A4A4A" }}>
          주제는 관리자가 만듭니다. 작가 참여 신청은 없습니다. 새 주제의 기본 상태는 초안이며, 예시 주제를 자동으로 공개하지 않습니다.
        </p>
        <form onSubmit={save} style={{ display: "grid", gap: 10, marginTop: 20 }}>
          <input value={form.title} onChange={(event) => setField("title", event.target.value)} placeholder="제목" required style={inputStyle} />
          <input value={form.slug} onChange={(event) => setField("slug", event.target.value)} placeholder="slug" style={inputStyle} />
          <textarea value={form.description} onChange={(event) => setField("description", event.target.value)} placeholder="설명" required style={{ ...inputStyle, minHeight: 90 }} />
          <textarea value={form.question} onChange={(event) => setField("question", event.target.value)} placeholder="핵심 질문" required style={{ ...inputStyle, minHeight: 70 }} />
          <label style={labelStyle}>시작<input type="datetime-local" value={form.startsAt} onChange={(event) => setField("startsAt", event.target.value)} required style={inputStyle} /></label>
          <label style={labelStyle}>토론 종료<input type="datetime-local" value={form.discussionEndsAt} onChange={(event) => setField("discussionEndsAt", event.target.value)} style={inputStyle} /></label>
          <label style={labelStyle}>제출 시작<input type="datetime-local" value={form.submissionOpensAt} onChange={(event) => setField("submissionOpensAt", event.target.value)} style={inputStyle} /></label>
          <label style={labelStyle}>제출 마감<input type="datetime-local" value={form.submissionDeadline} onChange={(event) => setField("submissionDeadline", event.target.value)} style={inputStyle} /></label>
          <input value={form.allowedMedia} onChange={(event) => setField("allowedMedia", event.target.value)} placeholder="허용 매체" style={inputStyle} />
          <textarea value={form.participationNote} onChange={(event) => setField("participationNote", event.target.value)} placeholder="안내 문장. 신청 버튼이 아닙니다." style={{ ...inputStyle, minHeight: 70 }} />
          <select value={form.visibility} onChange={(event) => setField("visibility", event.target.value)} style={inputStyle} aria-label="공개 범위">
            {VISIBILITIES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select value={form.status} onChange={(event) => setField("status", event.target.value)} style={inputStyle} aria-label="상태">
            {STATUSES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <button type="submit" style={buttonStyle}>{editingId ? "주제 수정" : "주제 만들기"}</button>
        </form>

        <section style={{ marginTop: 28, display: "grid", gap: 10 }}>
          {topics.map((topic) => (
            <button key={topic.id} type="button" onClick={() => edit(topic)} style={{ textAlign: "left", border: "1px solid #E8E3DB", background: "#fff", padding: 12, cursor: "pointer" }}>
              <strong style={{ fontFamily: S, fontSize: 22, fontWeight: 400 }}>{topic.title}</strong>
              <div style={{ fontFamily: F, fontSize: 12 }}>{topic.status} · {topic.visibility} · 활동 {topic.activeArtists} · 제출 {topic.submissionCount}</div>
            </button>
          ))}
        </section>

        <form onSubmit={announce} style={{ display: "grid", gap: 10, marginTop: 28 }}>
          <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>공지 고정</h2>
          <input value={announceSlug} onChange={(event) => setAnnounceSlug(event.target.value)} placeholder="topic slug" required style={inputStyle} />
          <input value={announceTitle} onChange={(event) => setAnnounceTitle(event.target.value)} placeholder="공지 제목" required style={inputStyle} />
          <textarea value={announceBody} onChange={(event) => setAnnounceBody(event.target.value)} placeholder="공지 내용" required style={{ ...inputStyle, minHeight: 80 }} />
          <button type="submit" style={buttonStyle}>공지 고정</button>
        </form>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>파일럿 지표</h2>
          <button type="button" onClick={remind} style={buttonStyle}>마감 알림 보내기</button>
          {metrics && (
            <ul style={{ fontFamily: F, fontSize: 14, lineHeight: 1.7 }}>
              {Object.entries(metrics).map(([key, value]) => <li key={key}>{key}: {value == null ? "—" : String(value)}</li>)}
            </ul>
          )}
        </section>

        <section style={{ marginTop: 12 }}>
          <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>신고</h2>
          {reports.map((report) => (
            <div key={report.id} style={{ borderTop: "1px solid #E8E3DB", padding: "10px 0", fontFamily: F, fontSize: 13 }}>
              <div>{report.status} · {report.targetType} · {report.reason}</div>
              <div>{report.detail}</div>
              <button type="button" onClick={() => review(report.id, "ACTIONED")} style={smallButton}>숨김</button>
              <button type="button" onClick={() => review(report.id, "DISMISSED")} style={smallButton}>기각</button>
            </div>
          ))}
        </section>
        {message && <p style={{ fontFamily: F }}>{message}</p>}
      </main>
    </>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid #E8E3DB",
  padding: "12px 14px",
  fontFamily: F,
  fontSize: 14,
};

const labelStyle: React.CSSProperties = { display: "grid", gap: 4, fontFamily: F, fontSize: 12 };
const buttonStyle: React.CSSProperties = { minHeight: 44, padding: "0 16px", background: "#1A1A1A", color: "#FDFBF7", border: "none", fontFamily: F, cursor: "pointer" };
const smallButton: React.CSSProperties = { ...buttonStyle, minHeight: 36, marginRight: 8, marginTop: 6 };
