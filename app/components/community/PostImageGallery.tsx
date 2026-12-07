"use client";

import { useEffect, useState } from "react";
import { colors, F } from "@/lib/design";

export default function PostImageGallery({ images }: { images: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const visible = images.filter(Boolean).slice(0, 10);

  useEffect(() => {
    if (open == null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
      if (event.key === "ArrowRight") setOpen((current) => current == null ? current : (current + 1) % visible.length);
      if (event.key === "ArrowLeft") setOpen((current) => current == null ? current : (current - 1 + visible.length) % visible.length);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, visible.length]);

  if (visible.length === 0) return null;

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: visible.length === 1 ? "1fr" : "repeat(auto-fill, minmax(140px, 1fr))", gap: 8, margin: "12px 0" }}>
        {visible.map((url, index) => (
          <button key={`${index}-${url.slice(0, 24)}`} type="button" onClick={() => setOpen(index)} style={{ border: "none", padding: 0, background: colors.bgSecondary, cursor: "zoom-in" }}>
            <img src={url} alt="" style={{ width: "100%", maxHeight: visible.length === 1 ? 480 : 220, objectFit: "contain" }} />
          </button>
        ))}
      </div>
      {open != null && (
        <div role="dialog" onClick={() => setOpen(null)} style={{ position: "fixed", inset: 0, background: "rgba(20,18,16,0.88)", zIndex: 80, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <button type="button" onClick={(event) => { event.stopPropagation(); setOpen(null); }} aria-label="Close" style={{ position: "absolute", top: 16, right: 16, border: "none", background: "transparent", color: "#F7F4EF", fontFamily: F, fontSize: 14, cursor: "pointer" }}>Close</button>
          <img src={visible[open]} alt="" onClick={(event) => event.stopPropagation()} style={{ maxWidth: "100%", maxHeight: "88vh", objectFit: "contain" }} />
        </div>
      )}
    </>
  );
}
