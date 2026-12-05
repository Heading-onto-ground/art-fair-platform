import type { WallPoint } from "@/lib/gallery/wallProjection";

function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, index) => [...row, b[index]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    }
    const hold = m[col];
    m[col] = m[pivot];
    m[pivot] = hold;
    const divisor = m[col][col];
    if (Math.abs(divisor) < 1e-10) throw new Error("Wall homography is singular");
    for (let colIndex = col; colIndex <= n; colIndex += 1) m[col][colIndex] /= divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = m[row][col];
      for (let colIndex = col; colIndex <= n; colIndex += 1) m[row][colIndex] -= factor * m[col][colIndex];
    }
  }
  return m.map((row) => row[n]);
}

/** CSS matrix3d that maps the source rectangle's corners onto the destination quad. */
export function quadMatrix3d(sourceWidth: number, sourceHeight: number, destination: WallPoint[]): string {
  const source = [
    { x: 0, y: 0 },
    { x: sourceWidth, y: 0 },
    { x: sourceWidth, y: sourceHeight },
    { x: 0, y: sourceHeight },
  ];
  const rows: number[][] = [];
  const target: number[] = [];
  source.forEach((from, index) => {
    const to = destination[index];
    rows.push([from.x, from.y, 1, 0, 0, 0, -from.x * to.x, -from.y * to.x]);
    rows.push([0, 0, 0, from.x, from.y, 1, -from.x * to.y, -from.y * to.y]);
    target.push(to.x, to.y);
  });
  const h = solve(rows, target);
  const values = [h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, 1];
  return `matrix3d(${values.join(",")})`;
}

export function projectQuad(sourceWidth: number, sourceHeight: number, destination: WallPoint[], x: number, y: number): WallPoint {
  const source = [
    { x: 0, y: 0 },
    { x: sourceWidth, y: 0 },
    { x: sourceWidth, y: sourceHeight },
    { x: 0, y: sourceHeight },
  ];
  const rows: number[][] = [];
  const target: number[] = [];
  source.forEach((from, index) => {
    const to = destination[index];
    rows.push([from.x, from.y, 1, 0, 0, 0, -from.x * to.x, -from.y * to.x]);
    rows.push([0, 0, 0, from.x, from.y, 1, -from.x * to.y, -from.y * to.y]);
    target.push(to.x, to.y);
  });
  const h = solve(rows, target);
  const w = h[6] * x + h[7] * y + 1;
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}
