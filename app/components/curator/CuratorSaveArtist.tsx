"use client";

import { useEffect, useState } from "react";

export default function CuratorSaveArtist({ artistId, storedId }: { artistId: string; storedId: string }) {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetch("/api/auth/me?lite=1", { credentials: "include", cache: "no-store" }).then((res) => res.json()).catch(() => null);
      if (cancelled || me?.session?.role !== "curator") return;
      const lists = await fetch("/api/curator/lists", { credentials: "include" }).then((res) => res.json()).catch(() => null);
      if (cancelled) return;
      const owns = Array.isArray(lists?.lists) && lists.lists.some((list: { items?: { artistId: string }[] }) =>
        list.items?.some((item) => item.artistId === storedId),
      );
      setSaved(owns);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [artistId, storedId]);

  if (!ready) return null;

  const save = async () => {
    if (busy || saved) return;
    setBusy(true);
    const current = await fetch("/api/curator/lists", { credentials: "include" }).then((res) => res.json()).catch(() => null);
    let listId = Array.isArray(current?.lists) ? current.lists[0]?.id : null;
    if (!listId) {
      const created = await fetch("/api/curator/lists", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Saved artists" }),
      }).then((res) => res.json()).catch(() => null);
      listId = created?.list?.id;
    }
    if (listId) {
      const added = await fetch("/api/curator/lists/items", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId, artistId }),
      });
      if (added.ok) setSaved(true);
    }
    setBusy(false);
  };

  return (
    <button
      type="button"
      onClick={save}
      disabled={busy || saved}
      style={{ marginTop: 10, border: "1px solid #181818", background: "transparent", color: "#181818", fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", padding: "6px 10px", cursor: saved ? "default" : "pointer" }}
    >
      {saved ? "Saved" : "Save artist"}
    </button>
  );
}
