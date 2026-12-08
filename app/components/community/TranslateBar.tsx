"use client";

import { useState } from "react";
import { colors, F } from "@/lib/design";

const memory = new Map<string, string[]>();

export function translateBarCopy(lang: string) {
  if (lang === "ko") {
    return { en: "영어로 보기", ko: "한국어로 보기", original: "원문 보기", loading: "번역 중" };
  }
  return { en: "View in English", ko: "View in Korean", original: "View original", loading: "Translating" };
}

export default function TranslateBar({
  lang,
  texts,
  onChange,
}: {
  lang: string;
  texts: string[];
  onChange: (values: string[] | null) => void;
}) {
  const copy = translateBarCopy(lang);
  const [mode, setMode] = useState<"original" | "ko" | "en">("original");
  const [loading, setLoading] = useState<"ko" | "en" | null>(null);
  const source = texts.join("\n\u0000");

  async function show(target: "ko" | "en") {
    const key = `${target}\n${source}`;
    const cached = memory.get(key);
    if (cached) {
      setMode(target);
      onChange(cached);
      return;
    }
    setLoading(target);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts, targetLang: target }),
      });
      const data = await res.json().catch(() => null);
      const translated = Array.isArray(data?.translated) ? data.translated as string[] : texts;
      const next = texts.map((text, index) => translated[index] || text);
      memory.set(key, next);
      setMode(target);
      onChange(next);
    } finally {
      setLoading(null);
    }
  }

  const button = (target: "ko" | "en" | "original", label: string) => (
    <button
      type="button"
      onClick={() => {
        if (target === "original") {
          setMode("original");
          onChange(null);
          return;
        }
        void show(target);
      }}
      style={{
        border: "none",
        background: "transparent",
        color: mode === target ? colors.textPrimary : colors.textMuted,
        fontFamily: F,
        fontSize: 12,
        cursor: "pointer",
        padding: 0,
        textDecoration: mode === target ? "underline" : "none",
      }}
    >
      {loading === target ? copy.loading : label}
    </button>
  );

  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
      {button("en", copy.en)}
      {button("ko", copy.ko)}
      {button("original", copy.original)}
    </div>
  );
}
