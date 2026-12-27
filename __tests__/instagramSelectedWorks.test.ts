import { afterEach, describe, expect, it } from "vitest";
import { disconnectArtist, setMediaSelection } from "@/lib/instagram/connectionService";
import { searchPublicInstagramPosts, type PublicSearchPost } from "@/lib/instagram/publicSearch";
import { MemoryInstagramStore } from "@/lib/instagram/store/memory";
import type { StoredConnection, StoredMedia } from "@/lib/instagram/store/types";
import {
  loadSelectedInstagramWorks,
  officialInstagramEmbedUrl,
  selectInstagramPortfolioWorks,
  type InstagramPortfolioRow,
} from "@/lib/artist/selectedWorks";

const NOW = new Date("2026-12-01T00:00:00Z");
const PERMALINK = "https://www.instagram.com/p/Dgj6V8yuQYR/";

function connection(id: string, artistProfileId: string, igUserId: string): StoredConnection {
  return {
    id,
    artistProfileId,
    igUserId,
    igUsername: artistProfileId,
    accountType: "Media_Creator",
    status: "ACTIVE",
    syncMode: "SELECTED_ONLY",
    syncTags: [],
    autoSyncSince: null,
    tokenCipher: "cipher",
    tokenIssuedAt: NOW,
    tokenExpiresAt: null,
    connectedAt: NOW,
    lastSyncAt: NOW,
    lastSyncError: null,
    disconnectedAt: null,
  };
}

function media(over: Partial<StoredMedia> = {}): StoredMedia {
  return {
    id: "media-1",
    connectionId: "conn-1",
    artistProfileId: "artist-1",
    externalMediaId: "post-1",
    permalink: PERMALINK,
    publishedAt: NOW,
    mediaType: "IMAGE",
    caption: "studio light",
    hashtags: ["art"],
    mediaUrlCache: "https://cdn.example/secret.jpg",
    mediaUrlFetchedAt: NOW,
    childUrlCache: [],
    status: "CANDIDATE",
    moderation: "OK",
    publishReason: null,
    consentedAt: null,
    importedAt: NOW,
    lastSyncedAt: NOW,
    promotedArtworkId: null,
    promotionKind: null,
    ...over,
  };
}

function row(over: Partial<InstagramPortfolioRow> = {}): InstagramPortfolioRow {
  return {
    id: "post-1",
    artistId: "artist-1",
    permalink: PERMALINK,
    artistName: "artist-1",
    caption: "studio light",
    publishedAt: "2026-12-01T00:00:00.000Z",
    status: "PUBLISHED",
    promotionKind: "INSTAGRAM_REFERENCE",
    connectionStatus: "ACTIVE",
    consented: true,
    moderation: "OK",
    promotedArtworkId: null,
    held: false,
    ...over,
  };
}

const previousStore = process.env.INSTAGRAM_STORE;
const previousFeed = process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED;
const previousApproval = process.env.META_USE_CASE_APPROVED;
afterEach(() => {
  if (previousStore === undefined) delete process.env.INSTAGRAM_STORE;
  else process.env.INSTAGRAM_STORE = previousStore;
  if (previousFeed === undefined) delete process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED;
  else process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED = previousFeed;
  if (previousApproval === undefined) delete process.env.META_USE_CASE_APPROVED;
  else process.env.META_USE_CASE_APPROVED = previousApproval;
});

