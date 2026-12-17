// lib/auth.ts
// Prisma-backed auth + profiles

import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import type { AccountRole } from "@/lib/accountRole";
import { prisma } from "@/lib/prisma";
import { signSession, verifySession } from "@/lib/session";
import { computeArtistTrust, type TrustLevel } from "@/lib/trustScore";

/** ===== Types ===== */
export type Role = AccountRole;
export type CuratorType = "independent" | "institutional";

export type Session = {
  userId: string;
  role: Role;
  email?: string;
};

export type ArtistProfile = {
  id: string;
  userId: string;
  role: "artist";
  email: string;
  artistId: string;
  name: string;
  startedYear: number;
  genre: string;
  instagram?: string;
  country: string;
  city: string;
  website?: string;
  bio?: string;
  portfolioUrl?: string;
  profileImage?: string | null;
  workNote?: string;
  createdAt: number;
  updatedAt: number;
};

export type GalleryProfile = {
  id: string;
  userId: string;
  role: "gallery";
  email: string;
  galleryId: string;
  name: string;
  address: string;
  foundedYear: number;
  instagram?: string;
  country: string;
  city: string;
  website?: string;
  bio?: string;
  profileImage?: string | null;
  createdAt: number;
  updatedAt: number;
};

export type CuratorProfile = {
  id: string;
  userId: string;
  role: "curator";
  email: string;
  curatorId: string;
  name: string;
  curatorType: CuratorType;
  organization?: string;
  instagram?: string;
  country?: string;
  city?: string;
  website?: string;
  bio?: string;
  profileImage?: string | null;
  createdAt: number;
  updatedAt: number;
};

export type Profile = ArtistProfile | GalleryProfile | CuratorProfile;

/** ===== Cookie helpers ===== */
const COOKIE_NAME = "afp_session";

export function getServerSession(): Session | null {
  try {
    const raw = cookies().get(COOKIE_NAME)?.value;
    if (!raw) return null;

    // Only accept signed session payloads.
    const verified = verifySession<Session>(raw);
    if (verified && verified.userId && verified.role) {
      return verified;
    }
    return null;
  } catch {
    return null;
  }
}

/** Create a signed session cookie value */
export function createSignedSessionValue(session: Session): string {
  return signSession(session as unknown as Record<string, unknown>);
}

/** ===== Profile helpers ===== */
export async function getProfileByUserId(userId: string): Promise<Profile | null> {
  const artists = await prisma.$queryRawUnsafe(
    `SELECT *, COALESCE("notify_new_community_post", FALSE) AS "notify_new_community_post"
     FROM "ArtistProfile" WHERE "userId" = $1 LIMIT 1`,
    userId
  ).catch(() => null) as Array<Record<string, unknown>> | null;
  if (artists && artists[0]) return { ...artists[0], role: "artist" } as ArtistProfile;
  // The notify column is added outside Prisma. A database created from the schema
  // does not have it yet, and the query above then hides the whole artist profile.
  const artist = await prisma.artistProfile.findUnique({ where: { userId } }).catch(() => null);
  if (artist) return { ...artist, role: "artist", notify_new_community_post: false } as ArtistProfile;
  const gallery = await prisma.galleryProfile.findUnique({ where: { userId } });
  if (gallery) return { ...gallery, role: "gallery" } as GalleryProfile;
  const curator = await prisma.curatorProfile.findUnique({ where: { userId } });
  if (curator) return { ...curator, role: "curator" } as CuratorProfile;
  return null;
}

type ArtistListItem = Omit<ArtistProfile, "portfolioUrl"> & {
  hasPortfolio: boolean;
  seriesCount: number;
  artEventCount: number;
  trustScore: number;
  trustLevel: TrustLevel;
  trustSignals: string[];
};

export async function listArtistProfiles(): Promise<ArtistListItem[]> {
  const artists = await prisma.artistProfile.findMany({
    select: {
      id: true, userId: true, artistId: true, name: true, startedYear: true,
      genre: true, instagram: true, country: true, city: true, website: true,
      bio: true, profileImage: true, createdAt: true, updatedAt: true,
      portfolioUrl: true,
      series: { where: { isPublic: true }, select: { id: true, title: true }, orderBy: { createdAt: "desc" }, take: 5 },
      _count: { select: { artEvents: true } },
    },
  });
  return artists
    .map(({ portfolioUrl, series, _count, ...a }: typeof artists[number]) => {
      const trust = computeArtistTrust({
        bio: a.bio,
        country: a.country,
        city: a.city,
        instagram: a.instagram,
        website: a.website,
        profileImage: a.profileImage,
        hasPortfolio: !!portfolioUrl,
        seriesCount: series.length,
        artEventCount: _count.artEvents,
      });
      return {
        ...a,
        role: "artist" as const,
        email: "",
        hasPortfolio: !!portfolioUrl,
        seriesCount: series.length,
        artEventCount: _count.artEvents,
        trustScore: trust.score,
        trustLevel: trust.level,
        trustSignals: trust.signals,
        seriesTitles: series.map((s: { id: string; title: string }) => s.title),
      };
    })
    .sort((a: ArtistListItem, b: ArtistListItem) => {
      if (a.hasPortfolio !== b.hasPortfolio) return a.hasPortfolio ? -1 : 1;
      return Number(b.updatedAt) - Number(a.updatedAt);
    });
}

