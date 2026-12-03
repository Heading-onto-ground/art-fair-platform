import { describe, expect, it } from "vitest";
import { selectIndexableOpenCalls, selectSearchDocuments, type IndexableOpenCall } from "@/lib/openCall/publicListing";
import { openCallDetailSeo, openCallListSeo } from "@/lib/openCall/seoCopy";

function row(partial: Partial<IndexableOpenCall> & { id: string; deadline: string; isExternal?: boolean }) {
  return {
    id: partial.id,
    galleryId: "gallery",
    gallery: partial.gallery ?? "Gallery",
    city: partial.city ?? "Seoul",
    country: partial.country ?? "south korea",
    theme: partial.theme ?? "Theme",
    deadline: partial.deadline,
    exhibitionDate: null,
    posterImage: null,
    isExternal: partial.isExternal ?? false,
    externalUrl: null,
    galleryWebsite: null,
    galleryDescription: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-02T00:00:00.000Z"),
  };
}

describe("open call search documents", () => {
  it("uses the Korean list title without inventing a call", () => {
    expect(openCallListSeo("ko").title).toBe("미술 공모전 · 작가 공모 · 국내외 오픈콜 | ROB");
    expect(openCallListSeo("en").title).toContain("Artist Open Calls");
    expect(openCallListSeo("en").description).toContain("Open calls for artists");
    expect(openCallListSeo("ko").description).not.toMatch(/무료 미술 공모전/);
  });

  it("keeps a closed call from being described as open", () => {
    const closed = openCallDetailSeo({
      locale: "ko",
      gallery: "Gallery",
      theme: "Paper",
      city: "Seoul",
      country: "한국",
      deadline: "2026-01-01",
      active: false,
    });
    expect(closed.description).toContain("마감됨 2026-01-01");
    expect(closed.description).not.toContain("모집 중");
    const open = openCallDetailSeo({
      locale: "en",
      gallery: "Gallery",
      theme: "Paper",
      deadline: "2026-12-31",
      active: true,
    });
    expect(open.description).toContain("Deadline 2026-12-31");
    expect(open.description).not.toContain("Closed");
  });

  it("drops expired and invalid external calls from the open list", () => {
    const future = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const past = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    const selected = selectIndexableOpenCalls(
      [
        row({ id: "open", deadline: future }),
        row({ id: "closed", deadline: past }),
        row({ id: "bad", deadline: future, isExternal: true }),
        row({ id: "odd", deadline: "soon" }),
      ],
      new Set(["bad"]),
    );
    expect(selected.map((call) => call.id)).toEqual(["open"]);
    expect(selected[0]?.country).toBe("한국");
  });

  it("keeps a closed record with a real title available to search", () => {
    const past = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    const documents = selectSearchDocuments(
      [
        row({ id: "closed", deadline: past, theme: "Paper", gallery: "Gallery" }),
        row({ id: "blank", deadline: past, theme: "  ", gallery: "Gallery" }),
      ],
      new Set(),
    );
    expect(documents.map((call) => call.id)).toEqual(["closed"]);
  });

  it("leaves the old fictional seed rows out of search documents", () => {
    const past = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    const documents = selectSearchDocuments(
      [row({ id: "oc_001", deadline: past, theme: "Wine & Body", gallery: "Aurora Gallery" })],
      new Set(),
    );
    expect(documents).toEqual([]);
  });
});
