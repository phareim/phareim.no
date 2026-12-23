/** A tape let go of over a hole, px along it (0 to `long`) and across (0 its middle): how much of it is to be seen there, 0 none to 3; 4 its edge. */
export function slackAt(along: number, across: number, long: number, wide: number, k: number): number {
  const t = along / long
  // It goes limp over both banks, turns over once on its way down from each, and the dark has the middle of it.
  const near = Math.abs(t - 0.5)
  // (Over a short one there is only just an end of it on either bank.)
  const light = (long > 32 ? near * 2.7 - 0.5 : near * 6 - 2.35) + (((along + across) & 1) - 0.5) * 0.2
  const turned = near < 0.33
  const e = wide * (0.16 + Math.min(0.3, Math.abs(near - 0.33) * 2.4)) - Math.abs(across - Math.sin(t * 6 + k * 2) * wide * 0.2)
  if (light <= 0 || e < 0) return 0
  const n = light < 0.22 ? 1 : light < 0.5 || turned ? 2 : 3
  return e < 1.2 ? (n > 1 ? 4 : 2) : e > 2.2 && e < 3.4 && !turned ? 1 : n
}