describe("Selected Works instagram references", () => {
  it("shows a published portfolio reference as an official embed and keeps the image address off the card", () => {
    const [card] = selectInstagramPortfolioWorks([row()], { artistId: "artist-1", nativeArtworkIds: [] });
    expect(card).toMatchObject({
      source: "instagram",
      id: "post-1",
      permalink: PERMALINK,
      embedUrl: "https://www.instagram.com/p/Dgj6V8yuQYR/embed/",
    });
    expect(card && "imageUrl" in card).toBe(false);
    expect(JSON.stringify(card)).not.toContain("cdn.example");
  });

  it("rejects a CDN address and a non-instagram host", () => {
    expect(officialInstagramEmbedUrl("https://scontent.cdninstagram.com/photo.jpg")).toBeNull();
    expect(officialInstagramEmbedUrl("https://example.com/p/Dgj6V8yuQYR/")).toBeNull();
    expect(selectInstagramPortfolioWorks(
      [row({ permalink: "https://scontent.cdninstagram.com/photo.jpg" })],
      { artistId: "artist-1", nativeArtworkIds: [] },
    )).toEqual([]);
  });

  it("hides another artist's post, a duplicate, an unpublished post, and a post that is not in the portfolio", () => {
    const cards = selectInstagramPortfolioWorks(
      [
        row(),
        row(),
        row({ id: "other", artistId: "artist-2" }),
        row({ id: "private", status: "CANDIDATE", promotionKind: "INSTAGRAM_REFERENCE" }),
        row({ id: "search-only", promotionKind: null }),
        row({ id: "held", held: true }),
        row({ id: "gone", connectionStatus: "DISCONNECTED" }),
        row({ id: "already", promotedArtworkId: "work-1" }),
      ],
      { artistId: "artist-1", nativeArtworkIds: ["work-1"] },
    );
    expect(cards.map((card) => card.id)).toEqual(["post-1"]);
  });

  it("orders newest portfolio references first", () => {
    const cards = selectInstagramPortfolioWorks(
      [
        row({ id: "older", publishedAt: "2026-11-01T00:00:00.000Z" }),
        row({ id: "newer", publishedAt: "2026-12-02T00:00:00.000Z" }),
      ],
      { artistId: "artist-1", nativeArtworkIds: ["native-work"] },
    );
    expect(cards.map((card) => card.id)).toEqual(["newer", "older"]);
  });

  it("does not let one artist publish another artist's post", async () => {
    const store = new MemoryInstagramStore();
    await store.upsertConnection(connection("conn-1", "artist-1", "ig-1"));
    await store.upsertConnection(connection("conn-2", "artist-2", "ig-2"));
    await store.replaceMediaForConnection("conn-1", [media()]);
    await store.replaceMediaForConnection("conn-2", [media({
      id: "media-2",
      connectionId: "conn-2",
      artistProfileId: "artist-2",
      externalMediaId: "post-2",
    })]);
    await expect(
      setMediaSelection(store, "artist-2", [{ externalMediaId: "post-1", publish: true, portfolioReference: true }]),
    ).rejects.toThrow("media_not_found");
    const untouched = await store.listMedia("conn-1");
    expect(untouched[0]?.status).toBe("CANDIDATE");
    expect(untouched[0]?.promotionKind).toBeNull();
  });

  it("removes a post from Selected Works and search when the artist withdraws it, and clears it on disconnect", async () => {
    const store = new MemoryInstagramStore();
    await store.upsertConnection(connection("conn-1", "artist-1", "ig-1"));
    await store.replaceMediaForConnection("conn-1", [media()]);
    await setMediaSelection(store, "artist-1", [{ externalMediaId: "post-1", publish: true, portfolioReference: true }]);
    const published = await store.listMedia("conn-1");
    const visible = selectInstagramPortfolioWorks([row({
      status: published[0]!.status,
      promotionKind: published[0]!.promotionKind,
      consented: published[0]!.consentedAt != null,
    })], { artistId: "artist-1", nativeArtworkIds: [] });
    expect(visible).toHaveLength(1);

    await setMediaSelection(store, "artist-1", [{ externalMediaId: "post-1", publish: false, portfolioReference: false }]);
    const withdrawn = (await store.listMedia("conn-1"))[0]!;
    expect(selectInstagramPortfolioWorks([row({
      status: withdrawn.status,
      promotionKind: withdrawn.promotionKind,
      consented: withdrawn.consentedAt != null,
    })], { artistId: "artist-1", nativeArtworkIds: [] })).toEqual([]);

    const search = searchPublicInstagramPosts("#art", [
      post({ publicConsent: false, connectionActive: false }),
      post({ id: "kept", publicConsent: true, connectionActive: true }),
    ]);
    expect(search.items.map((item) => item.id)).toEqual(["kept"]);

    await setMediaSelection(store, "artist-1", [{ externalMediaId: "post-1", publish: true, portfolioReference: true }]);
    await disconnectArtist(store, "artist-1", NOW);
    const disconnected = (await store.listMedia("conn-1"))[0]!;
    const connectionRow = await store.getConnectionByArtist("artist-1");
    expect(disconnected.status).toBe("DISCONNECTED");
    expect(disconnected.caption).toBeNull();
    expect(disconnected.mediaUrlCache).toBeNull();
    expect(selectInstagramPortfolioWorks([row({
      status: disconnected.status,
      connectionStatus: connectionRow?.status ?? "DISCONNECTED",
      caption: disconnected.caption ?? "",
      consented: disconnected.consentedAt != null,
    })], { artistId: "artist-1", nativeArtworkIds: [] })).toEqual([]);
  });

  it("does not read Instagram tables while the public feed switches are off", async () => {
    process.env.INSTAGRAM_STORE = "sql";
    delete process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED;
    delete process.env.META_USE_CASE_APPROVED;
    await expect(loadSelectedInstagramWorks("artist-1", [])).resolves.toEqual([]);
  });
});

function post(over: Partial<PublicSearchPost>): PublicSearchPost {
  return {
    id: "post-1",
    permalink: PERMALINK,
    artistName: "artist-1",
    publishedAt: "2026-12-01T00:00:00.000Z",
    caption: "studio light",
    hashtags: ["art"],
    publicConsent: true,
    connectionActive: true,
    ...over,
  };
}
