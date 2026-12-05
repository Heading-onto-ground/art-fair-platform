/**
 * Wall plane for the skylight room photo (2400×1350, shown at 16:9).
 *
 * Measured from the photograph, not from a CSS angle:
 * the left floor edge (x 40→680) and the right floor edge meet at
 * x = 50%, y = 60.3%. The back-wall floor is y = 68.2%,
 * and the side walls meet it near x = 32% and x = 68%.
 * Side-wall uprights in this photo stay vertical.
 */

export type WallPoint = { x: number; y: number };

export const WALL_VANISHING_POINT: WallPoint = { x: 0.5, y: 0.603 };
export const BACK_WALL_FLOOR_Y = 0.682;

const ROOM_W_OVER_H = 16 / 9;
/** Outer and inner verticals of a side work, as fractions of room width. */
const SIDE_OUTER_X = 0.152;
const SIDE_INNER_X = 0.244;
/** Visual center after lifting the previous hang by 5% of the room height. */
const SIDE_CENTER_Y = 0.416;
const CENTER_CENTER_Y = 0.474;
const CENTER_WIDTH = 0.128;

function onRay(x: number, origin: WallPoint): number {
  const vp = WALL_VANISHING_POINT;
  return vp.y + (origin.y - vp.y) * ((x - vp.x) / (origin.x - vp.x));
}

/** Four corners, TL TR BR BL, in room fractions. Top and bottom lie on rays through the vanishing point. */
export function sideWallQuad(side: "left" | "right", ratio: number): WallPoint[] {
  const outerX = side === "left" ? SIDE_OUTER_X : 1 - SIDE_OUTER_X;
  const innerX = side === "left" ? SIDE_INNER_X : 1 - SIDE_INNER_X;
  const span = Math.abs(innerX - outerX);
  const averageHeight = (span * ROOM_W_OVER_H) / Math.max(ratio, 0.2);
  const outerDist = Math.abs(outerX - WALL_VANISHING_POINT.x);
  const innerDist = Math.abs(innerX - WALL_VANISHING_POINT.x);
  const scale = innerDist / outerDist;
  const outerHeight = (2 * averageHeight) / (1 + scale);
  const innerHeight = outerHeight * scale;
  const vp = WALL_VANISHING_POINT;
  const outerMid = (2 * SIDE_CENTER_Y - vp.y * (1 - scale)) / (1 + scale);
  const innerMid = onRay(innerX, { x: outerX, y: outerMid });
  const outerTop = { x: outerX, y: outerMid - outerHeight / 2 };
  const outerBottom = { x: outerX, y: outerMid + outerHeight / 2 };
  const innerTop = { x: innerX, y: innerMid - innerHeight / 2 };
  const innerBottom = { x: innerX, y: innerMid + innerHeight / 2 };
  if (side === "left") return [outerTop, innerTop, innerBottom, outerBottom];
  return [innerTop, outerTop, outerBottom, innerBottom];
}

export function centerWallRect(ratio: number): { left: number; top: number; width: number; height: number } {
  const width = CENTER_WIDTH;
  const height = (width * ROOM_W_OVER_H) / Math.max(ratio, 0.2);
  return {
    left: 0.5 - width / 2,
    top: CENTER_CENTER_Y - height / 2,
    width,
    height,
  };
}
