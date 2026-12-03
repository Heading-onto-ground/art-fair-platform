import type { HistoryLocale } from "@/lib/history/locale";

const listCopy: Record<HistoryLocale, { title: string; description: string }> = {
  en: {
    title: "Artist Open Calls · Art Competitions | ROB",
    description: "Open calls for artists, art competitions, and international exhibition opportunities.",
  },
  ko: {
    title: "미술 공모전 · 작가 공모 · 국내외 오픈콜 | ROB",
    description: "국내외 미술 공모전, 갤러리 작가 모집, 신진작가 공모 및 해외 전시 지원 정보를 한곳에서 확인하세요.",
  },
  ja: {
    title: "アーティスト公募 · 展覧会の機会 | ROB",
    description: "国内外のアーティスト公募、ギャラリーの募集、展覧会の応募期限をまとめて確認できます。",
  },
  "zh-Hans": {
    title: "艺术家公开征集 · 展览机会 | ROB",
    description: "在同一页查看国内外艺术征集、画廊招募和展览申请截止日期。",
  },
  "zh-Hant": {
    title: "藝術家公開徵集 · 展覽機會 | ROB",
    description: "在同一頁查看國內外藝術徵集、畫廊招募和展覽申請截止日期。",
  },
};

export function openCallListSeo(locale: HistoryLocale) {
  return listCopy[locale] ?? listCopy.en;
}

function deadlinePhrase(locale: HistoryLocale, deadline: string, closed: boolean): string {
  if (locale === "ko") return closed ? `마감됨 ${deadline}` : `마감 ${deadline}`;
  if (locale === "ja") return closed ? `締切終了 ${deadline}` : `締切 ${deadline}`;
  if (locale === "zh-Hans" || locale === "zh-Hant") return closed ? `已截止 ${deadline}` : `截止 ${deadline}`;
  return closed ? `Closed ${deadline}` : `Deadline ${deadline}`;
}

export function openCallDetailSeo(input: {
  locale: HistoryLocale;
  gallery: string;
  theme: string;
  city?: string | null;
  country?: string | null;
  deadline?: string | null;
  active: boolean;
  fee?: string | null;
  eligibility?: string | null;
  officialHost?: string | null;
}) {
  const place = [input.city, input.country].filter(Boolean).join(", ");
  const deadline = input.deadline ? deadlinePhrase(input.locale, input.deadline, !input.active) : "";
  const description = [input.gallery, place, input.theme, deadline, input.fee, input.eligibility, input.officialHost]
    .map((part) => String(part || "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ");
  return {
    title: `${input.theme} — ${input.gallery} | ROB`,
    description,
  };
}
