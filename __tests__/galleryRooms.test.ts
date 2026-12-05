import { describe, expect, it } from "vitest";
import { GALLERY_ROOMS, galleryRoomIndex, galleryRoomSrc, galleryRows } from "@/lib/gallery/rooms";

describe("gallery rooms", () => {
  it("keeps one work in the same room", () => {
    expect(galleryRoomIndex("Dge8dMcB-Vt")).toBe(galleryRoomIndex("Dge8dMcB-Vt"));
    expect(galleryRoomSrc("Dge8dMcB-Vt")).toBe(GALLERY_ROOMS[galleryRoomIndex("Dge8dMcB-Vt")]);
  });

  it("spreads distinct ids across the nine rooms", () => {
    const seen = new Set(Array.from({ length: 90 }, (_, index) => galleryRoomIndex(`work-${index}`)));
    expect(seen.size).toBe(9);
  });

  it("keeps each wall to three works and leaves a short last row", () => {
    const ids = ["a", "b", "c", "d"];
    expect(galleryRows(ids, 3)).toEqual([["a", "b", "c"], ["d"]]);
    expect(galleryRows([], 3)).toEqual([]);
  });
});