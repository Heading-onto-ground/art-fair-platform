"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { F } from "@/lib/design";
import { useLanguage } from "@/lib/useLanguage";

type Gallery = { id: string; galleryName: string; sourceType: string; sourceId: string; contactBlocked: boolean };
type Contact = { id: string; galleryTargetId: string; channel: string; sentAt: string; result: string };
type Reply = {
  id: string;
  galleryTargetId: string;
  contactEventId: string;
  repliedAt: string;
  channel: string;
  status: string;
  summary: string;
  informationRequest: string | null;
  meetingRequest: string | null;
  declineReason: string | null;
  followUpRequest: string | null;
  followUpAt: string | null;
  evidence: string;
  provenance: string;
  recordedBy: string;
};
type NoReply = {
  id: string;
  galleryTargetId: string;
  contactEventId: string;
  checkedAt: string;
  notes: string | null;
  followUpAt: string | null;
  provenance: string;
  recordedBy: string;
  superseded: boolean;
};
type Outcome = {
  id: string;
  galleryTargetId: string;
  contactEventId: string;
  replyId: string | null;
  category: string;
  stage: string;
  title: string;
  summary: string | null;
  occurredAt: string;
  scheduledAt: string | null;
  confirmed: boolean;
  closureReason: string | null;
  followUpAt: string | null;
  evidence: string;
  provenance: string;
  recordedBy: string;
  exhibitionId: string | null;
  artEventId: string | null;
  spaceId: string | null;
};
type Interest = {
  id: string;
  galleryTargetId: string;
  replyId: string | null;
  outcomeId: string | null;
  kind: string;
  referenceId: string;
  title: string | null;
  usable: boolean;
  withdrawn: boolean;
};
type Desk = {
  enrollmentBlock: string | null;
  galleries: Gallery[];
  contacts: Contact[];
  replies: Reply[];
  noReplies: NoReply[];
  outcomes: Outcome[];
  interests: Interest[];
  timeline: Array<{ id: string; type: string; at: string; galleryTargetId: string; label: string; detail: string | null; provenance: string; recordedBy: string }>;
  followUps: Array<{ id: string; source: string; recordId: string; galleryTargetId: string; at: string; detail: string | null; blocked: string | null }>;
  galleryHistory: Array<{ galleryTargetId: string; galleryName: string; entries: Array<{ id: string; at: string; type: string; label: string; artistName: string; currentArtist: boolean }> }>;
  options: {
    artworks: Array<{ id: string; title: string }>;
    series: Array<{ id: string; title: string }>;
    exhibitions: Array<{ id: string; title: string; spaceId: string | null }>;
    artEvents: Array<{ id: string; title: string; year: number }>;
    spaces: Array<{ id: string; name: string }>;
  };
  summary: Record<string, number>;
};

type Form = Record<string, string>;

const inputStyle: CSSProperties = { width: "100%", boxSizing: "border-box", padding: 8, border: "1px solid #E8E3DB", background: "#FFFFFF", fontFamily: F, fontSize: 12 };
const buttonStyle: CSSProperties = { border: "1px solid #8B7355", background: "#FFFFFF", color: "#8B7355", padding: "6px 10px", fontFamily: F, fontSize: 11, cursor: "pointer" };
const primaryStyle: CSSProperties = { ...buttonStyle, borderColor: "#1A1A1A", background: "#1A1A1A", color: "#FDFBF7" };
const cardStyle: CSSProperties = { padding: 14, border: "1px solid #E8E3DB", background: "#FFFFFF", marginBottom: 8, fontFamily: F, fontSize: 12, lineHeight: 1.6 };
const gridStyle: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8, marginBottom: 8 };
const headingStyle: CSSProperties = { fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" };
const muted: CSSProperties = { color: "#8A8580", fontSize: 11 };

const LABELS: Record<string, [string, string]> = {
  INTERESTED: ["Interested", "관심 있음"],
  MORE_INFORMATION_REQUESTED: ["More Information Requested", "추가 자료 요청"],
  MEETING_REQUESTED: ["Meeting Requested", "미팅 요청"],
  NOT_INTERESTED: ["Not Interested", "거절"],
  NO_REPLY: ["No Reply", "미회신"],
  OTHER: ["Other", "기타"],
  artwork_inquiry: ["Artwork inquiry", "작품 문의"],
  meeting_online: ["Online meeting", "온라인 미팅"],
  meeting_offline: ["Offline meeting", "오프라인 미팅"],
  exhibition_proposed: ["Exhibition proposed", "전시 제안"],
  exhibition_negotiating: ["Exhibition negotiation", "전시 협의"],
  exhibition_confirmed: ["Exhibition confirmed", "전시 확정"],
  exhibition_completed: ["Exhibition completed", "전시 완료"],
  collaboration: ["Gallery collaboration", "갤러리 협업"],
  sales_inquiry: ["Sales inquiry", "작품 판매 문의"],
  closed: ["Discussion closed", "협의 종료"],
  contact: ["Contact", "컨택"],
  reply: ["Reply", "회신"],
  no_reply: ["No reply", "미회신"],
  outcome: ["Outcome", "성과"],
  sent: ["Sent", "발송"],
  failed: ["Failed", "실패"],
  PUBLIC: ["Public information", "공개 정보"],
  OPERATOR_RECORDED: ["Operator verified", "운영자 확인"],
  AI_INFERRED: ["AI inference", "AI 추론"],
};

const ERRORS: Record<string, [string, string]> = {
  duplicate_outcome: ["This outcome already exists. Update the existing record.", "이미 등록된 성과입니다. 기존 기록을 수정해 주세요."],
  duplicate_reply: ["This reply is already recorded.", "이미 등록된 회신입니다."],
  duplicate_no_reply: ["No reply is already recorded for this contact.", "이 컨택의 미회신이 이미 기록되어 있습니다."],
  consent_withdrawn: ["Artist consent has been withdrawn.", "작가의 동의가 철회되었습니다."],
  enrollment_ended: ["Artist enrollment has ended.", "작가 참여가 종료되었습니다."],
  enrollment_paused: ["Artist enrollment is paused.", "작가 참여가 일시 중지되었습니다."],
  gallery_contact_blocked: ["This institution is blocked or unsubscribed.", "수신 거부 또는 차단된 기관입니다."],
  artwork_not_public: ["This work is no longer public.", "공개 철회된 작품입니다."],
  artwork_not_owned: ["This work belongs to another artist.", "다른 작가의 작품입니다."],
  contact_already_replied: ["This contact already has a reply.", "이 컨택에는 이미 회신이 있습니다."],
  invalid_outcome_transition: ["This stage change is not allowed.", "변경할 수 없는 단계입니다."],
  schema_missing: ["Phase 4 database tables are missing.", "Phase 4 데이터베이스 테이블이 없습니다."],
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: "block", fontFamily: F, fontSize: 11, color: "#6F6A64", marginBottom: 4 }}>
      <span style={{ display: "block", marginBottom: 4 }}>{label}</span>
      {children}
    </label>
  );
}

