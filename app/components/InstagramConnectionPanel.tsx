"use client";

import { useCallback, useEffect, useState } from "react";
import { F, S } from "@/lib/design";
import { reviewInstagramConnectCopy } from "@/lib/instagram/connectCopy";
import { coverImageUrl, formatInstagramTime } from "@/lib/instagram/mapMedia";
import { splitLocalePath } from "@/lib/history/localeUrl";
import { useLanguage } from "@/lib/useLanguage";

type Exposure = {
  artistSelected: boolean;
  policyAllowsPublic: boolean;
  publicLive: boolean;
};

type MediaItem = {
  id: string;
  externalMediaId: string;
  permalink: string;
  publishedAt: string;
  caption: string | null;
  hashtags: string[];
  thumbnailUrl: string | null;
  childUrls: string[];
  mediaType: string;
  status: string;
  portfolioReference: boolean;
  exposure: Exposure;
};

type Status = {
  connected: boolean;
  available?: boolean;
  deletionHeld?: boolean;
  loginProvider?: string;
  mockMode?: boolean;
  status?: string;
  username?: string;
  lastSyncAt?: string | null;
  lastSyncError?: string | null;
  schedule?: "on" | "off";
  nextSyncAt?: string | null;
  tokenExpiresAt?: string | null;
  tokenExpired?: boolean;
  syncMode?: string;
  syncTags?: string[];
  publicationGate?: { publicFeedEnabled: boolean };
};

const inp: React.CSSProperties = {
  padding: "9px 12px",
  border: "1px solid #E8E3DB",
  background: "#FDFBF7",
  color: "#1A1A1A",
  fontFamily: F,
  fontSize: 12,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
};

