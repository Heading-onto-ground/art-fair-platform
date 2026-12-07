"use client";

import { useEffect, useRef, useState } from "react";
import { reportMenuCopy } from "@/lib/community/copy";
import { colors, F } from "@/lib/design";
import { buttonStyle } from "@/app/components/community/CommunityChrome";

const REASONS = ["spam", "harassment", "copyright", "other"] as const;

export default function ContentMenu({
  lang,
  signedIn,
  mine,
  onEdit,
  onDelete,
  onReport,
}: {
  lang: string;
  signedIn: boolean;
  mine: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onReport?: (reason: string) => Promise<void> | void;
}) {
  const copy = reportMenuCopy(lang);
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("spam");
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open && !reporting) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setReporting(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setReporting(false);
      }
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, reporting]);

  const hasAction = (mine && (onEdit || onDelete)) || (!mine && onReport);
  if (!signedIn || !hasAction) return null;

  return (
    <div ref={rootRef} style={{ position: "relative", marginLeft: "auto" }}>
      <button
        type="button"
        aria-label={copy.more}
        aria-expanded={open}
        onClick={() => { setReporting(false); setOpen((value) => !value); }}
        style={{ border: "none", background: "transparent", color: colors.textPrimary, fontFamily: F, fontSize: 20, lineHeight: 1, cursor: "pointer", padding: "0 4px" }}
      >
        ⋯
      </button>
      {open && !reporting && (
        <div style={{ position: "absolute", right: 0, top: "100%", zIndex: 5, minWidth: 140, background: colors.bgPrimary, border: `1px solid ${colors.border}`, display: "grid" }}>
          {mine && onEdit && <button type="button" onClick={() => { setOpen(false); onEdit(); }} style={itemStyle}>{copy.edit}</button>}
          {mine && onDelete && <button type="button" onClick={() => { setOpen(false); onDelete(); }} style={itemStyle}>{copy.remove}</button>}
          {!mine && onReport && <button type="button" onClick={() => { setOpen(false); setReporting(true); }} style={itemStyle}>{copy.report}</button>}
        </div>
      )}
      {reporting && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            await onReport?.(reason);
            setReporting(false);
          }}
          style={{ position: "absolute", right: 0, top: "100%", zIndex: 6, width: 240, background: colors.bgPrimary, border: `1px solid ${colors.border}`, padding: 12, display: "grid", gap: 8 }}
        >
          {REASONS.map((item) => (
            <label key={item} style={{ fontFamily: F, fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
              <input type="radio" name="report-reason" value={item} checked={reason === item} onChange={() => setReason(item)} />
              {copy.reasons[item]}
            </label>
          ))}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" style={buttonStyle}>{copy.send}</button>
            <button type="button" onClick={() => setReporting(false)} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.cancel}</button>
          </div>
        </form>
      )}
    </div>
  );
}

const itemStyle = {
  border: "none",
  background: "transparent",
  textAlign: "left" as const,
  fontFamily: F,
  fontSize: 13,
  padding: "10px 12px",
  cursor: "pointer",
  color: colors.textPrimary,
};
