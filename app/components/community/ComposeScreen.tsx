"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, reportMenuCopy } from "@/lib/community/copy";
import { colors, F } from "@/lib/design";
import { buttonStyle, CommunityChrome, fieldStyle } from "@/app/components/community/CommunityChrome";
import { communityBoardKey, READING_ROOM_NAME, TOPIC_ROOM_NAME } from "@/lib/community/rooms";
import PostImagePicker from "@/app/components/community/PostImagePicker";

type Board = { id: string; name: string; topicSlug: string | null; boardType: string; canWrite?: boolean };

export default function ComposeScreen({ mode, postId }: { mode: "create" | "edit"; postId?: string }) {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const params = useSearchParams();
  const boardKey = communityBoardKey(params.get("board"));
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [boardId, setBoardId] = useState("");
  const [returnBoard, setReturnBoard] = useState<"topic" | "reading" | "general">(boardKey);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [ready, setReady] = useState(mode === "create");
  const ko = lang === "ko";

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (!data.session?.userId) {
          const next = window.location.pathname + window.location.search;
          window.location.href = `/login?redirect=${encodeURIComponent(next)}`;
          return;
        }
        setSignedIn(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (mode === "edit" && postId) {
      let cancelled = false;
      Promise.all([
        fetch(`/api/community/posts/${postId}`, { credentials: "include" }).then((res) => res.json().then((data) => ({ ok: res.ok, data }))),
        fetch("/api/auth/me", { credentials: "include" }).then((res) => res.json()).catch(() => ({})),
      ])
        .then(([{ ok, data }, me]) => {
          if (cancelled) return;
          if (!ok) {
            setMessage(String(data.error || (ko ? "글을 불러오지 못했습니다." : "The post could not be loaded.")));
            setReady(true);
            return;
          }
          const userId = me?.session?.userId ?? null;
          if (!userId || userId !== data.post.authorId) {
            setMessage(ko ? "본인이 쓴 글만 수정할 수 있습니다." : "Only the author can edit this post.");
            setReturnBoard(data.topic?.room === "reading" ? "reading" : data.topic ? "topic" : "general");
            setReady(false);
            return;
          }
          setTitle(data.post.title || "");
          setContent(data.post.content || "");
          setImages(data.post.imageUrls?.length ? data.post.imageUrls : data.post.imageUrl ? [data.post.imageUrl] : []);
          setReturnBoard(data.topic?.room === "reading" ? "reading" : data.topic ? "topic" : "general");
          setReady(true);
        })
        .catch(() => {
          if (!cancelled) setMessage(ko ? "글을 불러오지 못했습니다." : "The post could not be loaded.");
        });
      return () => {
        cancelled = true;
      };
    }
    let cancelled = false;
    fetch("/api/community/boards", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const boards = Array.isArray(data.boards) ? data.boards as Board[] : [];
        const topicBoard = boards.find((board) => board.name === TOPIC_ROOM_NAME)
          ?? boards.find((board) => board.topicSlug && board.name !== READING_ROOM_NAME)
          ?? null;
        const readingBoard = boards.find((board) => board.name === READING_ROOM_NAME) ?? null;
        const generalBoard = boards.find((board) => !board.topicSlug && board.name === "자유게시판")
          ?? boards.find((board) => !board.topicSlug && board.boardType !== "ARTWORK" && board.name !== READING_ROOM_NAME)
          ?? null;
        const selected = boardKey === "general" ? generalBoard : boardKey === "reading" ? readingBoard : topicBoard;
        if (boardKey === "reading" && readingBoard && !readingBoard.topicSlug) {
          setBoardId("");
          setReturnBoard("reading");
          setMessage(ko ? "아직 열린 책이 없습니다. 책은 관리자가 정합니다." : "No book yet. An admin chooses the book.");
          return;
        }
        setBoardId(selected?.id ?? "");
        setReturnBoard(boardKey);
        if (!selected) setMessage(ko ? "게시판을 찾지 못했습니다." : "The board could not be found.");
      })
      .catch(() => {
        if (!cancelled) setMessage(ko ? "게시판을 찾지 못했습니다." : "The board could not be found.");
      });
    return () => {
      cancelled = true;
    };
  }, [mode, postId, boardKey, ko]);

  const listHref = `/community?board=${returnBoard}`;
  const boardName = returnBoard === "general" ? copy.generalBoard : returnBoard === "reading" ? copy.readingBoard : copy.topicBoard;
  const cancelHref = mode === "edit" && postId ? `/community/posts/${postId}` : listHref;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const url = mode === "edit" && postId ? `/api/community/posts/${postId}` : `/api/community/boards/${boardId}/posts`;
    const res = await fetch(url, {
      method: mode === "edit" ? "PATCH" : "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content, imageUrls: images }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 401) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }
    if (!res.ok) {
      setMessage(String(data.error || (ko ? "글을 저장하지 못했습니다." : "The post was not saved.")));
      return;
    }
    const nextId = mode === "edit" ? postId : data.post?.id;
    window.location.href = nextId && mode === "edit" ? `/community/posts/${nextId}` : listHref;
  }

  return (
    <CommunityChrome lang={lang} active={returnBoard === "general" ? "general" : returnBoard === "reading" ? "reading" : "topics"} writeHref={`/community/write?board=${returnBoard}`}>
      <form onSubmit={submit} style={{ display: "grid", gap: 12, maxWidth: 720 }}>
        <div>
          <h2 style={{ fontFamily: F, fontSize: 22, fontWeight: 500, margin: 0 }}>{mode === "edit" ? (ko ? "글 수정" : reportMenuCopy(lang).edit) : returnBoard === "reading" ? copy.writeReview : copy.write}</h2>
          <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, margin: "6px 0 0" }}>{boardName}</p>
        </div>
        {(mode === "create" || (signedIn && ready)) && (
          <>
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ko ? "제목을 입력하세요." : "Title"} style={fieldStyle} required />
            <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={returnBoard === "reading" ? (ko ? "책을 읽고 남길 글을 적어 주세요." : "Write what stayed with you.") : (ko ? "내용을 입력하세요." : "Write the post")} rows={8} style={{ ...fieldStyle, minHeight: 180 }} required />
            <PostImagePicker images={images} onChange={setImages} lang={lang} />
            <div style={{ display: "flex", gap: 8 }}>
              <Link href={cancelHref} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}`, textDecoration: "none" }}>{copy.cancelEdit}</Link>
              <button type="submit" disabled={busy || (mode === "create" && !boardId)} style={buttonStyle}>{mode === "edit" ? copy.save : copy.register}</button>
            </div>
          </>
        )}
        {message && <p style={{ fontFamily: F, color: colors.error, margin: 0 }}>{message}</p>}
      </form>
    </CommunityChrome>
  );
}
