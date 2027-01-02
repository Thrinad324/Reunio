import { clamp, lerp } from '../../models/sculpt.js';

// The walking path round the temple, in metres from the front, going clockwise
// (front, south, back, north) so the shrine stays on the walker's right.
export const PX = 4.6, FRONT = 7.7, BACK = -4.5;
const RC = 1.5, pts: [number, number, number][] = [];
{
  const q: [number, number][] = [[0, FRONT]];
  const arc = (x: number, z: number, a0: number, a1: number) => { for (let i = 0; i <= 16; i++) { const a = lerp(a0, a1, i / 16); q.push([x + Math.cos(a) * RC, z + Math.sin(a) * RC]); } };
  const P = Math.PI;
  arc(-PX + RC, FRONT - RC, P / 2, P); arc(-PX + RC, BACK + RC, P, P * 1.5); arc(PX - RC, BACK + RC, P * 1.5, P * 2); arc(PX - RC, FRONT - RC, 0, P / 2);
  q.push([0, FRONT]);
  let s = 0;
  q.forEach((p, i) => { if (i) s += Math.hypot(p[0] - q[i - 1]![0], p[1] - q[i - 1]![1]); pts.push([p[0], p[1], s]); });
}
export const LEN = pts[pts.length - 1]![2];
export const along = (d: number) => {
  const s = clamp(d, 0, LEN);
  let i = 1;
  while (i < pts.length - 1 && pts[i]![2] < s) i++;
  const a = pts[i - 1]!, b = pts[i]!, u = (s - a[2]) / (b[2] - a[2] || 1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), tx: dx / l, tz: dz / l, heading: Math.atan2(dx, dz) };
};
/** Distance along the path to a point on the north side. */
const north = (z: number) => LEN - PX - (FRONT - RC - z) - (RC * Math.PI) / 2 + RC;
export const DRAIN_WEST = north(-1.05), DRAIN_EAST = north(1.5);
