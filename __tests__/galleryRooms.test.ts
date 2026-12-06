import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

  it("keeps the mobile preview grid at three columns", () => {
    const css = readFileSync(resolve(__dirname, "../app/components/gallery/gallery.css"), "utf8");
    expect(css).toContain("grid-template-columns: repeat(3, minmax(0, 1fr))");
    expect(css).toContain(".immersive-fallback.gallery-grid { display: grid; }");
    expect(css).not.toContain(".immersive-fallback { display: block");
    expect(css).toContain(".immersive-fallback.gallery-grid { display: grid; }");
    expect(css).toContain(".floating-frame");
    expect(css).toContain("border: 3px solid #242424");
    expect(css).not.toContain("clamp(3px, 0.42vw, 7px)");
  });

  it("keeps each wall to three works and leaves a short last row", () => {
    const ids = ["a", "b", "c", "d"];
    expect(galleryRows(ids, 3)).toEqual([["a", "b", "c"], ["d"]]);
    expect(galleryRows([], 3)).toEqual([]);
  });
});