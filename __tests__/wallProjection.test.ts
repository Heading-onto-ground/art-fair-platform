import { describe, expect, it } from "vitest";
import { projectQuad } from "@/lib/gallery/homography";
import { BACK_WALL_FLOOR_Y, WALL_VANISHING_POINT, centerWallRect, sideWallQuad } from "@/lib/gallery/wallProjection";

function colinear(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) {
  return Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

describe("wall projection", () => {
  it("puts side edges on the measured vanishing point and keeps uprights vertical", () => {
    for (const side of ["left", "right"] as const) {
      const [topLeft, topRight, bottomRight, bottomLeft] = sideWallQuad(side, 1.25);
      expect(colinear(topLeft, topRight, WALL_VANISHING_POINT)).toBeLessThan(0.0001);
      expect(colinear(bottomLeft, bottomRight, WALL_VANISHING_POINT)).toBeLessThan(0.0001);
      expect(topLeft.x).toBeCloseTo(bottomLeft.x, 5);
      expect(topRight.x).toBeCloseTo(bottomRight.x, 5);
      const outerHeight = Math.abs(bottomLeft.y - topLeft.y);
      const innerHeight = Math.abs(bottomRight.y - topRight.y);
      const outerIsLeft = side === "left";
      expect(outerIsLeft ? outerHeight : innerHeight).toBeGreaterThan(outerIsLeft ? innerHeight : outerHeight);
      for (const point of [topLeft, topRight, bottomRight, bottomLeft]) {
        expect(point.x).toBeGreaterThan(0.08);
        expect(point.x).toBeLessThan(0.92);
        expect(point.y).toBeGreaterThan(0.2);
        expect(point.y).toBeLessThan(BACK_WALL_FLOOR_Y - 0.08);
      }
    }
  });

  it("mirrors the left and right quads", () => {
    const left = sideWallQuad("left", 1.4163);
    const right = sideWallQuad("right", 1.4163);
    expect(right[0].x).toBeCloseTo(1 - left[1].x, 5);
    expect(right[1].x).toBeCloseTo(1 - left[0].x, 5);
    expect(right[0].y).toBeCloseTo(left[1].y, 5);
    expect(right[1].y).toBeCloseTo(left[0].y, 5);
  });

  it("keeps the center work frontal and lifted", () => {
    const rect = centerWallRect(1.2578);
    expect(rect.left + rect.width / 2).toBeCloseTo(0.5, 5);
    expect(rect.top + rect.height / 2).toBeCloseTo(0.474, 5);
    expect(rect.top + rect.height).toBeLessThan(BACK_WALL_FLOOR_Y - 0.08);
  });

  it("maps the frame corners onto the wall quad", () => {
    const quad = sideWallQuad("left", 1.25).map((point) => ({ x: point.x * 1440, y: point.y * 810 }));
    const corners = [
      [0, 0],
      [480, 0],
      [480, 480 / 1.25],
      [0, 480 / 1.25],
    ];
    corners.forEach(([x, y], index) => {
      const projected = projectQuad(480, 480 / 1.25, quad, x, y);
      expect(projected.x).toBeCloseTo(quad[index].x, 2);
      expect(projected.y).toBeCloseTo(quad[index].y, 2);
    });
  });
});
