import { unstable_cache } from "next/cache";
import { loadPublicHomeDiscussions } from "@/lib/community/service";
import { selectHomeWorks } from "@/lib/home/selectHomeWorks";
import { loadIndexableOpenCalls, type IndexableOpenCall } from "@/lib/openCall/publicListing";

export type HomeWork = {
  id: string;
  artistId: string;
  artistPublicId: string;
  title: string | null;
  medium: string | null;
  artistName: string;
  place: string | null;
  createdAt: string;
};

export type HomePost = {
  id: string;
  title: string;
  board: string | null;
  createdAt: string;
  commentCount: number;
};

export type HomeCall = {
  id: string;
  title: string;
  country: string | null;
  city: string | null;
  deadline: string;
};

function confirmed(value?: string | null) {
  const text = value?.trim();
  return text || null;
}

export function selectHomeCalls(rows: IndexableOpenCall[]): HomeCall[] {
  return rows
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.deadline.trim()) && row.theme.trim())
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 4)
    .map((row) => ({
      id: row.id,
      title: row.theme.trim(),
      country: confirmed(row.country),
      city: confirmed(row.city),
      deadline: row.deadline.trim(),
    }));
}

export async function loadPublicWorks(): Promise<HomeWork[]> {
  // Direct-upload records stay in the portfolio. The homepage shows official embeds separately.
  return [];
}

const loadCachedHomeLists = unstable_cache(
  async () => {
    const [posts, calls] = await Promise.all([
      loadPublicHomeDiscussions().catch(() => [] as HomePost[]),
      loadOpenCalls().catch(() => [] as HomeCall[]),
    ]);
    return { posts, calls };
  },
  ["public-home-lists-v1"],
  { revalidate: 60 },
);

export async function loadArtworkHome() {
  const [works, lists] = await Promise.all([
    loadPublicWorks().catch(() => [] as HomeWork[]),
    loadCachedHomeLists(),
  ]);
  return { ...selectHomeWorks(works), posts: lists.posts, calls: lists.calls };
}

async function loadOpenCalls(): Promise<HomeCall[]> {
  return selectHomeCalls(await loadIndexableOpenCalls());
}