export async function listGalleryProfiles(): Promise<GalleryProfile[]> {
  return prisma.galleryProfile.findMany();
}

export function upsertArtistProfile(
  userId: string,
  data: Partial<Omit<ArtistProfile, "id" | "userId" | "role" | "createdAt" | "updatedAt">>
): Promise<ArtistProfile> {
  return prisma.artistProfile.upsert({
    where: { userId },
    create: {
      userId,
      artistId: data.artistId ?? `ART-${Date.now()}`,
      name: data.name ?? "Unnamed Artist",
      startedYear: data.startedYear ?? new Date().getFullYear(),
      genre: data.genre ?? "",
      instagram: data.instagram,
      country: data.country ?? "",
      city: data.city ?? "",
      website: data.website,
      bio: data.bio,
      portfolioUrl: data.portfolioUrl,
      profileImage: data.profileImage,
      workNote: data.workNote,
    },
    update: {
      artistId: data.artistId,
      name: data.name,
      startedYear: data.startedYear,
      genre: data.genre,
      instagram: data.instagram,
      country: data.country,
      city: data.city,
      website: data.website,
      bio: data.bio,
      portfolioUrl: data.portfolioUrl,
      ...(data.profileImage !== undefined ? { profileImage: data.profileImage } : {}),
      ...(data.workNote !== undefined ? { workNote: data.workNote } : {}),
    },
  });
}

export function upsertGalleryProfile(
  userId: string,
  data: Partial<Omit<GalleryProfile, "id" | "userId" | "role" | "createdAt" | "updatedAt">>
): Promise<GalleryProfile> {
  return prisma.galleryProfile.upsert({
    where: { userId },
    create: {
      userId,
      galleryId: data.galleryId ?? `GAL-${Date.now()}`,
      name: data.name ?? "Unnamed Gallery",
      address: data.address ?? "",
      foundedYear: data.foundedYear ?? new Date().getFullYear(),
      instagram: data.instagram,
      country: data.country ?? "",
      city: data.city ?? "",
      website: data.website,
      bio: data.bio,
      profileImage: data.profileImage,
    },
    update: {
      galleryId: data.galleryId,
      name: data.name,
      address: data.address,
      foundedYear: data.foundedYear,
      instagram: data.instagram,
      country: data.country,
      city: data.city,
      website: data.website,
      bio: data.bio,
      ...(data.profileImage !== undefined ? { profileImage: data.profileImage } : {}),
    },
  });
}

/** ===== User helpers ===== */
export async function findUserByEmailRole(email: string, role: Role) {
  return prisma.user.findFirst({ where: { email, role } });
}

export async function createUser(input: { email: string; role: Role; password: string }) {
  const existing = await prisma.user.findFirst({
    where: { email: input.email.toLowerCase(), role: input.role },
  });
  if (existing) throw new Error("user exists");

  return prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      role: input.role,
      passwordHash: bcrypt.hashSync(input.password, 10),
    },
  });
}

export function verifyPassword(user: { passwordHash: string }, password: string) {
  return bcrypt.compareSync(password, user.passwordHash);
}

export function upsertCuratorProfile(
  userId: string,
  data: Partial<Omit<CuratorProfile, "id" | "userId" | "role" | "createdAt" | "updatedAt">>
): Promise<CuratorProfile> {
  return prisma.curatorProfile.upsert({
    where: { userId },
    create: {
      userId,
      curatorId: data.curatorId ?? `CUR-${Date.now()}`,
      name: data.name ?? "Unnamed Curator",
      curatorType: data.curatorType === "institutional" ? "institutional" : "independent",
      organization: data.organization,
      instagram: data.instagram,
      country: data.country ?? "",
      city: data.city ?? "",
      website: data.website,
      bio: data.bio,
      profileImage: data.profileImage,
    },
    update: {
      curatorId: data.curatorId,
      name: data.name,
      ...(data.curatorType === "institutional" || data.curatorType === "independent" ? { curatorType: data.curatorType } : {}),
      organization: data.organization,
      instagram: data.instagram,
      country: data.country,
      city: data.city,
      website: data.website,
      bio: data.bio,
      ...(data.profileImage !== undefined ? { profileImage: data.profileImage } : {}),
    },
  }) as unknown as Promise<CuratorProfile>;
}

/** ===== Backward-compatible alias =====
 * (기존에 upsertProfile을 작가 업서트로 쓰던 코드가 있으면 유지)
 */
export const upsertProfile = upsertArtistProfile;
