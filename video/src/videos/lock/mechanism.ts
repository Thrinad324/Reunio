import { ExtrudeGeometry, Shape, TubeGeometry, Curve, Vector3 } from 'three';

// The lock lies along x and is sliced open at z = 0, facing the camera.
export const PINS = [-1.6, -0.8, 0, 0.8, 1.6];
export const CUTS = [0.18, 0.02, 0.27, 0.1, 0.22]; // key height under each pin
export const SHEAR = 1; // the top of the barrel
export const DRIVER = 0.8; // length of the upper half of each pin
export const CEILING = 3; // top of each spring
export const LEFT = -2.3, RIGHT = 2.3;
const FLOOR = -0.12, SLOT = 0.23;

/** Outline of the key's top edge, tip on the right, when fully inserted. */
const EDGE: [number, number][] = [[LEFT - 1.2, 0.3], [LEFT, 0.3]];
PINS.forEach((x, i) => {
  EDGE.push([x - 0.1, CUTS[i]!], [x + 0.1, CUTS[i]!]);
  const next = CUTS[i + 1];
  if (next !== undefined) EDGE.push([x + 0.4, Math.max(CUTS[i]!, next) + 0.1]);
});
EDGE.push([1.95, 0.05], [2.22, -0.35]);

const keyHeight = (x: number) => {
  for (let i = 1; i < EDGE.length; i++) {
    const [x0, y0] = EDGE[i - 1]!, [x1, y1] = EDGE[i]!;
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return x < EDGE[0]![0] ? EDGE[0]![1] : -Infinity;
};

/** Pin i with the key pulled out by `out`: it rides the key's edge, or rests on the floor of its slot. */
export const pinAt = (i: number, out: number) => {
  // Contact is checked across the whole cone tip, so a pin never cuts into the key.
  let base = FLOOR;
  for (let dx = -0.2; dx <= 0.2001; dx += 0.02) base = Math.max(base, keyHeight(PINS[i]! + out + dx) - Math.max(0, (Math.abs(dx) - 0.07) / 0.13) * 0.12);
  const length = SHEAR - CUTS[i]!;
  return { base, length, split: base + length, top: base + length + DRIVER };
};

export const keyShape = () => {
  const s = new Shape();
  s.moveTo(EDGE[0]![0], -0.55);
  for (const [x, y] of EDGE) s.lineTo(x, y);
  s.lineTo(1.95, -0.55);
  return new ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0, -0.07);
};

/** Slabs along x: solid between the pins, slotted where a pin runs. */
const slabs = () => {
  const out: { x: number; w: number; slot: boolean }[] = [];
  let x = LEFT;
  for (const p of PINS) { out.push({ x, w: p - SLOT - x, slot: false }, { x: p - SLOT, w: SLOT * 2, slot: true }); x = p + SLOT; }
  out.push({ x, w: RIGHT - x, slot: false });
  return out;
};
// Shapes are drawn in (depth, y) and extruded along x.
const along = (s: Shape, x: number, w: number) => new ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 40 }).rotateY(Math.PI / 2).translate(x, 0, 0);

export const barrelParts = () => slabs().map(({ x, w, slot }) => {
  const s = new Shape(), d = slot ? SLOT : 0, y = Math.sqrt(1 - d * d);
  s.moveTo(0, -1); s.lineTo(0, -0.62); s.lineTo(0.1, -0.62); s.lineTo(0.1, slot ? FLOOR - 0.02 : 0.42);
  s.lineTo(d, slot ? FLOOR - 0.02 : 0.42); s.lineTo(d, y);
  s.absarc(0, 0, 1, Math.atan2(y, d), -Math.PI / 2, true);
  return along(s, x, w);
});

export const housingParts = () => slabs().map(({ x, w, slot }) => {
  const s = new Shape(), d = slot ? SLOT : 0, r = 1.015, y = Math.sqrt(r * r - d * d);
  s.moveTo(d, CEILING); s.lineTo(d, y);
  s.absarc(0, 0, r, Math.atan2(y, d), -Math.PI / 2, true);
  s.lineTo(0, -1.45); s.lineTo(1.5, -1.45); s.lineTo(1.5, 3.4); s.lineTo(0, 3.4); s.lineTo(0, CEILING); s.lineTo(d, CEILING);
  return along(s, x, w);
});

class Helix extends Curve<Vector3> {
  constructor(private height: number) { super(); }
  override getPoint(t: number, out = new Vector3()) {
    const a = t * Math.PI * 2 * 7;
    return out.set(Math.cos(a) * 0.14, t * this.height, Math.sin(a) * 0.14);
  }
}
export const spring = (height: number) => new TubeGeometry(new Helix(height), 150, 0.026, 7);
