/** Where a floor is worn: for the looks whose rooms somebody has walked about in (`shrine.ts`, `home.ts`). Distances in tiles. */

/** 0 at `from` and further off, 1 at `to` and nearer. */
export const near = (d: number, from: number, to: number) => Math.max(0, Math.min(1, (from - d) / (from - to)))
/** How far a point is from the way a-b. */
export const way = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
  return Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k)
}
