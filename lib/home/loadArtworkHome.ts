import { prisma } from "@/lib/prisma";
import { listCommunityHome } from "@/lib/community/service";
import { isPublicOpportunity } from "@/lib/opportunity/publicPolicy";
import { selectHomeWorks } from "@/lib/home/selectHomeWorks";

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

export type HomeExhibition = {
  title: string;
  year: number | null;
  place: string | null;
};

export type HomeTopic = { slug: string; title: string };
export type HomeDiscussion = { id: string; title: string; authorName: string };
export type HomeCall = { id: string; title: string; organizerName: string | null; place: string | null };

const anonymous = { userId: null, role: null, isAdmin: false };

function place(city?: string | null, country?: string | null) {
  const value = [city, country].map((part) => part?.trim()).filter(Boolean).join(", ");
  return value || null;
}

export async function loadPublicWorks(): Promise<HomeWork[]> {
  const rows = await prisma.artwork.findMany({
    where: { isPublic: true, imageUrl: { not: "" } },
    orderBy: { createdAt: "desc" },
    take: 48,
    select: {
      id: true,
      title: true,
      medium: true,
      createdAt: true,
      artist: { select: { id: true, artistId: true, name: true, city: true, country: true } },
    },
  });
  return rows.map((row: {
    id: string;
    title: string | null;
    medium: string | null;
    createdAt: Date;
    artist: { id: string; artistId: string; name: string; city: string | null; country: string | null };
  }) => ({
    id: row.id,
    artistId: row.artist.id,
    artistPublicId: row.artist.artistId,
    title: row.title?.trim() || null,
    medium: row.medium?.trim() || null,
    artistName: row.artist.name,
    place: place(row.artist.city, row.artist.country),
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function loadArtworkHome() {
  const [works, exhibitions, community, calls] = await Promise.all([
    loadPublicWorks().catch(() => [] as HomeWork[]),
    loadExhibitions().catch(() => [] as HomeExhibition[]),
    loadPublicCommunity().catch(() => ({ topics: [] as HomeTopic[], discussions: [] as HomeDiscussion[] })),
    loadOpenCalls().catch(() => [] as HomeCall[]),
  ]);
  return { ...selectHomeWorks(works), exhibitions, community, calls };
}

async function loadExhibitions(): Promise<HomeExhibition[]> {
  const rows = await prisma.exhibition.findMany({
    where: { historyMeta: { is: { publicationStatus: "PUBLIC", slug: { not: null } } } },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    take: 4,
    select: {
      title: true,
      city: true,
      country: true,
      startDate: true,
      historyMeta: { select: { startYear: true } },
    },
  });
  return rows.map((row: {
    title: string;
    city: string | null;
    country: string | null;
    startDate: Date | null;
    historyMeta: { startYear: number | null } | null;
  }) => ({
    title: row.title,
    year: row.startDate?.getUTCFullYear() ?? row.historyMeta?.startYear ?? null,
    place: place(row.city, row.country),
  }));
}

async function loadPublicCommunity() {
  const home = await listCommunityHome(anonymous);
  return {
    topics: home.topics.slice(0, 3).map((topic) => ({ slug: topic.slug, title: topic.title })),
    discussions: home.discussions.slice(0, 3).map((post) => ({
      id: post.id,
      title: post.title,
      authorName: post.authorName,
    })),
  };
}

async function loadOpenCalls(): Promise<HomeCall[]> {
  const rows = await prisma.opportunity.findMany({
    where: { status: "OPEN", verificationStatus: { in: ["VERIFIED_OFFICIAL", "VERIFIED_AGGREGATOR"] } },
    orderBy: { updatedAt: "desc" },
    take: 8,
    select: { id: true, title: true, organizerName: true, city: true, country: true, status: true, verificationStatus: true },
  });
  return rows.filter((row: { status: string; verificationStatus: string }) => isPublicOpportunity(row)).slice(0, 4).map((row: {
    id: string;
    title: string;
    organizerName: string | null;
    city: string | null;
    country: string | null;
  }) => ({
    id: row.id,
    title: row.title,
    organizerName: row.organizerName,
    place: place(row.city, row.country),
  }));
}
