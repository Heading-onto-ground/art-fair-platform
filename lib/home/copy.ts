import type { HistoryLocale } from "@/lib/history/locale";

export type ArtworkHomeCopy = {
  kicker: string;
  masthead: string;
  latest: string;
  viewAll: string;
  exhibitions: string;
  explore: string;
  community: string;
  openCalls: string;
  deadline: string;
  comments: string;
  searchLead: string;
  searchPlaceholder: string;
  searchEmpty: string;
  searchHistory: string;
  advancement: string;
  emptyWorks: string;
  noImage: string;
};

const copy: Record<HistoryLocale, ArtworkHomeCopy> = {
  en: {
    kicker: "Independent global art platform",
    masthead: "Where artists are discovered, and opportunities begin.",
    latest: "Latest Works",
    viewAll: "View all",
    exhibitions: "Exhibitions",
    explore: "Explore",
    community: "Community",
    openCalls: "Open Calls",
    deadline: "Deadline",
    comments: "comments",
    searchLead: "Search recent artworks.",
    searchPlaceholder: "Artist, artwork, #hashtag",
    searchEmpty: "No public posts.",
    searchHistory: "Artist and exhibition history",
    advancement: "Artist Advancement",
    emptyWorks: "No public works yet.",
    noImage: "Image unavailable",
  },
  ko: {
    kicker: "독립 글로벌 아트 플랫폼",
    masthead: "작가가 발견되고, 기회가 시작되는 곳.",
    latest: "최근 작품",
    viewAll: "모두 보기",
    exhibitions: "전시",
    explore: "살펴보기",
    community: "커뮤니티",
    openCalls: "오픈콜",
    deadline: "신청 마감",
    comments: "댓글",
    searchLead: "최근 작업물을 검색하세요.",
    searchPlaceholder: "작가, 작품, #해시태그",
    searchEmpty: "공개된 게시물이 없습니다.",
    searchHistory: "작가 · 전시 이력",
    advancement: "작가의 다음 단계",
    emptyWorks: "공개된 작품이 아직 없습니다.",
    noImage: "이미지를 표시할 수 없습니다",
  },
  ja: {
    kicker: "独立した国際アートプラットフォーム",
    masthead: "作家が見つかり、機会が始まる場所。",
    latest: "最近の作品",
    viewAll: "すべて見る",
    exhibitions: "展覧会",
    explore: "見る",
    community: "コミュニティ",
    openCalls: "公募",
    deadline: "締切",
    comments: "コメント",
    searchLead: "最新の作品を検索。",
    searchPlaceholder: "作家、作品、#ハッシュタグ",
    searchEmpty: "公開された投稿はありません。",
    searchHistory: "作家と展示の履歴",
    advancement: "作家の次の段階",
    emptyWorks: "公開された作品はまだありません。",
    noImage: "画像を表示できません",
  },
  "zh-Hans": {
    kicker: "独立的全球艺术平台",
    masthead: "艺术家在这里被发现，机会从这里开始。",
    latest: "最新作品",
    viewAll: "查看全部",
    exhibitions: "展览",
    explore: "探索",
    community: "社区",
    openCalls: "公开征集",
    deadline: "截止日期",
    comments: "评论",
    searchLead: "搜索近期作品。",
    searchPlaceholder: "艺术家、作品、#标签",
    searchEmpty: "没有公开的帖子。",
    searchHistory: "艺术家与展览记录",
    advancement: "艺术家的下一步",
    emptyWorks: "还没有公开作品。",
    noImage: "无法显示图片",
  },
  "zh-Hant": {
    kicker: "獨立的全球藝術平台",
    masthead: "藝術家在這裡被發現，機會從這裡開始。",
    latest: "最新作品",
    viewAll: "查看全部",
    exhibitions: "展覽",
    explore: "探索",
    community: "社群",
    openCalls: "公開徵集",
    deadline: "截止日期",
    comments: "評論",
    searchLead: "搜尋近期作品。",
    searchPlaceholder: "藝術家、作品、#標籤",
    searchEmpty: "沒有公開的貼文。",
    searchHistory: "藝術家與展覽紀錄",
    advancement: "藝術家的下一步",
    emptyWorks: "還沒有公開作品。",
    noImage: "無法顯示圖片",
  },
};

export function artworkHomeCopy(locale: HistoryLocale): ArtworkHomeCopy {
  return copy[locale] ?? copy.en;
}