export default function InstagramConnectionPanel({ banner }: { banner?: string | null }) {
  const { lang } = useLanguage();
  const ko = lang === "ko";

  const [status, setStatus] = useState<Status | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [draftTags, setDraftTags] = useState("");
  const [syncMode, setSyncMode] = useState("SELECTED_ONLY");
  const [selection, setSelection] = useState<Record<string, { publish: boolean; portfolio: boolean }>>({});
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [deletionStatusUrl, setDeletionStatusUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    const st = await fetch("/api/instagram/status", { cache: "no-store", credentials: "include" });
    if (!st.ok) return;
    const initial = (await st.clone().json()) as Status;
    if (initial.available === false) {
      setStatus(initial);
      setItems([]);
      return;
    }
    const media = await fetch("/api/instagram/media", { cache: "no-store", credentials: "include" });
    if (st.ok) {
      const s = (await st.json()) as Status;
      setStatus(s);
      setSyncMode(s.syncMode ?? "SELECTED_ONLY");
      setDraftTags((s.syncTags ?? []).join(", "));
    }
    if (media.ok) {
      const m = (await media.json()) as { items: MediaItem[] };
      setItems(m.items ?? []);
      const next: Record<string, { publish: boolean; portfolio: boolean }> = {};
      for (const it of m.items ?? []) {
        next[it.externalMediaId] = {
          publish: it.status === "PUBLISHED",
          portfolio: it.portfolioReference,
        };
      }
      setSelection(next);
    }
  }, []);

  useEffect(() => {
    void load().catch(() => setErr("Could not load Instagram connection."));
  }, [load, banner]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("instagram");
    if (!result) return;
    const reason = params.get("reason") || params.get("sync_error");
    if (result === "connected" && !reason) {
      setNotice(ko ? "Instagram 계정이 연결되었습니다." : "Instagram account connected.");
    } else if (result === "connected") {
      setNotice(
        ko
          ? `Instagram 계정은 연결되었지만 게시물을 가져오지 못했습니다. ${errorCopy(reason, true)}`
          : `Instagram is connected, but posts could not be imported. ${errorCopy(reason, false)}`,
      );
    } else if (result === "error") {
      setNotice(errorCopy(reason, ko));
    }
  }, [ko]);

  const connect = () => {
    const { locale } = splitLocalePath(window.location.pathname);
    const current = locale ?? (lang === "fr" ? "en" : lang);
    const q = current ? `?locale=${encodeURIComponent(current)}` : "";
    window.location.href = `/api/instagram/connect${q}`;
  };

  const deleteData = async () => {
    const confirmed = window.confirm(
      ko
        ? "ROB에 저장된 Instagram 연결 정보와 게시물을 삭제할까요? ROB 계정은 유지됩니다. 삭제 후 같은 Instagram 계정을 다시 연결하려면 운영자에게 문의해야 합니다."
        : "Delete the Instagram connection and posts stored by ROB? Your ROB account will remain. To reconnect the same Instagram account after deletion, contact ROB support.",
    );
    if (!confirmed) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/instagram/delete-data", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE_INSTAGRAM_DATA" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data.error ?? "deletion_failed"));
      setItems([]);
      setSelection({});
      await load();
      setDeletionStatusUrl(typeof data.url === "string" ? data.url : null);
      setNotice(
        data.ok
          ? ko ? "Instagram 데이터를 삭제했습니다." : "Instagram data deleted."
          : ko ? "삭제 요청을 접수했습니다. 아직 완료되지 않았습니다." : "Deletion request received. It is not complete yet.",
      );
    } catch {
      setErr(ko ? "Instagram 데이터 삭제에 실패했습니다." : "Could not delete Instagram data.");
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/instagram/disconnect", { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error("disconnect_failed");
      setItems([]);
      await load();
    } catch {
      setErr(ko ? "연결 해제에 실패했습니다." : "Disconnect failed.");
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    setBusy(true);
    setErr(null);
    try {
      const tags = draftTags
        .split(/[,\s#]+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const res = await fetch("/api/instagram/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          syncMode,
          syncTags: tags,
          ...(syncMode !== status?.syncMode
            ? { autoSyncSince: syncMode === "ALL_NEW" || syncMode === "AUTO_PUBLIC" ? new Date().toISOString() : null }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data.error ?? "sync_failed"));
      await load();
    } catch (e) {
      const code = e instanceof Error ? e.message : null;
      await load().catch(() => undefined);
      setErr(errorCopy(code, ko));
    } finally {
      setBusy(false);
    }
  };

  const saveSelection = async () => {
    setBusy(true);
    setErr(null);
    try {
      const selections = Object.entries(selection).map(([externalMediaId, v]) => ({
        externalMediaId,
        publish: v.publish,
        portfolioReference: v.portfolio,
      }));
      const res = await fetch("/api/instagram/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selections }),
      });
      if (!res.ok) throw new Error("selection_failed");
      await load();
      setNotice(ko ? "선택을 저장했습니다." : "Selection saved.");
    } catch {
      setErr(ko ? "선택 저장에 실패했습니다." : "Could not save selection.");
    } finally {
      setBusy(false);
    }
  };

  const reviewHost = process.env.NEXT_PUBLIC_REVIEW_HOST === "1";
  const t = {
    title: ko ? "Instagram 연동" : "Instagram connection",
    sub: ko
      ? status?.publicationGate?.publicFeedEnabled
        ? "가져온 게시물은 공개를 선택하기 전까지 비공개입니다. 공개와 선택한 작품을 모두 켠 게시물만 Selected Works에 나타납니다. 공개를 끄면 검색에서도 빠집니다."
        : "연결·미리보기·선택까지만 진행됩니다. Meta 공개 피드 허가 전에는 선택한 Instagram 작품도 공개 페이지에 나타나지 않습니다."
      : status?.publicationGate?.publicFeedEnabled
        ? "Imported posts stay private until you publish them. Selected Works includes a post only when Publish and Include in Selected Works are both on. Turning publish off removes it from search."
        : "Connect, preview and select posts. Until Meta approves the public feed, selected Instagram posts stay off the public page.",
    connect:
      reviewInstagramConnectCopy(reviewHost || status?.loginProvider === "unified_login", false, ko)?.label ??
      (ko ? "Instagram 연결" : "Connect Instagram"),
    reconnect: reviewInstagramConnectCopy(reviewHost || status?.loginProvider === "unified_login", true, ko),
    disconnect: ko ? "연결 해제" : "Disconnect",
    sync: ko ? "지금 동기화" : "Sync now",
    save: ko ? "선택 저장" : "Save selection",
    lastSync: ko ? "마지막 동기화" : "Last sync",
    nextSync: ko ? "다음 동기화" : "Next sync",
    scheduleOff: ko ? "정기 동기화 꺼짐" : "Scheduled sync off",
    token: ko ? "토큰 만료" : "Token expires",
    mode: ko ? "동기화 방식" : "Sync mode",
    tags: ko ? "해시태그 (TAGGED 모드)" : "Hashtags (TAGGED mode)",
    preview: ko ? "게시물 미리보기" : "Post preview",
    publish: ko ? "공개 선택" : "Publish",
    portfolio: ko ? "선택한 작품에 포함" : "Include in Selected Works",
    policy: ko ? "공개 피드: 정책 게이트로 차단됨" : "Public feed: blocked by policy gate",
    mock: ko ? "Mock OAuth (개발)" : "Mock OAuth (dev)",
  };

  if (status?.available === false) return null;

  return (
    <div id="instagram-connection" style={{ border: "1px solid #E8E3DB", background: "#FFFFFF", padding: 16 }}>
      <h3 style={{ fontFamily: S, fontSize: 22, fontWeight: 300, margin: "0 0 6px" }}>{t.title}</h3>
      <p style={{ fontFamily: F, fontSize: 12, color: "#6A6660", margin: "0 0 14px", lineHeight: 1.55 }}>{t.sub}</p>
      {reviewHost && (
        <p style={{ fontFamily: F, fontSize: 12, color: "#6A6660", margin: "0 0 14px", lineHeight: 1.55 }}>
          {ko
            ? "미승인 테스트 환경입니다. rob-roleofbridge.com 공개 서비스가 아니며, 미리보기 비밀번호를 가진 사람만 들어올 수 있습니다."
            : "Unapproved test environment. This is not the public service at rob-roleofbridge.com. Only people with the preview password can enter."}
        </p>
      )}

      {banner && (
        <p style={{ fontFamily: F, fontSize: 11, color: "#8B7355", margin: "0 0 12px" }} role="status">
          {banner}
        </p>
      )}
      {notice && (
        <p style={{ fontFamily: F, fontSize: 12, color: "#6A6660", margin: "0 0 12px" }} role="status">
          {notice}{" "}
          {deletionStatusUrl && (
            <a href={deletionStatusUrl}>{ko ? "삭제 상태 확인" : "View deletion status"}</a>
          )}
        </p>
      )}
      {err && (
        <p style={{ fontFamily: F, fontSize: 11, color: "#B00020", margin: "0 0 12px" }} role="alert">
          {err}
        </p>
      )}

      {status?.mockMode && (
        <p style={{ fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: "#8A8580", margin: "0 0 10px" }}>
          {t.mock}
        </p>
      )}

      {status && !status.connected && (status.status === "TOKEN_EXPIRED" || status.tokenExpired) && (
        <p role="status" style={{ fontFamily: F, fontSize: 12, color: "#B00020", margin: "0 0 12px" }}>
          {ko
            ? "Instagram 인증이 만료되었습니다. 다시 연결해 주세요."
            : "Your Instagram authorization has expired. Reconnect your account."}
        </p>
      )}

      {status && !status.connected && status.status && status.status !== "DISCONNECTED" && !status.deletionHeld && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <button type="button" disabled={busy} onClick={disconnect} style={btn(busy, false, true)}>
            {t.disconnect}
          </button>
        </div>
      )}

      {status && !status.connected ? (
        <button
          type="button"
          disabled={busy || !!status.deletionHeld}
          onClick={connect}
          style={{
            padding: "10px 16px",
            border: "none",
            background: "#1A1A1A",
            color: "#FDFBF7",
            fontFamily: F,
            fontSize: 12,
            letterSpacing: "0.02em",
            cursor: busy ? "wait" : "pointer",
          }}
        >
          {t.connect}
        </button>
      ) : status?.connected ? (
        <>
          <div style={{ display: "grid", gap: 6, marginBottom: 12, fontFamily: F, fontSize: 12, color: "#1A1A1A" }}>
            <div>@{status.username}</div>
            {reviewHost && <div>{ko ? "연결됨" : "Connected"}</div>}
            {status.lastSyncAt && (
              <div style={{ color: "#6A6660" }}>
                {t.lastSync}: {formatInstagramTime(status.lastSyncAt, ko ? "ko-KR" : "en-US")}
              </div>
            )}
            {status.schedule === "on" && status.nextSyncAt ? (
              <div style={{ color: "#6A6660" }}>
                {t.nextSync}: {formatInstagramTime(status.nextSyncAt, ko ? "ko-KR" : "en-US")}
              </div>
            ) : (
              <div style={{ color: "#6A6660" }}>{t.scheduleOff}</div>
            )}
            {status.tokenExpiresAt && (
              <div style={{ color: status.tokenExpired ? "#B00020" : "#6A6660" }}>
                {t.token}: {formatInstagramTime(status.tokenExpiresAt, ko ? "ko-KR" : "en-US")}
                {status.tokenExpired ? (ko ? " (만료)" : " (expired)") : ""}
              </div>
            )}
            {status.publicationGate && !status.publicationGate.publicFeedEnabled && (
              <div style={{ color: "#8B7355", fontSize: 11 }}>{t.policy}</div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
            <label style={{ fontFamily: F, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {t.mode}
              <select value={syncMode} onChange={(e) => setSyncMode(e.target.value)} style={{ ...inp, marginTop: 4 }}>
                <option value="PRIVATE">PRIVATE</option>
                <option value="SELECTED_ONLY">SELECTED_ONLY</option>
                <option value="TAGGED">TAGGED</option>
                <option value="AUTO_PUBLIC">AUTO_PUBLIC</option>
                <option value="ALL_NEW">ALL_NEW</option>
              </select>
            </label>
            <label style={{ fontFamily: F, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {t.tags}
              <input value={draftTags} onChange={(e) => setDraftTags(e.target.value)} placeholder="#drawing" style={{ ...inp, marginTop: 4 }} />
            </label>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
            <button type="button" disabled={busy} onClick={syncNow} style={btn(busy)}>
              {t.sync}
            </button>
            <button type="button" disabled={busy} onClick={saveSelection} style={btn(busy, true)}>
              {t.save}
            </button>
            <button type="button" disabled={busy} onClick={disconnect} style={btn(busy, false, true)}>
              {t.disconnect}
            </button>
            {t.reconnect && (
              <button
                type="button"
                disabled={busy}
                onClick={connect}
                style={{ ...btn(busy, true), textTransform: "none", letterSpacing: "0.02em", fontSize: 12 }}
              >
                {t.reconnect.label}
              </button>
            )}
          </div>
          {t.reconnect?.hint && (
            <p style={{ fontFamily: F, fontSize: 12, color: "#6A6660", margin: "-8px 0 16px", lineHeight: 1.55 }}>
              {t.reconnect.hint}
            </p>
          )}

          <h4 style={{ fontFamily: F, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", margin: "0 0 10px" }}>{t.preview}</h4>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
              gap: 10,
            }}
          >
            {items.map((it) => {
              const sel = selection[it.externalMediaId] ?? { publish: false, portfolio: false };
              const thumb = brokenCovers[it.id] ? null : coverImageUrl(it.thumbnailUrl, it.childUrls);
              const originalLabel = ko ? "Instagram에서 보기" : "View on Instagram";
              return (
                <article key={it.id} style={{ border: "1px solid #E8E3DB", padding: 8, background: "#FAF8F4" }}>
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt=""
                      style={{ width: "100%", aspectRatio: "1", objectFit: "cover", background: "#E8E3DB" }}
                      onError={() => setBrokenCovers((prev) => ({ ...prev, [it.id]: true }))}
                    />
                  ) : (
                    <a
                      href={it.permalink}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        aspectRatio: "1",
                        background: "#E8E3DB",
                        fontFamily: F,
                        fontSize: 11,
                        color: "#1A1A1A",
                        textAlign: "center",
                        padding: 8,
                      }}
                    >
                      {originalLabel}
                    </a>
                  )}
                  <p style={{ fontFamily: F, fontSize: 10, color: "#6A6660", margin: "6px 0" }}>
                    {formatInstagramTime(it.publishedAt, ko ? "ko-KR" : "en-US")}
                  </p>
                  <p style={{ fontFamily: F, fontSize: 10, margin: "0 0 6px", lineHeight: 1.4, maxHeight: 48, overflow: "hidden" }}>
                    {it.caption ?? (ko ? "(캡션 없음)" : "(No caption)")}
                  </p>
                  <a href={it.permalink} target="_blank" rel="noreferrer" style={{ fontFamily: F, fontSize: 9, color: "#8B7355" }}>
                    Instagram
                  </a>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 8, fontFamily: F, fontSize: 10 }}>
                    <input
                      type="checkbox"
                      checked={sel.publish}
                      onChange={(e) =>
                        setSelection((prev) => ({
                          ...prev,
                          [it.externalMediaId]: {
                            ...sel,
                            publish: e.target.checked,
                            portfolio: e.target.checked ? sel.portfolio : false,
                          },
                        }))
                      }
                    />
                    {t.publish}
                  </label>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4, fontFamily: F, fontSize: 10 }}>
                    <input
                      type="checkbox"
                      checked={sel.portfolio}
                      onChange={(e) =>
                        setSelection((prev) => ({
                          ...prev,
                          [it.externalMediaId]: {
                            publish: e.target.checked ? true : sel.publish,
                            portfolio: e.target.checked,
                          },
                        }))
                      }
                    />
                    {t.portfolio}
                  </label>
                  {it.exposure.artistSelected && !it.exposure.publicLive && (
                    <p style={{ fontFamily: F, fontSize: 9, color: "#8B7355", margin: "6px 0 0" }}>
                      {ko ? "선택됨 · 공개 차단" : "Selected · not public"}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      ) : null}
      {status?.status && !status.deletionHeld && (
        <div style={{ marginTop: 16, borderTop: "1px solid #E8E3DB", paddingTop: 12 }}>
          <button type="button" disabled={busy} onClick={deleteData} style={btn(busy, false, true)}>
            {ko ? "Instagram 데이터 삭제" : "Delete Instagram data"}
          </button>
        </div>
      )}
    </div>
  );
}

function errorCopy(code: string | null | undefined, ko: boolean): string {
  switch (code) {
    case "api_budget":
    case "api_budget_exceeded":
    case "rate_limited":
      return ko ? "Instagram API 호출 한도에 도달했습니다. 나중에 다시 시도해 주세요." : "Instagram API limit reached. Please try again later.";
    case "daily_cap_unset":
      return ko ? "Instagram 동기화가 아직 설정되지 않았습니다." : "Instagram sync is not configured yet.";
    case "sync_in_progress":
      return ko ? "이미 동기화가 진행 중입니다. 잠시 후 다시 시도해 주세요." : "A sync is already in progress. Please try again shortly.";
    case "token_expired":
    case "token_invalid":
    case "token_missing":
      return ko ? "Instagram 인증이 만료되었습니다. 다시 연결해 주세요." : "Your Instagram authorization has expired. Reconnect your account.";
    case "instagram_account_mismatch":
      return ko ? "다른 Instagram 계정을 연결하려면 먼저 현재 계정의 연결을 해제해 주세요." : "Disconnect the current Instagram account before connecting a different one.";
    case "instagram_account_already_connected":
      return ko ? "이 Instagram 계정은 다른 ROB 작가에게 연결되어 있습니다." : "This Instagram account is already connected to another ROB artist.";
    case "deletion_hold":
      return ko ? "삭제된 Instagram 데이터입니다. 다시 연결하려면 운영자에게 문의해 주세요." : "This Instagram data was deleted. Contact ROB support to reconnect.";
    case "access_denied":
    case "authorization_denied":
      return ko ? "Instagram 권한 승인이 취소되었습니다." : "Instagram authorization was cancelled.";
    case "invalid_state":
      return ko ? "연결 요청이 만료되었거나 유효하지 않습니다. 다시 연결해 주세요." : "The connection request expired or is invalid. Please connect again.";
    default:
      return ko ? "Instagram 요청에 실패했습니다. 다시 시도해 주세요." : "Instagram request failed. Please try again.";
  }
}

function btn(busy: boolean, primary?: boolean, ghost?: boolean): React.CSSProperties {
  return {
    padding: "8px 12px",
    border: ghost ? "1px solid #E8E3DB" : "none",
    background: ghost ? "transparent" : primary ? "#1A1A1A" : "#8B7355",
    color: ghost ? "#6A6660" : "#FDFBF7",
    fontFamily: F,
    fontSize: 10,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    cursor: busy ? "wait" : "pointer",
  };
}