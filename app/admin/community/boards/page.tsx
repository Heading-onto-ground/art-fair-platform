"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";

type Board = {
  id: string;
  parentId: string | null;
  name: string;
  description: string;
  boardType: string;
  visibility: string;
  writePolicy: string;
  status: string;
};

const empty = {
  name: "",
  description: "",
  parentId: "",
  boardType: "DISCUSSION",
  visibility: "PUBLIC",
  writePolicy: "ARTISTS",
};

export default function AdminBoardsPage() {
  const router = useRouter();
  const [boards, setBoards] = useState<Board[]>([]);
  const [form, setForm] = useState(empty);
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/admin/community/boards", { credentials: "include" });
    if (res.status === 401) {
      router.replace("/admin/login?next=/admin/community/boards");
      return;
    }
    const data = await res.json();
    setBoards(Array.isArray(data.boards) ? data.boards : []);
  }

  useEffect(() => {
    fetch("/api/admin/community/boards", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/admin/login?next=/admin/community/boards");
          return;
        }
        const data = await res.json();
        setBoards(Array.isArray(data.boards) ? data.boards : []);
      })
      .catch(() => setMessage("불러오지 못했습니다."));
  }, [router]);

  const groups = boards.filter((board) => board.boardType === "GROUP");
  const parentName = groups.find((board) => board.id === form.parentId)?.name;

  async function createBoard(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const res = await fetch("/api/admin/community/boards", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, parentId: form.parentId || null }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(String(data.error || "만들지 못했습니다."));
      return;
    }
    setForm(empty);
    await load();
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setMessage("");
    const res = await fetch(`/api/admin/community/boards/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(String(data.error || "바꾸지 못했습니다."));
    await load();
  }

  async function remove(id: string) {
    setMessage("");
    const res = await fetch(`/api/admin/community/boards/${id}`, { method: "DELETE", credentials: "include" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(data.error === "board is not empty" ? "글이나 하위 게시판이 있으면 숨기거나 아카이브하세요." : String(data.error || "지우지 못했습니다."));
    await load();
  }

  return (
    <div style={{ minHeight: "100vh", background: "#F7F4EE", color: "#1A1A1A" }}>
      <AdminTopBar />
      <main style={{ maxWidth: 980, margin: "0 auto", padding: "28px 16px 80px" }}>
        <p style={{ fontFamily: F, fontSize: 13 }}><Link href="/admin/community/topics">주제 관리</Link></p>
        <h1 style={{ fontFamily: S, fontSize: 40, fontWeight: 400 }}>게시판</h1>
        <form onSubmit={createBoard} style={{ display: "grid", gap: 10, maxWidth: 520, marginTop: 12 }}>
          <label style={label}>게시판 이름<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} style={input} /></label>
          <label style={label}>설명<input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} style={input} /></label>
          <label style={label}>상위 메뉴
            <select value={form.parentId} onChange={(event) => setForm({ ...form, parentId: event.target.value })} style={input}>
              <option value="">최상위 메뉴</option>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>
          <label style={label}>게시판 유형
            <select value={form.boardType} onChange={(event) => setForm({ ...form, boardType: event.target.value, writePolicy: event.target.value === "ANNOUNCEMENT" ? "ADMIN" : form.writePolicy })} style={input}>
              <option value="GROUP">그룹 메뉴</option>
              <option value="DISCUSSION">일반 게시판</option>
              <option value="ARTWORK">작품 게시판</option>
              <option value="ANNOUNCEMENT">공지 게시판</option>
            </select>
          </label>
          <label style={label}>공개 범위
            <select value={form.visibility} onChange={(event) => setForm({ ...form, visibility: event.target.value })} style={input}>
              <option value="PUBLIC">전체 공개</option>
              <option value="ARTISTS">로그인한 작가만</option>
              <option value="ADMIN">관리자만</option>
            </select>
          </label>
          <label style={label}>글쓰기 권한
            <select value={form.writePolicy} onChange={(event) => setForm({ ...form, writePolicy: event.target.value })} style={input} disabled={form.boardType === "ANNOUNCEMENT" || form.boardType === "GROUP"}>
              <option value="ARTISTS">작가</option>
              <option value="ADMIN">관리자만</option>
            </select>
          </label>
          <p style={{ fontFamily: F, fontSize: 13, color: "#6A6660" }}>
            생성될 메뉴 미리보기: {parentName ? `${parentName} / ` : ""}{form.name || "새 게시판"}
          </p>
          <button type="submit" style={button}>게시판 추가</button>
        </form>
        {message && <p style={{ fontFamily: F, color: "#8B4A4A" }}>{message}</p>}
        <ul style={{ listStyle: "none", padding: 0, marginTop: 28 }}>
          {boards.map((board) => (
            <li key={board.id} style={{ borderTop: "1px solid #E8E3DB", padding: "12px 0", display: "grid", gap: 8 }}>
              <div style={{ fontFamily: F, fontSize: 14 }}>
                {board.name} · {board.boardType} · {board.visibility} · {board.status}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" style={small} onClick={() => patch(board.id, { direction: "up" })}>위로</button>
                <button type="button" style={small} onClick={() => patch(board.id, { direction: "down" })}>아래로</button>
                <button type="button" style={small} onClick={() => patch(board.id, { status: board.status === "HIDDEN" ? "ACTIVE" : "HIDDEN" })}>{board.status === "HIDDEN" ? "다시 공개" : "숨기기"}</button>
                <button type="button" style={small} onClick={() => patch(board.id, { status: board.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED" })}>{board.status === "ARCHIVED" ? "아카이브 해제" : "아카이브"}</button>
                <button type="button" style={small} onClick={() => {
                  const name = window.prompt("게시판 이름", board.name);
                  if (name && name.trim()) patch(board.id, { name });
                }}>이름 수정</button>
                <select value={board.parentId ?? ""} onChange={(event) => patch(board.id, { parentId: event.target.value })} style={small}>
                  <option value="">최상위로 이동</option>
                  {groups.filter((group) => group.id !== board.id).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
                <button type="button" style={small} onClick={() => remove(board.id)}>삭제</button>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

const label: React.CSSProperties = { display: "grid", gap: 4, fontFamily: F, fontSize: 12 };
const input: React.CSSProperties = { border: "1px solid #E8E3DB", background: "#fff", padding: "10px 12px", fontFamily: F, fontSize: 14 };
const button: React.CSSProperties = { justifySelf: "start", minHeight: 40, padding: "0 14px", border: "none", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, cursor: "pointer" };
const small: React.CSSProperties = { border: "1px solid #E8E3DB", background: "#fff", padding: "6px 8px", fontFamily: F, fontSize: 12, cursor: "pointer" };