function localInput(value: string | null | undefined) {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIso(value: string | undefined) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

function showDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

const emptyReply: Form = { contactEventId: "", status: "INTERESTED", channel: "", repliedAt: "", summary: "", informationRequest: "", meetingRequest: "", declineReason: "", followUpRequest: "", followUpAt: "", evidence: "", provenance: "OPERATOR_RECORDED" };
const emptyOutcome: Form = { contactEventId: "", replyId: "", stage: "exhibition_proposed", title: "", summary: "", occurredAt: "", scheduledAt: "", followUpAt: "", evidence: "", provenance: "OPERATOR_RECORDED", exhibitionId: "", artEventId: "", spaceId: "", confirmed: "", closureReason: "" };

const EXHIBITIONS = ["exhibition_proposed", "exhibition_negotiating", "exhibition_confirmed", "exhibition_completed"];

function nextStages(current: string) {
  if (current === "closed") return [current];
  if (current === "exhibition_completed") return [current];
  const index = EXHIBITIONS.indexOf(current);
  return [...(index >= 0 ? EXHIBITIONS.slice(index) : [current]), "closed"];
}

export default function RelationshipDesk({ enrollmentId, refreshKey }: { enrollmentId: string; refreshKey: string }) {
  const { lang } = useLanguage();
  const tr = (en: string, ko: string) => (lang === "ko" ? ko : en);
  const label = (value: string) => (LABELS[value] ? tr(LABELS[value][0], LABELS[value][1]) : value);

  const [desk, setDesk] = useState<Desk | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Form>(emptyReply);
  const [replyWorks, setReplyWorks] = useState<string[]>([]);
  const [replySeries, setReplySeries] = useState<string[]>([]);
  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Form>(emptyOutcome);
  const [outcomeWorks, setOutcomeWorks] = useState<string[]>([]);
  const [outcomeSeries, setOutcomeSeries] = useState<string[]>([]);
  const [editingOutcome, setEditingOutcome] = useState<string | null>(null);
  const [interestParent, setInterestParent] = useState("");
  const [interestItem, setInterestItem] = useState("");
  const [filterGallery, setFilterGallery] = useState("");

  const base = `/api/admin/promotion/enrollments/${enrollmentId}/relationships`;

  const describeError = useCallback(
    (code: string) => (ERRORS[code] ? (lang === "ko" ? ERRORS[code][1] : ERRORS[code][0]) : code),
    [lang],
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(base, { cache: "no-store", credentials: "include" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "load_failed");
      setDesk(data as Desk);
    } catch (e) {
      setMessage(describeError(e instanceof Error ? e.message : "load_failed"));
    }
  }, [base, describeError]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function mutate(method: "POST" | "PATCH", payload: Record<string, unknown>) {
    if (busy) return false;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(base, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "save_failed");
      await load();
      setMessage(tr("Saved.", "저장했습니다."));
      return true;
    } catch (e) {
      setMessage(describeError(e instanceof Error ? e.message : "save_failed"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function resetReply() {
    setReply(emptyReply);
    setReplyWorks([]);
    setReplySeries([]);
    setEditingReply(null);
  }

  function resetOutcome() {
    setOutcome(emptyOutcome);
    setOutcomeWorks([]);
    setOutcomeSeries([]);
    setEditingOutcome(null);
  }

  if (!desk) {
    return (
      <section style={{ marginTop: 28 }}>
        <h2 style={headingStyle}>{tr("Replies and outcomes", "회신 및 성과",)}</h2>
        <p style={{ fontFamily: F, ...muted }}>{message || tr("Loading...", "불러오는 중...")}</p>
      </section>
    );
  }

  const galleryName = (id: string) => desk.galleries.find((g) => g.id === id)?.galleryName || id;
  const contactLabel = (c: Contact) => `${galleryName(c.galleryTargetId)} · ${c.sentAt.slice(0, 10)} · ${c.channel}`;
  const sentContacts = desk.contacts.filter((c) => c.result === "sent");
  const setR = (key: string, value: string) => setReply((prev) => ({ ...prev, [key]: value }));
  const setO = (key: string, value: string) => setOutcome((prev) => ({ ...prev, [key]: value }));
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  async function saveReply() {
    const noReply = reply.status === "NO_REPLY";
    const payload: Record<string, unknown> = {
      status: reply.status,
      summary: reply.summary || null,
      evidence: reply.evidence,
      followUpAt: reply.status === "NOT_INTERESTED" ? null : toIso(reply.followUpAt),
      provenance: reply.provenance,
    };
    if (reply.repliedAt) payload.repliedAt = toIso(reply.repliedAt);
    if (!noReply) {
      Object.assign(payload, {
        channel: reply.channel || desk!.contacts.find((c) => c.id === reply.contactEventId)?.channel || "email",
        informationRequest: reply.informationRequest || null,
        meetingRequest: reply.meetingRequest || null,
        declineReason: reply.status === "NOT_INTERESTED" ? reply.declineReason || null : null,
        followUpRequest: reply.status === "NOT_INTERESTED" ? null : reply.followUpRequest || null,
      });
    }
    let ok = false;
    if (editingReply) {
      // Avoid changing the stored timestamp when the operator did not edit the date.
      const original = desk!.replies.find((r) => r.id === editingReply);
      if (original && reply.repliedAt === localInput(original.repliedAt)) delete payload.repliedAt;
      ok = await mutate("PATCH", { ...payload, recordType: "reply", recordId: editingReply });
    } else {
      ok = await mutate("POST", {
        ...payload,
        kind: "reply",
        contactEventId: reply.contactEventId,
        ...(noReply ? {} : { artworkIds: replyWorks, seriesIds: replySeries }),
      });
    }
    if (ok) resetReply();
  }

  function editReply(row: Reply) {
    setEditingReply(row.id);
    setReply({
      contactEventId: row.contactEventId,
      status: row.status,
      channel: row.channel,
      repliedAt: localInput(row.repliedAt),
      summary: row.summary,
      informationRequest: row.informationRequest || "",
      meetingRequest: row.meetingRequest || "",
      declineReason: row.declineReason || "",
      followUpRequest: row.followUpRequest || "",
      followUpAt: localInput(row.followUpAt),
      evidence: row.evidence,
      provenance: row.provenance,
    });
    document.getElementById("promotion-reply-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function saveOutcome() {
    const closing = outcome.stage === "closed";
    let ok = false;
    if (editingOutcome) {
      const payload: Record<string, unknown> = {
        recordType: "outcome",
        recordId: editingOutcome,
        stage: outcome.stage,
        evidence: outcome.evidence,
        provenance: outcome.provenance,
      };
      if (outcome.occurredAt) payload.occurredAt = toIso(outcome.occurredAt);
      if (closing) {
        payload.closureReason = outcome.closureReason;
      } else {
        Object.assign(payload, {
          summary: outcome.summary || null,
          scheduledAt: toIso(outcome.scheduledAt),
          followUpAt: toIso(outcome.followUpAt),
          confirmed: outcome.confirmed === "true",
          exhibitionId: outcome.exhibitionId || null,
          artEventId: outcome.artEventId || null,
          spaceId: outcome.spaceId || null,
        });
      }
      ok = await mutate("PATCH", payload);
    } else {
      ok = await mutate("POST", {
        kind: "outcome",
        contactEventId: outcome.contactEventId,
        replyId: outcome.replyId || null,
        stage: outcome.stage,
        title: outcome.title,
        summary: outcome.summary || null,
        occurredAt: toIso(outcome.occurredAt),
        scheduledAt: toIso(outcome.scheduledAt),
        followUpAt: toIso(outcome.followUpAt),
        evidence: outcome.evidence,
        provenance: outcome.provenance,
        exhibitionId: outcome.exhibitionId || null,
        artEventId: outcome.artEventId || null,
        spaceId: outcome.spaceId || null,
        confirmed: outcome.confirmed === "true",
        artworkIds: outcomeWorks,
        seriesIds: outcomeSeries,
      });
    }
    if (ok) resetOutcome();
  }

  function editOutcome(row: Outcome) {
    setEditingOutcome(row.id);
    setOutcome({
      ...emptyOutcome,
      contactEventId: row.contactEventId,
      replyId: row.replyId || "",
      stage: row.stage,
      title: row.title,
      summary: row.summary || "",
      scheduledAt: localInput(row.scheduledAt),
      followUpAt: localInput(row.followUpAt),
      evidence: "",
      provenance: row.provenance,
      exhibitionId: row.exhibitionId || "",
      artEventId: row.artEventId || "",
      spaceId: row.spaceId || "",
      confirmed: row.confirmed ? "true" : "",
    });
    document.getElementById("promotion-outcome-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function interestPicker(works: string[], series: string[], setWorks: (v: string[]) => void, setSeries: (v: string[]) => void) {
    return (
      <div style={gridStyle}>
        <fieldset style={{ border: "1px solid #E8E3DB", padding: 8, margin: 0 }}>
          <legend style={{ fontFamily: F, fontSize: 11 }}>{tr("Interested works", "관심 작품")}</legend>
          {desk!.options.artworks.map((a) => (
            <label key={a.id} style={{ display: "block", fontFamily: F, fontSize: 12 }}>
              <input type="checkbox" checked={works.includes(a.id)} onChange={() => setWorks(toggle(works, a.id))} /> {a.title}
            </label>
          ))}
          {desk!.options.artworks.length === 0 && <span style={muted}>{tr("No available works", "선택 가능한 작품 없음")}</span>}
        </fieldset>
        <fieldset style={{ border: "1px solid #E8E3DB", padding: 8, margin: 0 }}>
          <legend style={{ fontFamily: F, fontSize: 11 }}>{tr("Interested series", "관심 시리즈")}</legend>
          {desk!.options.series.map((s) => (
            <label key={s.id} style={{ display: "block", fontFamily: F, fontSize: 12 }}>
              <input type="checkbox" checked={series.includes(s.id)} onChange={() => setSeries(toggle(series, s.id))} /> {s.title}
            </label>
          ))}
          {desk!.options.series.length === 0 && <span style={muted}>{tr("No available series", "선택 가능한 시리즈 없음")}</span>}
        </fieldset>
      </div>
    );
  }

  function provenanceSelect(value: string, onChange: (v: string) => void) {
    return (
      <Field label={tr("Information source", "정보 출처")}>
        <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
          {["OPERATOR_RECORDED", "PUBLIC", "AI_INFERRED"].map((p) => <option key={p} value={p}>{label(p)}</option>)}
        </select>
      </Field>
    );
  }

  function interestText(item: Interest) {
    const kind = item.kind === "series" ? tr("Series", "시리즈") : tr("Work", "작품");
    return `${kind}: ${item.withdrawn ? tr("Withdrawn or unavailable", "공개 철회 또는 사용 불가") : item.title}${!item.usable && !item.withdrawn ? ` (${tr("Use restricted", "사용 제한")})` : ""}`;
  }

  const s = desk.summary;
  const stats: Array<[string, number]> = [
    [tr("Replies", "회신"), s.replyCount],
    [tr("Interested", "관심 있음"), s.interestedCount],
    [tr("Declined", "거절"), s.declinedCount],
    [tr("No reply", "미회신"), s.noReplyCount],
    [tr("Awaiting reply", "회신 대기 컨택"), s.awaitingReplyCount],
    [tr("Interests", "관심 작품·시리즈"), s.interestCount],
    [tr("Exhibition proposals", "전시 제안"), s.exhibitionProposedCount],
    [tr("In negotiation", "전시 협의"), s.exhibitionNegotiatingCount],
    [tr("Confirmed exhibitions", "확정·완료 전시"), s.achievedExhibitionCount],
    [tr("Meetings held", "미팅 진행"), s.meetingHeldCount],
    [tr("Confirmed collaborations", "확정 협업"), s.collaborationConfirmedCount],
  ];

  const currentOutcome = desk.outcomes.find((o) => o.id === editingOutcome);
  const outcomeStages = currentOutcome
    ? nextStages(currentOutcome.stage)
    : ["artwork_inquiry", "meeting_online", "meeting_offline", ...EXHIBITIONS, "collaboration", "sales_inquiry"];
  const selectedOutcomeContact = desk.contacts.find((c) => c.id === outcome.contactEventId);
  const outcomeGallery = desk.galleries.find((g) => g.id === selectedOutcomeContact?.galleryTargetId);

  return (
    <div data-testid="relationship-desk">
      <section style={{ marginTop: 28 }}>
        <h2 style={headingStyle}>{tr("Reply and outcome summary", "회신 및 성과 집계")}</h2>
        <div style={{ ...gridStyle, gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
          {stats.map(([name, value]) => (
            <div key={name} style={{ ...cardStyle, marginBottom: 0 }}>
              <div style={muted}>{name}</div>
              <div style={{ fontSize: 20 }}>{value ?? 0}</div>
            </div>
          ))}
        </div>
        <p style={{ fontFamily: F, ...muted }}>
          {tr(
            "Counts include operator-verified records only. Unconfirmed proposals are not counted as achieved exhibitions.",
            "집계는 운영자가 확인한 기록만 포함합니다. 확정되지 않은 제안은 전시 성사로 집계하지 않습니다.",
          )}{" "}
          {label("PUBLIC")} {s.publicRecordCount} · {label("AI_INFERRED")} {s.inferredRecordCount}
        </p>
        {desk.enrollmentBlock && (
          <p style={{ fontFamily: F, fontSize: 12, color: "#8B7355" }}>
            {describeError(desk.enrollmentBlock)} — {tr("Existing history is retained. Only declines and closures can be added.", "기존 이력은 보존되며 거절 및 협의 종료만 추가로 기록할 수 있습니다.")}
          </p>
        )}
        {message && <p role="status" style={{ fontFamily: F, fontSize: 12, color: "#8B7355" }}>{message}</p>}
      </section>

      <section style={{ marginTop: 28 }} id="promotion-reply-form">
        <h2 style={headingStyle}>{tr("Replies", "회신 관리")}</h2>
        <p style={{ fontFamily: F, ...muted }}>
          {tr("Record a short summary and a reference to the evidence. Do not paste the full email.", "운영자가 작성한 짧은 요약과 확인 근거를 기록합니다. 메일 원문 전체는 저장하지 않습니다.")}
        </p>
        <div style={gridStyle}>
          <Field label={tr("Contact", "컨택 이력")}>
            <select value={reply.contactEventId} disabled={Boolean(editingReply)} onChange={(e) => {
              const c = desk.contacts.find((item) => item.id === e.target.value);
              setReply((prev) => ({ ...prev, contactEventId: e.target.value, channel: c?.channel || "" }));
            }} style={inputStyle}>
              <option value="">{tr("Select contact", "컨택 선택")}</option>
              {sentContacts.map((c) => <option key={c.id} value={c.id}>{contactLabel(c)}</option>)}
            </select>
          </Field>
          <Field label={tr("Reply status", "회신 상태")}>
            <select value={reply.status} onChange={(e) => setR("status", e.target.value)} style={inputStyle}>
              {["INTERESTED", "MORE_INFORMATION_REQUESTED", "MEETING_REQUESTED", "NOT_INTERESTED", ...(editingReply ? [] : ["NO_REPLY"]), "OTHER"].map((v) => (
                <option key={v} value={v}>{label(v)}</option>
              ))}
            </select>
          </Field>
          <Field label={reply.status === "NO_REPLY" ? tr("Checked at", "확인 일시") : tr("Replied at", "회신 일시")}>
            <input type="datetime-local" value={reply.repliedAt} onChange={(e) => setR("repliedAt", e.target.value)} style={inputStyle} />
          </Field>
          {reply.status !== "NO_REPLY" && (
            <Field label={tr("Channel", "회신 채널")}>
              <select value={reply.channel} onChange={(e) => setR("channel", e.target.value)} style={inputStyle}>
                <option value="">{tr("Same as contact", "컨택과 동일")}</option>
                <option value="email">Email</option>
                <option value="instagram_dm">Instagram DM</option>
                <option value="other">Other</option>
              </select>
            </Field>
          )}
          {provenanceSelect(reply.provenance, (v) => setR("provenance", v))}
        </div>
        <Field label={reply.status === "NO_REPLY" ? tr("Notes", "미회신 메모") : tr("Reply summary", "회신 요약")}>
          <textarea rows={3} maxLength={1500} value={reply.summary} onChange={(e) => setR("summary", e.target.value)} style={inputStyle} />
        </Field>
        {reply.status !== "NO_REPLY" && (
          <div style={gridStyle}>
            <Field label={tr("Additional information requested", "추가 자료 요청")}>
              <textarea rows={2} maxLength={1000} value={reply.informationRequest} onChange={(e) => setR("informationRequest", e.target.value)} style={inputStyle} />
            </Field>
            <Field label={tr("Meeting request", "미팅 요청 내용")}>
              <textarea rows={2} maxLength={1000} value={reply.meetingRequest} onChange={(e) => setR("meetingRequest", e.target.value)} style={inputStyle} />
            </Field>
            {reply.status === "NOT_INTERESTED" && (
              <Field label={tr("Decline reason", "거절 사유")}>
                <textarea rows={2} maxLength={1000} value={reply.declineReason} onChange={(e) => setR("declineReason", e.target.value)} style={inputStyle} />
              </Field>
            )}
            {reply.status !== "NOT_INTERESTED" && (
              <Field label={tr("Follow-up request", "후속 연락 요청")}>
                <textarea rows={2} maxLength={1000} value={reply.followUpRequest} onChange={(e) => setR("followUpRequest", e.target.value)} style={inputStyle} />
              </Field>
            )}
          </div>
        )}
        <div style={gridStyle}>
          {reply.status !== "NOT_INTERESTED" && (
            <Field label={tr("Follow-up date", "후속 연락일")}>
              <input type="datetime-local" value={reply.followUpAt} onChange={(e) => setR("followUpAt", e.target.value)} style={inputStyle} />
            </Field>
          )}
          <Field label={tr("Evidence", "확인 근거")}>
            <input maxLength={500} value={reply.evidence} onChange={(e) => setR("evidence", e.target.value)} placeholder={tr("e.g. operator checked inbox on this date", "예: 운영자가 해당 날짜에 메일함 확인")} style={inputStyle} />
          </Field>
        </div>
        {!editingReply && reply.status !== "NO_REPLY" && interestPicker(replyWorks, replySeries, setReplyWorks, setReplySeries)}
        <div style={{ display: "flex", gap: 8, margin: "8px 0 16px" }}>
          <button disabled={busy} onClick={saveReply} style={primaryStyle}>
            {editingReply ? tr("Save reply changes", "회신 수정 저장") : reply.status === "NO_REPLY" ? tr("Record no reply", "미회신 기록") : tr("Record reply", "회신 기록")}
          </button>
          {editingReply && <button onClick={resetReply} style={buttonStyle}>{tr("Cancel", "취소")}</button>}
        </div>

        {desk.replies.map((r) => (
          <div key={r.id} style={cardStyle}>
            <div style={{ fontSize: 14 }}>{galleryName(r.galleryTargetId)} · {label(r.status)}</div>
            <div style={muted}>{showDate(r.repliedAt)} · {r.channel} · {label(r.provenance)} · {r.recordedBy}</div>
            <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{r.summary}</div>
            {r.informationRequest && <div>{tr("Information requested", "추가 자료 요청")}: {r.informationRequest}</div>}
            {r.meetingRequest && <div>{tr("Meeting request", "미팅 요청")}: {r.meetingRequest}</div>}
            {r.declineReason && <div>{tr("Decline reason", "거절 사유")}: {r.declineReason}</div>}
            {r.followUpRequest && <div>{tr("Follow-up request", "후속 연락 요청")}: {r.followUpRequest}</div>}
            <div style={muted}>{tr("Evidence", "확인 근거")}: {r.evidence}</div>
            {desk.interests.filter((i) => i.replyId === r.id).map((i) => <div key={i.id} style={muted}>{interestText(i)}</div>)}
            <button onClick={() => editReply(r)} style={{ ...buttonStyle, marginTop: 6 }}>{tr("Edit reply", "회신 수정")}</button>
          </div>
        ))}
        {desk.noReplies.length > 0 && <h3 style={{ fontFamily: F, fontSize: 12 }}>{tr("No-reply checks", "미회신 확인 기록")}</h3>}
        {desk.noReplies.map((n) => (
          <div key={n.id} style={cardStyle}>
            <div>{galleryName(n.galleryTargetId)} · {label("NO_REPLY")}{n.superseded ? ` · ${tr("Reply received later", "이후 회신 수신")}` : ""}</div>
            <div style={muted}>{showDate(n.checkedAt)} · {label(n.provenance)} · {n.recordedBy}</div>
            {n.notes && <div>{n.notes}</div>}
          </div>
        ))}
      </section>

      <section style={{ marginTop: 28 }} id="promotion-outcome-form">
        <h2 style={headingStyle}>{tr("Exhibitions and collaborations", "전시 및 협업 성과")}</h2>
        <div style={gridStyle}>
          <Field label={tr("Contact", "컨택 이력")}>
            <select disabled={Boolean(editingOutcome)} value={outcome.contactEventId} onChange={(e) => setOutcome((p) => ({ ...p, contactEventId: e.target.value, replyId: "" }))} style={inputStyle}>
              <option value="">{tr("Select contact", "컨택 선택")}</option>
              {sentContacts.map((c) => <option key={c.id} value={c.id}>{contactLabel(c)}</option>)}
            </select>
          </Field>
          <Field label={tr("Related reply", "관련 회신")}>
            <select disabled={Boolean(editingOutcome)} value={outcome.replyId} onChange={(e) => setO("replyId", e.target.value)} style={inputStyle}>
              <option value="">{tr("No linked reply", "연결된 회신 없음")}</option>
              {desk.replies.filter((r) => r.contactEventId === outcome.contactEventId).map((r) => (
                <option key={r.id} value={r.id}>{r.repliedAt.slice(0, 10)} · {label(r.status)}</option>
              ))}
            </select>
          </Field>
          <Field label={tr("Stage", "진행 단계")}>
            <select value={outcome.stage} onChange={(e) => setO("stage", e.target.value)} style={inputStyle}>
              {outcomeStages.map((v) => <option key={v} value={v}>{label(v)}</option>)}
            </select>
          </Field>
          <Field label={tr("Outcome title", "성과 제목")}>
            <input disabled={Boolean(editingOutcome)} maxLength={200} value={outcome.title} onChange={(e) => setO("title", e.target.value)} style={inputStyle} />
          </Field>
          <Field label={tr("Recorded date", "발생 일시")}>
            <input type="datetime-local" value={outcome.occurredAt} onChange={(e) => setO("occurredAt", e.target.value)} style={inputStyle} />
          </Field>
          <Field label={tr("Scheduled meeting or exhibition", "미팅·전시 예정일")}>
            <input type="datetime-local" value={outcome.scheduledAt} onChange={(e) => setO("scheduledAt", e.target.value)} style={inputStyle} />
          </Field>
          <Field label={tr("Existing exhibition", "기존 전시")}>
            <select value={outcome.exhibitionId} onChange={(e) => setO("exhibitionId", e.target.value)} style={inputStyle}>
              <option value="">{tr("None", "없음")}</option>
              {desk.options.exhibitions.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          </Field>
          <Field label={tr("Existing artist event", "기존 작가 활동")}>
            <select value={outcome.artEventId} onChange={(e) => setO("artEventId", e.target.value)} style={inputStyle}>
              <option value="">{tr("None", "없음")}</option>
              {desk.options.artEvents.map((x) => <option key={x.id} value={x.id}>{x.year} · {x.title}</option>)}
            </select>
          </Field>
          <Field label={tr("Space", "공간")}>
            <select value={outcome.spaceId} onChange={(e) => setO("spaceId", e.target.value)} style={inputStyle}>
              <option value="">{tr("None", "없음")}</option>
              {desk.options.spaces.filter((x) => {
                const gallery = desk!.galleries.find((g) => g.id === outcomeGallery?.id);
                return gallery?.sourceType !== "space" || gallery.sourceId === x.id;
              }).map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </Field>
          <Field label={tr("Follow-up date", "후속 연락일")}>
            <input type="datetime-local" value={outcome.followUpAt} onChange={(e) => setO("followUpAt", e.target.value)} style={inputStyle} />
          </Field>
          {provenanceSelect(outcome.provenance, (v) => setO("provenance", v))}
        </div>
        <Field label={tr("Outcome summary", "성과 요약")}>
          <textarea rows={2} maxLength={1500} value={outcome.summary} onChange={(e) => setO("summary", e.target.value)} style={inputStyle} />
        </Field>
        {outcome.stage === "closed" && (
          <Field label={tr("Closure reason", "협의 종료 사유")}>
            <input maxLength={1000} value={outcome.closureReason} onChange={(e) => setO("closureReason", e.target.value)} style={inputStyle} />
          </Field>
        )}
        {["collaboration", "meeting_online", "meeting_offline"].includes(outcome.stage) && (
          <label style={{ display: "block", fontFamily: F, fontSize: 12, margin: "8px 0" }}>
            <input type="checkbox" checked={outcome.confirmed === "true"} onChange={(e) => setO("confirmed", e.target.checked ? "true" : "")} />{" "}
            {outcome.stage === "collaboration" ? tr("Collaboration confirmed", "협업 확정") : tr("Meeting took place", "미팅 진행 완료")}
          </label>
        )}
        <Field label={tr("Evidence", "확인 근거")}>
          <input maxLength={500} value={outcome.evidence} onChange={(e) => setO("evidence", e.target.value)} style={inputStyle} />
        </Field>
        {!editingOutcome && interestPicker(outcomeWorks, outcomeSeries, setOutcomeWorks, setOutcomeSeries)}
        <div style={{ display: "flex", gap: 8, margin: "8px 0 16px" }}>
          <button disabled={busy} onClick={saveOutcome} style={primaryStyle}>
            {editingOutcome ? tr("Save outcome changes", "성과 수정 저장") : tr("Record outcome", "성과 기록")}
          </button>
          {editingOutcome && <button onClick={resetOutcome} style={buttonStyle}>{tr("Cancel", "취소")}</button>}
        </div>
        {desk.outcomes.map((o) => (
          <div key={o.id} style={cardStyle}>
            <div style={{ fontSize: 14 }}>{o.title} · {label(o.stage)}</div>
            <div style={muted}>
              {galleryName(o.galleryTargetId)} · {showDate(o.occurredAt)} · {label(o.provenance)} · {o.recordedBy}
              {o.confirmed ? ` · ${tr("Confirmed", "확정")}` : ""}
            </div>
            {o.summary && <div>{o.summary}</div>}
            {o.scheduledAt && <div>{tr("Scheduled", "예정")}: {showDate(o.scheduledAt)}</div>}
            {o.closureReason && <div>{tr("Closure reason", "협의 종료 사유")}: {o.closureReason}</div>}
            {o.exhibitionId && <div style={muted}>{tr("Exhibition", "전시")}: {desk.options.exhibitions.find((x) => x.id === o.exhibitionId)?.title || o.exhibitionId}</div>}
            {o.spaceId && <div style={muted}>{tr("Space", "공간")}: {desk.options.spaces.find((x) => x.id === o.spaceId)?.name || o.spaceId}</div>}
            {desk.interests.filter((i) => i.outcomeId === o.id).map((i) => <div key={i.id} style={muted}>{interestText(i)}</div>)}
            <div style={muted}>{tr("Evidence", "확인 근거")}: {o.evidence}</div>
            {o.stage !== "closed" && <button onClick={() => editOutcome(o)} style={{ ...buttonStyle, marginTop: 6 }}>{tr("Update outcome", "성과 업데이트")}</button>}
          </div>
        ))}
      </section>

      <section style={{ marginTop: 28 }}>
        <h2 style={headingStyle}>{tr("Interested works and series", "관심 작품 관리")}</h2>
        <div style={gridStyle}>
          <Field label={tr("Related record", "연결할 기록")}>
            <select value={interestParent} onChange={(e) => setInterestParent(e.target.value)} style={inputStyle}>
              <option value="">{tr("Select reply or outcome", "회신 또는 성과 선택")}</option>
              {desk.replies.map((r) => <option key={r.id} value={`reply:${r.id}`}>{label("reply")} · {galleryName(r.galleryTargetId)} · {label(r.status)} · {r.repliedAt.slice(0, 10)}</option>)}
              {desk.outcomes.filter((o) => o.stage !== "closed").map((o) => <option key={o.id} value={`outcome:${o.id}`}>{label("outcome")} · {o.title}</option>)}
            </select>
          </Field>
          <Field label={tr("Work or series", "작품 또는 시리즈")}>
            <select value={interestItem} onChange={(e) => setInterestItem(e.target.value)} style={inputStyle}>
              <option value="">{tr("Select", "선택")}</option>
              {desk.options.artworks.map((a) => <option key={`a:${a.id}`} value={`artwork:${a.id}`}>{tr("Work", "작품")} · {a.title}</option>)}
              {desk.options.series.map((x) => <option key={`s:${x.id}`} value={`series:${x.id}`}>{tr("Series", "시리즈")} · {x.title}</option>)}
            </select>
          </Field>
        </div>
        <button disabled={busy || !interestParent || !interestItem} style={{ ...primaryStyle, marginBottom: 12 }} onClick={async () => {
          const [parentType, parentId] = interestParent.split(":");
          const [itemType, ...rest] = interestItem.split(":");
          const itemId = rest.join(":");
          const ok = await mutate("POST", {
            kind: "interest_add",
            ...(parentType === "reply" ? { replyId: parentId } : { outcomeId: parentId }),
            ...(itemType === "artwork" ? { artworkIds: [itemId] } : { seriesIds: [itemId] }),
          });
          if (ok) setInterestItem("");
        }}>{tr("Add interest", "관심 항목 추가")}</button>
        {desk.interests.map((i) => (
          <div key={i.id} style={{ ...cardStyle, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <div>
              <div>{interestText(i)}</div>
              <div style={muted}>
                {galleryName(i.galleryTargetId)} · {i.replyId ? label("reply") : label("outcome")}
                {i.outcomeId ? ` · ${desk.outcomes.find((o) => o.id === i.outcomeId)?.title || ""}` : ""}
              </div>
            </div>
            <button disabled={busy} style={buttonStyle} onClick={() => mutate("POST", { kind: "interest_remove", interestId: i.id })}>{tr("Remove link", "연결 해제")}</button>
          </div>
        ))}
      </section>

      <section style={{ marginTop: 28 }}>
        <h2 style={headingStyle}>{tr("Relationship follow-ups", "관계 후속 연락 일정")}</h2>
        {desk.followUps.length === 0 && <p style={{ fontFamily: F, ...muted }}>{tr("No scheduled follow-ups", "예정된 후속 연락 없음")}</p>}
        {desk.followUps.map((f) => (
          <div key={f.id} style={cardStyle}>
            <div>{showDate(f.at)} · {galleryName(f.galleryTargetId)} · {label(f.source)}</div>
            {f.detail && <div style={muted}>{f.detail}</div>}
            {f.blocked && <div style={{ color: "#8B7355" }}>{tr("Follow-up blocked", "후속 연락 차단")}: {describeError(f.blocked)}</div>}
            {f.source !== "contact" && (
              <button disabled={busy} style={{ ...buttonStyle, marginTop: 6 }} onClick={() => mutate("PATCH", { recordType: f.source, recordId: f.recordId, action: "complete_follow_up" })}>
                {tr("Mark follow-up done", "후속 연락 완료")}
              </button>
            )}
          </div>
        ))}
      </section>

      <section style={{ marginTop: 28 }}>
        <h2 style={headingStyle}>{tr("Relationship timeline", "관계 발전 타임라인")}</h2>
        <select aria-label={tr("Filter timeline by gallery", "타임라인 갤러리 필터")} value={filterGallery} onChange={(e) => setFilterGallery(e.target.value)} style={{ ...inputStyle, maxWidth: 320, marginBottom: 8 }}>
          <option value="">{tr("All galleries", "전체 갤러리")}</option>
          {desk.galleries.map((g) => <option key={g.id} value={g.id}>{g.galleryName}</option>)}
        </select>
        {desk.timeline.filter((t) => !filterGallery || t.galleryTargetId === filterGallery).map((t) => (
          <div key={t.id} style={cardStyle}>
            <div>{galleryName(t.galleryTargetId)} · {label(t.type)} · {label(t.label)}</div>
            <div style={muted}>{showDate(t.at)} · {label(t.provenance)} · {t.recordedBy}</div>
            {t.detail && <div>{t.detail}</div>}
          </div>
        ))}
      </section>

      <section style={{ marginTop: 28 }}>
        <h2 style={headingStyle}>{tr("Gallery relationship history", "갤러리별 기존 관계 이력")}</h2>
        {desk.galleryHistory.map((g) => (
          <details key={g.galleryTargetId} style={cardStyle}>
            <summary style={{ cursor: "pointer" }}>{g.galleryName} · {g.entries.length}</summary>
            {g.entries.map((entry) => (
              <div key={entry.id} style={{ marginTop: 6 }}>
                {showDate(entry.at)} · {entry.artistName} · {label(entry.type)} · {label(entry.label)}
              </div>
            ))}
          </details>
        ))}
      </section>
    </div>
  );
}
