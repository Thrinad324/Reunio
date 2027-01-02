// A real human figure (MakeHuman body, skin, hair) that can walk, stop, bow, turn and sit.
// Everything is worked out from the numbers given to set(), so any frame can be drawn on its own.
// Faces +z. Index 0 is the person's left side (+x), 1 the right.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const E = (x, y, z, o = 'YXZ') => Q().setFromEuler(new THREE.Euler(x, y, z, o));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const mod1 = (x) => x - Math.floor(x);

export async function loadPeople(base, names) {
  const loader = new GLTFLoader();
  return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await loader.loadAsync(`${base}/${n}.glb`)])));
}

// ---- cloth patterns
function weave(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); paint(g, w, h);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < w * 1.5; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},.035)`; if (i % 2) g.fillRect(r() * w, 0, 1, h); else g.fillRect(0, r() * h, w, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; return t;
}
const GOLD = '#d8a437';
/** A band of cloth border: coloured stripe edged with gold and a row of small motifs. */
function border(g, x, y, w, h, color, along) {
  g.fillStyle = color; g.fillRect(x, y, w, h); g.fillStyle = GOLD;
  const t = (along === 'x' ? h : w);
  const line = (k, s) => (along === 'x' ? g.fillRect(x, y + k * h, w, s * h) : g.fillRect(x + k * w, y, s * w, h));
  line(0, 0.08); line(0.92, 0.08); line(0.16, 0.03); line(0.81, 0.03);
  for (let i = 0, n = Math.round((along === 'x' ? w : h) / (t * 0.62)); i < n; i++) {
    const u = (i + 0.5) / n, cx = along === 'x' ? x + u * w : x + w / 2, cy = along === 'x' ? y + h / 2 : y + u * h;
    g.beginPath(); g.moveTo(cx, cy - t * 0.2); g.lineTo(cx + t * 0.2, cy); g.lineTo(cx, cy + t * 0.2); g.lineTo(cx - t * 0.2, cy); g.fill();
  }
}
const fabric = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.78, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color('#fff0d8'), ...o });
const metal = new THREE.MeshStandardMaterial({ color: '#e0a83c', metalness: 0.9, roughness: 0.28 });
const bead = new THREE.MeshStandardMaterial({ color: '#4e2012', roughness: 0.6 });
const petal = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.7 });

/** Rotation taking the rest pair (direction, bend side) to a new pair. */
function frame(d0, b0, d1, b1) {
  const basis = (d, b) => { const x = d.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)); };
  return Q().setFromRotationMatrix(basis(d1, b1).multiply(basis(d0, b0).transpose()));
}

const SIDE = ['l', 'r'], ANG = 72;
const NS = Array.from({ length: ANG }, (_, i) => { const a = -Math.PI / 2 + (i / ANG) * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; }); // starts at the back

export class Human {
  /** look: { lower, border, upper, drape: 'shawl'|'saree'|null, blouse, mark: 'tripundra'|'bindi', beads, thread, flowers, seated, scale } */
  constructor(gltf, look = {}) {
    this.look = look;
    this.g = new THREE.Group();
    this.inner = new THREE.Group(); this.inner.scale.setScalar(look.scale ?? 1.07); this.g.add(this.inner);
    // A copy, so the loaded file stays as it was and the world can be built from it again.
    const scene = clone(gltf.scene); scene.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (o.name === 'body') o.geometry = o.geometry.clone(); } });
    this.inner.add(scene); scene.updateMatrixWorld(true);
    this.bone = {}; this.rest = {}; this.off = {}; this.mesh = {};
    scene.traverse((o) => {
      if (o.isBone) { this.bone[o.name] = o; this.off[o.name] = o.position.clone(); if (o.quaternion.angleTo(Q()) > 1e-3) throw new Error(`bone ${o.name} is not upright at rest`); }
      if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.mesh[o.name] = o; }
    });
    for (const n in this.bone) { let p = V(); for (let b = this.bone[n]; b?.isBone; b = b.parent) p.add(b.position); this.rest[n] = p; }
    this.W = {}; this.P = {};
    const r = this.rest, sub = (a, b) => r[a].clone().sub(r[b]);
    this.limb = SIDE.map((s) => ({
      th: sub(`calf_${s}`, `thigh_${s}`), ca: sub(`foot_${s}`, `calf_${s}`), ft: sub(`ball_${s}`, `foot_${s}`),
      up: sub(`lowerarm_${s}`, `upperarm_${s}`), lo: sub(`hand_${s}`, `lowerarm_${s}`), ha: sub(`middle_01_${s}`, `hand_${s}`),
    }));
    this.ankle = r.foot_l.y; this.hipY = r.thigh_l.y; this.hipX = r.thigh_l.x;
    this.surface();
    this.materials();
    if (look.seated) this.mesh.shorts.visible = true; else { this.mesh.shorts.visible = false; this.makeSkirt(); }
    if (look.drape === 'shawl') this.shawl(); if (look.drape === 'saree') this.saree();
    this.jewels();
    this.inner.traverse((o) => { if (o.material) o.material.envMapIntensity = /eyes/.test(o.name) ? 1.8 : 1.7; }); // lifts faces out of the dusk
    this.set({});
  }

  // ---- materials and painted marks
  materials() {
    const { look, mesh } = this;
    for (const [n, m] of Object.entries(mesh)) {
      const o = m.material;
      if (n === 'body') {
        const img = o.map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0); this.paint(g, c.width, c.height);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
        m.material = new THREE.MeshPhysicalMaterial({ map: t, bumpMap: t, bumpScale: 1.1, roughness: 0.56, sheen: 0.25, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ff9a6a') });
      } else if (n === 'eyes') { o.roughness = 0.12; o.envMapIntensity = 1.3; } else if (/hair|short0|long0|pony|braid|beard|moustache|brow|lash/.test(n)) {
        o.side = THREE.DoubleSide; o.alphaTest = /beard|moustache|lash|brow/.test(n) ? 0.32 : 0.42; o.transparent = false; o.roughness = 0.55; o.metalness = 0;
        if (o.map && look.bun && /long/.test(n)) { // white hair stays white to its ends
          const im = o.map.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) a[i + k] = 120 + a[i + k] * 0.4;
          g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; o.map = t; }
        if (o.map) o.map.anisotropy = 8;
      } else if (/pants|shorts/.test(n)) { mesh.shorts = m; m.material = fabric({ color: look.lower, bumpMap: o.map, bumpScale: 2 }); } else if (/shirt/.test(n)) m.material = fabric({ color: look.blouse, bumpMap: o.map, bumpScale: 1.2, roughness: 0.6 });
    }
  }
  /** Sacred ash, kumkum and bindi are painted into the skin, at the spot a ray from outside finds. */
  paint(g, w, h) {
    const at = (x, y, z = 1) => { const q = this.cast(V(x, y, z), V(0, 0, -1)); return q && [q.uv.x * w, q.uv.y * h]; };
    const eye = this.rest.eye_l, line = (pts, width, color) => { g.strokeStyle = color; g.lineWidth = width * w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.filter(Boolean).forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); };
    const dot = (p, size, color) => { if (!p) return; g.fillStyle = color; g.beginPath(); g.arc(...p, size * w, 0, 7); g.fill(); };
    if (this.look.mark === 'tripundra') {
      for (let i = 0; i < 3; i++) line(Array.from({ length: 13 }, (_, k) => { const x = (k / 12 - 0.5) * 0.062; return at(x, eye.y + 0.038 + i * 0.0095 - x * x * 3); }), 0.0026, 'rgba(244,240,230,.9)');
      dot(at(0, eye.y + 0.0475), 0.0034, '#b3151b');
    }
    if (this.look.mark === 'bindi') dot(at(0, eye.y + 0.02), 0.0027, '#b3101c');
  }

  // ---- the resting body as a surface to lay cloth and marks on
  surface() {
    const keep = /spine|pelvis|clavicle|neck|head|thigh/, tris = [];
    this.skin = [];
    for (const [n, m] of Object.entries(this.mesh)) {
      if (!/body|shirt|shorts|pants/.test(n)) continue;
      const a = m.geometry.attributes, ix = m.geometry.index, names = m.skeleton.bones.map((b) => b.name), ok = new Uint8Array(a.position.count);
      const start = this.skin.length;
      for (let i = 0; i < a.position.count; i++) {
        let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = a.skinWeight.getComponent(i, k); if (w > bw) { bw = w; best = a.skinIndex.getComponent(i, k); } }
        ok[i] = keep.test(names[best]) ? 1 : 0;
        this.skin.push({ p: V().fromBufferAttribute(a.position, i), bone: names[best], j: [0, 1, 2, 3].map((k) => names[a.skinIndex.getComponent(i, k)]), w: [0, 1, 2, 3].map((k) => a.skinWeight.getComponent(i, k)), ok: ok[i], body: n === 'body' });
      }
      for (let i = 0; i < ix.count; i += 3) { const q = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (q.every((k) => ok[k])) tris.push([q.every((k) => this.skin[start + k].p.y > this.rest.neck_01.y + 0.035), ...q.map((k) => this.skin[start + k].p), ...q.map((k) => (n === 'body' ? new THREE.Vector2().fromBufferAttribute(a.uv, k) : null))]); }
    }
    this.tris = tris.map(([head, a, b, c, ...uv]) => ({ head, a, b, c, uv, lo: V(Math.min(a.x, b.x, c.x), Math.min(a.y, b.y, c.y), Math.min(a.z, b.z, c.z)), hi: V(Math.max(a.x, b.x, c.x), Math.max(a.y, b.y, c.y), Math.max(a.z, b.z, c.z)) }));
  }
  cast(from, dir, trunk = false) {
    const ray = new THREE.Ray(from, dir.clone().normalize()), hit = V(), end = ray.at(1.2, V()); let best = null, bd = 1e9;
    const lo = from.clone().min(end), hi = from.clone().max(end);
    for (const t of this.tris) {
      if (trunk && t.head) continue;
      if (t.hi.x < lo.x || t.lo.x > hi.x || t.hi.y < lo.y || t.lo.y > hi.y || t.hi.z < lo.z || t.lo.z > hi.z) continue;
      if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) { const d = hit.distanceTo(from); if (d < bd) { bd = d; best = { t, p: hit.clone() }; } }
    }
    if (!best) return null;
    const { a, b, c, uv } = best.t;
    if (uv[0]) best.uv = THREE.Triangle.getInterpolation(best.p, a, b, c, ...uv, new THREE.Vector2());
    return best;
  }
  /** The skin point seen from outside along the line to the middle of the body. */
  wrap(p, off) {
    const top = this.rest.upperarm_l.y - 0.1, core = V(p.x * 0.45, Math.min(p.y, top), -0.01), dir = p.clone().sub(core).normalize();
    const hit = this.cast(core.clone().addScaledVector(dir, 0.55), dir.clone().negate(), true);
    return hit ? hit.p.addScaledVector(dir, off) : p;
  }
  weights(points) {
    const torso = this.skin.filter((s) => s.ok), bones = this.mesh.body.skeleton.bones.map((b) => b.name), J = [], W = [];
    for (const p of points) {
      let best = torso[0], d = 1e9; for (const s of torso) { const q = s.p.distanceToSquared(p); if (q < d) { d = q; best = s; } }
      const m = new Map(); best.j.forEach((n, k) => { const to = /arm|hand/.test(n) ? 'spine_03' : /thigh|calf/.test(n) ? 'pelvis' : n; m.set(to, (m.get(to) ?? 0) + best.w[k]); });
      const list = [...m].slice(0, 4); while (list.length < 4) list.push(['pelvis', 0]);
      const sum = list.reduce((a, [, w]) => a + w, 0); J.push(...list.map(([n]) => bones.indexOf(n))); W.push(...list.map(([, w]) => w / sum));
    }
    return { J, W };
  }
  skinned(geometry, material) {
    const p = geometry.attributes.position, pts = Array.from({ length: p.count }, (_, i) => V().fromBufferAttribute(p, i)), { J, W } = this.weights(pts);
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
    const m = new THREE.SkinnedMesh(geometry, material); m.bind(this.mesh.body.skeleton, this.mesh.body.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    this.mesh.body.parent.add(m); return m;
  }
  /** A length of cloth between two edges, laid on the body and gathered into folds. */
  drape(A, B, { nu = 22, nv = 64, folds = 5, depth = 0.008, off = 0.012, map, free = () => 0 }) {
    const a = new THREE.CatmullRomCurve3(A.map((p) => V(...p))), b = new THREE.CatmullRomCurve3(B.map((p) => V(...p)));
    let grid = [];
    for (let j = 0; j <= nv; j++) { const row = [], pa = a.getPoint(j / nv), pb = b.getPoint(j / nv); for (let i = 0; i <= nu; i++) { const p = pa.clone().lerp(pb, i / nu), f = free(j / nv); row.push(f >= 1 ? p : this.wrap(p, off).lerp(p, f)); } grid.push(row); }
    for (let k = 0; k < 5; k++) grid = grid.map((row, j) => row.map((p, i) => { const q = p.clone().multiplyScalar(2); let n = 2; for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const o = grid[y]?.[x]; if (o) { q.add(o); n++; } } return q.divideScalar(n); }));
    const P = [], U = [], I = [], flat = new THREE.BufferGeometry();
    grid.forEach((row, j) => row.forEach((p, i) => { P.push(p.x, p.y, p.z); U.push(i / nu, 1 - j / nv); if (i < nu && j < nv) { const k = j * (nu + 1) + i; I.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); } }));
    flat.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); flat.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); flat.setIndex(I); flat.computeVertexNormals();
    const pos = flat.attributes.position, nor = flat.attributes.normal, n = V(), mid = V();
    for (let i = 0; i < pos.count; i++) {
      const u = (i % (nu + 1)) / nu, v = Math.floor(i / (nu + 1)) / nv; n.fromBufferAttribute(nor, i); mid.fromBufferAttribute(pos, i);
      if (n.dot(V(mid.x, mid.y > this.rest.upperarm_l.y ? 0.1 : 0, mid.z)) < 0) n.negate();
      const d = depth * (1 + Math.sin(u * folds * 2 * Math.PI + Math.sin(v * 5) * 0.8)) * (0.6 + 0.4 * Math.sin(v * 9 + u * 3));
      pos.setXYZ(i, mid.x + n.x * d, mid.y + n.y * d, mid.z + n.z * d);
    }
    flat.computeVertexNormals();
    return this.skinned(flat, fabric({ map }));
  }
  shawl() {
    const { upper, border: edge } = this.look, r = this.rest, top = r.neck_01.y + 0.01, sh = r.upperarm_l.y + 0.09, low = this.waistY ?? r.pelvis.y + 0.06, x0 = 0.07, x1 = r.upperarm_l.x - 0.015;
    const map = weave(256, 1024, (g, w, h) => { g.fillStyle = upper; g.fillRect(0, 0, w, h); border(g, 0, 0, w * 0.13, h, edge, 'y'); border(g, w * 0.87, 0, w * 0.13, h, edge, 'y'); border(g, 0, 0, w, h * 0.05, edge, 'x'); border(g, 0, h * 0.95, w, h * 0.05, edge, 'x'); });
    const path = (x, k) => [[x * 0.9, low - 0.015, 0.2], [x, low + 0.1, 0.2], [x, lerp(low, sh, 0.62), 0.2], [x, sh - 0.05, 0.16], [x, lerp(top, sh, k) + 0.06, 0.03], [x, lerp(top, sh, k) + 0.05, -0.06], [x, sh - 0.07, -0.2], [x, lerp(low, sh, 0.5), -0.22], [x * 0.95, low - 0.04, -0.2]];
    this.drape(path(x0, 0.2), path(x1, 1), { folds: 4, depth: 0.006, off: 0.012, map });
  }
  saree() {
    const { upper, border: edge } = this.look, r = this.rest, sh = r.upperarm_l.y + 0.08, low = this.waistY ?? r.pelvis.y + 0.06;
    const map = weave(512, 1024, (g, w, h) => { g.fillStyle = upper; g.fillRect(0, 0, w, h); border(g, 0, 0, w * 0.13, h, edge, 'y'); border(g, w * 0.87, 0, w * 0.13, h, edge, 'y'); for (let i = 0; i < 4; i++) border(g, 0, h * (0.86 + i * 0.035), w, h * 0.03, edge, 'x'); g.fillStyle = GOLD; for (let y = 0; y < 26; y++) for (let x = 0; x < 6; x++) { g.beginPath(); g.arc(w * (0.2 + x * 0.12 + (y % 2) * 0.06), h * (0.02 + y * 0.032), 4, 0, 7); g.fill(); } });
    // from the right hip, across the chest, over the left shoulder and down the back
    const A = [[-0.2, low - 0.02, -0.12], [-0.24, low + 0.05, 0.06], [-0.1, low + 0.16, 0.2], [0.0, sh - 0.16, 0.2], [0.055, sh - 0.03, 0.15], [0.062, sh + 0.06, 0.02], [0.05, sh - 0.02, -0.13], [0.03, low + 0.2, -0.2], [0.03, low - 0.05, -0.23], [0.03, low - 0.4, -0.25]];
    const B = [[-0.2, low - 0.1, -0.12], [-0.24, low - 0.08, 0.06], [0.06, low - 0.05, 0.22], [0.15, lerp(low, sh, 0.5), 0.17], [0.15, sh - 0.07, 0.12], [0.15, sh + 0.05, 0.0], [0.16, sh - 0.06, -0.12], [0.2, low + 0.2, -0.14], [0.21, low - 0.05, -0.18], [0.21, low - 0.4, -0.2]];
    this.drape(A, B, { nu: 28, nv: 90, folds: 6, depth: 0.006, off: 0.013, map, free: (v) => smooth((v - 0.72) / 0.12) });
  }

  // ---- lower garment: rings of cloth drawn round the pelvis and both legs, hanging from the widest point above
  makeSkirt() {
    const { look, rest: r } = this, short = this.mesh.shorts.geometry.attributes.position;
    let top = 0; for (let i = 0; i < short.count; i++) top = Math.max(top, short.getY(i));
    this.waistY = top + (look.drape === 'saree' ? 0.0 : 0.015);
    this.crotch = this.hipY - 0.1;
    const slab = (y) => { const pts = this.skin.filter((s) => s.ok && Math.abs(s.p.y - y) < 0.022).map((s) => s.p); return NS.map(([x, z]) => pts.reduce((m, p) => Math.max(m, p.x * x + p.z * z), 0.05) + 0.008); };
    this.pelvisRings = Array.from({ length: 7 }, (_, i) => slab(lerp(this.waistY - 0.01, this.crotch, i / 6)));
    // leg thickness along its length
    const legs = this.skin.filter((s) => s.body && /_l$/.test(s.bone) && /thigh|calf|foot/.test(s.bone)), L1 = this.limb[0].th.length(), L2 = this.limb[0].ca.length();
    this.legR = Array.from({ length: 17 }, (_, i) => {
      const d = (i / 16) * (L1 + L2), c = d < L1 ? r.thigh_l.clone().addScaledVector(this.limb[0].th, d / L1) : r.calf_l.clone().addScaledVector(this.limb[0].ca, (d - L1) / L2);
      const near = legs.filter((s) => Math.abs(s.p.y - c.y) < 0.03).map((s) => Math.hypot(s.p.x - c.x, s.p.z - c.z)).sort((a, b) => a - b);
      return (near[Math.floor(near.length * 0.9)] ?? 0.07) + 0.014;
    });
    const from = Math.ceil((0.16 / (L1 + L2)) * 16); for (let i = 0; i < from; i++) this.legR[i] = this.legR[from];
    for (let n = 0; n < 2; n++) this.legR = this.legR.map((v, i, a) => (a[Math.max(0, i - 1)] + 2 * v + a[Math.min(16, i + 1)]) / 4);
    const nu = (this.nu = 168), nv = (this.nv = 30), P = new Float32Array((nu + 1) * (nv + 1) * 3), U = [], I = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { U.push(i / nu, 1 - j / nv); if (i < nu && j < nv) { const k = j * (nu + 1) + i; I.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const fem = look.drape === 'saree';
    const map = weave(2048, 1024, (c, w, h) => {
      c.fillStyle = look.lower; c.fillRect(0, 0, w, h);
      if (fem) { c.fillStyle = GOLD; for (let y = 0; y < 15; y++) for (let x = 0; x < 48; x++) { c.beginPath(); c.arc(w * (x + (y % 2) / 2) / 48, h * (0.05 + y * 0.055), 4, 0, 7); c.fill(); } }
      border(c, 0, h * (fem ? 0.87 : 0.93), w, h * (fem ? 0.125 : 0.065), look.border, 'x');
      if (!fem) { c.save(); border(c, w * 0.49, 0, w * 0.028, h * 0.99, look.border, 'y'); c.restore(); }
    });
    // Skin that the cloth always covers is left out, so it can never show through.
    const body = this.mesh.body.geometry, ix = body.index, keep = [], hid = (i) => /thigh|calf/.test(this.skin[i].bone) && this.skin[i].p.y > this.ankle + 0.2;
    for (let i = 0; i < ix.count; i += 3) { const q = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!q.every(hid)) keep.push(...q); }
    body.setIndex(keep);
    this.skirt = new THREE.Mesh(g, fabric({ map })); this.skirt.castShadow = this.skirt.receiveShadow = true; this.skirt.frustumCulled = false; this.inner.add(this.skirt);
  }
  hang() {
    const { nu, nv, P: J, W, limb } = this, L1 = limb[0].th.length(), L2 = limb[0].ca.length(), len = this.waistY - (this.look.drape === 'saree' ? 0.055 : 0.1), ds = len / nv, fem = this.look.drape === 'saree';
    const pel = J.pelvis, lean = V(0, -1, 0).applyQuaternion(W.pelvis), out = this.skirt.geometry.attributes.position, C = V(), rows = (this.rows ??= Array.from({ length: nv + 1 }, () => new Float32Array(ANG)));
    const waist = V(0, this.waistY - this.rest.pelvis.y, 0).applyQuaternion(W.pelvis).add(pel), hipDrop = this.waistY - this.hipY, pelDepth = this.waistY - this.crotch;
    const ring = new Float32Array((nu + 1) * 2), last = new Float32Array((nu + 1) * 2), ys = new Float32Array(nu + 1);
    const px = new Float32Array(ANG + 1), pz = new Float32Array(ANG + 1), acc = new Float32Array(ANG + 1), yaw = Math.atan2(V(0, 0, 1).applyQuaternion(W.pelvis).x, V(0, 0, 1).applyQuaternion(W.pelvis).z);
    for (let j = 0; j <= nv; j++) {
      const s = j * ds, H = rows[j].fill(-1);
      if (s < pelDepth + 0.06) {
        const q = clamp(s / pelDepth) * 6, a = Math.min(5, Math.floor(q)), f = q - a; C.copy(waist).addScaledVector(lean, Math.min(s, pelDepth));
        const turn = Math.round((yaw / (2 * Math.PI)) * ANG);
        for (let i = 0; i < ANG; i++) { const k = (i + turn + ANG) % ANG; H[i] = lerp(this.pelvisRings[a][k], this.pelvisRings[a + 1][k], f) + C.x * NS[i][0] + C.z * NS[i][1]; }
      }
      const d = s - hipDrop;
      if (d > 0.05) for (const k of [0, 1]) {
        const sd = SIDE[k], q = clamp(d / (L1 + L2)) * 16, a = Math.min(15, Math.floor(q)), rad = lerp(this.legR[a], this.legR[a + 1], q - a) - 0.05 * (1 - smooth((d - 0.05) / 0.14));
        if (d < L1) C.copy(J[`thigh_${sd}`]).lerp(J[`calf_${sd}`], d / L1); else C.copy(J[`calf_${sd}`]).lerp(J[`foot_${sd}`], clamp((d - L1) / L2));
        for (let i = 0; i < ANG; i++) H[i] = Math.max(H[i], C.x * NS[i][0] + C.z * NS[i][1] + rad);
      }
      if (j) for (let i = 0; i < ANG; i++) H[i] = Math.max(H[i], rows[j - 1][i] - ds * (fem ? 0.16 : 0.12));
      for (let n = 0; n < 2; n++) { const a = H[ANG - 1], b = H[0]; let p = a; for (let i = 0; i < ANG; i++) { const c = H[i], nx = i < ANG - 1 ? H[i + 1] : b; H[i] = Math.max(c, (p + 2 * c + nx) / 4); p = c; } }
    }
    // Cloth spans hollows between hip, knee and heel in a smooth line; it only ever moves outward from the body.
    for (let n = 0; n < 14; n++) for (let i = 0; i < ANG; i++) { let p = rows[0][i]; for (let j = 1; j < nv; j++) { const c = rows[j][i]; rows[j][i] = Math.max(c, (p + rows[j + 1][i]) / 2); p = c; } }
    for (let n = 0; n < 3; n++) for (let i = 0; i < ANG; i++) { let p = rows[0][i]; for (let j = 1; j < nv; j++) { const c = rows[j][i]; rows[j][i] = (p + 2 * c + rows[j + 1][i]) / 4 + 0.0006; p = c; } }
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, H = rows[j];
      for (let i = 0; i < ANG; i++) { const t = (H[(i + 1) % ANG] - H[(i + ANG - 1) % ANG]) / (4 * Math.PI / ANG), [x, z] = NS[i]; px[i] = H[i] * x - t * z; pz[i] = H[i] * z + t * x; }
      px[ANG] = px[0]; pz[ANG] = pz[0]; acc[0] = 0; for (let i = 1; i <= ANG; i++) acc[i] = acc[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]);
      let k = 0; const total = acc[ANG];
      for (let i = 0; i <= nu; i++) { const a = (i / nu) * total; while (k < ANG - 1 && acc[k + 1] < a) k++; const f = clamp((a - acc[k]) / (acc[k + 1] - acc[k] || 1)); ring[i * 2] = lerp(px[k], px[k + 1], f); ring[i * 2 + 1] = lerp(pz[k], pz[k + 1], f); }
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, x = ring[i * 2], z = ring[i * 2 + 1];
        if (!j) ys[i] = waist.y; else { const g = Math.hypot(x - last[i * 2], z - last[i * 2 + 1]); ys[i] -= Math.sqrt(Math.max(ds * ds * 0.2, ds * ds - g * g)); }
        const p = (i || nu) - 1, n = (i % nu) + 1, tx = ring[n * 2] - ring[p * 2], tz = ring[n * 2 + 1] - ring[p * 2 + 1], tl = Math.hypot(tx, tz) || 1;
        // folds: soft all round, and a bundle of tight pleats in front
        const fr = Math.exp(-(((u - 0.5) / 0.055) ** 2)), grow = 0.15 + 0.85 * smooth(v * 1.3);
        const soft = Math.sin(u * 2 * Math.PI * 17 + Math.sin(u * 23) * 1.3 + v * 0.8) * 0.6 + Math.sin(u * 2 * Math.PI * 7 + 1 + v * 1.5) * 0.7;
        const dsp = grow * ((1 - fr) * 0.0085 * (soft + 1) + fr * 0.011 * (1.4 + Math.sin((u - 0.5) * 2 * Math.PI * 58))) + 0.006 * Math.exp(-(((v - 0.015) / 0.02) ** 2));
        out.setXYZ(j * (nu + 1) + i, x + (tz / tl) * dsp, ys[i], z - (tx / tl) * dsp);
        last[i * 2] = x; last[i * 2 + 1] = z;
      }
    }
    out.needsUpdate = true; this.skirt.geometry.computeVertexNormals();
    const nor = this.skirt.geometry.attributes.normal; // close the seam at the back
    for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b), l = Math.hypot(x, y, z) || 1; nor.setXYZ(a, x / l, y / l, z / l); nor.setXYZ(b, x / l, y / l, z / l); }
  }

  // ---- ornaments, each fixed to the bone it moves with
  jewels() {
    const { look, rest: r } = this, pin = (mesh, bone, p) => { mesh.castShadow = true; mesh.position.copy(p).sub(r[bone]); this.bone[bone].add(mesh); return mesh; };
    const loop = (drop, wide, n = 60) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, f = (1 + Math.cos(a)) / 2; return this.wrap(V(Math.sin(a) * wide, r.neck_01.y + 0.005 - drop * f ** 1.3, 0.02 + Math.cos(a) * 0.12), 0.007 + (look.drape ? 0.019 : 0) * smooth((Math.sin(a) * wide - 0.03) / 0.035)); });
    const sm = (pts) => pts.map((p, i) => p.clone().multiplyScalar(2).add(pts.at(i - 1)).add(pts[(i + 1) % pts.length]).divideScalar(4));
    const beads = (pts, size, mat) => pts.forEach((p) => pin(new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), mat), 'spine_03', p));
    if (look.beads) { const c = new THREE.CatmullRomCurve3(sm(sm(loop(0.2, 0.085))), true); beads(c.getSpacedPoints(54).slice(0, -1), 0.0075, bead); }
    if (look.chain) { const c = new THREE.CatmullRomCurve3(sm(loop(0.1, 0.075)), true); this.skinned(new THREE.TubeGeometry(c, 90, 0.0032, 6, true), metal); }
    if (look.thread) {
      const a = this.waistY ?? r.pelvis.y + 0.08, pts = [[0.07, r.neck_01.y + 0.02, 0.0], [0.07, r.upperarm_l.y - 0.03, 0.15], [-0.02, lerp(a, r.neck_01.y, 0.5), 0.2], [-0.13, a + 0.06, 0.1], [-0.15, a + 0.04, -0.05], [-0.05, lerp(a, r.neck_01.y, 0.4), -0.2], [0.06, r.upperarm_l.y - 0.02, -0.15]];
      const c = new THREE.CatmullRomCurve3(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), true).getSpacedPoints(60).slice(0, -1).map((p) => this.wrap(p, 0.004)), true);
      this.skinned(new THREE.TubeGeometry(c, 160, 0.0022, 5, true), petal);
    }
    const head = this.skin.filter((s) => s.body && s.bone === 'head');
    SIDE.forEach((s, k) => {
      const sg = k ? -1 : 1, wide = Math.max(...head.map((q) => q.p.x * sg)), ear = head.filter((q) => q.p.x * sg > wide - 0.018).sort((a, b) => a.p.y - b.p.y)[0].p;
      pin(new THREE.Mesh(new THREE.SphereGeometry(look.drape === 'saree' ? 0.0075 : 0.005, 12, 9), metal), 'head', ear.clone().add(V(0.002 * sg, 0.003, 0.003)));
      if (look.drape === 'saree') pin(new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.018, 14), metal), 'head', ear.clone().add(V(0.002 * sg, -0.016, 0.003)));
      const fore = r[`hand_${s}`].clone().sub(r[`lowerarm_${s}`]), n = look.drape === 'saree' ? 6 : look.beads ? 1 : 0;
      for (let i = 0; i < n; i++) { const m = pin(new THREE.Mesh(new THREE.TorusGeometry(0.0315 + i * 0.0006, 0.0026, 7, 28), i % 3 === 1 ? new THREE.MeshStandardMaterial({ color: '#a3182a', roughness: 0.25 }) : metal), `lowerarm_${s}`, r[`lowerarm_${s}`].clone().addScaledVector(fore, 0.93 - i * 0.03)); m.quaternion.setFromUnitVectors(V(0, 0, 1), fore.clone().normalize()); m.scale.set(1, 1.0, 1); }
    });
    if (look.flowers) {
      const hair = Object.entries(this.mesh).find(([n]) => /pony|braid|long|short0/.test(n))?.[1].geometry.attributes.position, pts = []; for (let i = 0; i < hair.count; i++) pts.push(V().fromBufferAttribute(hair, i));
      const y = r.eye_l.y + 0.005;
      for (let row = 0; row < 3; row++) for (let i = 0; i < 17; i++) {
        const a = Math.PI + (i / 16 - 0.5) * 1.9, d = V(Math.sin(a), 0, Math.cos(a)), yy = y + row * 0.011 - Math.cos((i / 16 - 0.5) * 3) * 0.02;
        const at = pts.filter((p) => Math.abs(p.y - yy) < 0.02 && Math.abs(Math.atan2(p.x, p.z) - Math.atan2(d.x, d.z)) < 0.16).reduce((m, p) => Math.max(m, p.x * d.x + p.z * d.z), 0);
        if (at) pin(new THREE.Mesh(new THREE.IcosahedronGeometry(0.0078, 1), petal), 'head', V(d.x * (at + 0.003), yy + Math.sin(i * 9) * 0.002, d.z * (at + 0.003)));
      }
    }
    if (look.bun) { const top = Math.max(...head.map((q) => q.p.y)), hair = new THREE.MeshStandardMaterial({ color: look.bun, roughness: 0.75 }); const b = pin(new THREE.Mesh(new THREE.SphereGeometry(0.042, 36, 24), hair), 'head', V(0, top + 0.03, -0.045)); const a = b.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), f = 1 + 0.07 * Math.sin(Math.atan2(x, z) * 11 + y * 70); a.setXYZ(i, x * f * 1.12, y * 0.92, z * f * 1.12); } b.geometry.computeVertexNormals(); const ring = pin(new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.006, 8, 24), bead), 'head', V(0, top + 0.006, -0.045)); ring.rotation.x = Math.PI / 2; }
  }

  // ---- posing
  put(name, local) { const b = this.bone[name], p = b.parent?.name; this.W[name] = this.W[p] ? this.W[p].clone().multiply(local) : local.clone(); this.P[name] = this.W[p] ? this.off[name].clone().applyQuaternion(this.W[p]).add(this.P[p]) : this.off[name].clone(); }
  world(name, w) { const p = this.bone[name].parent.name; this.P[name] = this.off[name].clone().applyQuaternion(this.W[p]).add(this.P[p]); this.W[name] = w; }
  /** Two-bone reach. Returns the two directions. */
  bend(from, to, l1, l2, pole) {
    const d = to.clone().sub(from); let l = d.length(); const m = (l1 + l2) * 0.9985; if (l > m) { d.multiplyScalar(m / l); l = m; }
    const n = d.clone().normalize(), p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(), ca = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1);
    const a = n.clone().multiplyScalar(ca * l1).addScaledVector(p, Math.sqrt(1 - ca * ca) * l1); return [a.clone().normalize(), d.sub(a).normalize(), p];
  }
  leg(k, ankle, foot, pole, toe = 0) {
    const s = SIDE[k], L = this.limb[k], hip = this.off[`thigh_${s}`].clone().applyQuaternion(this.W.pelvis).add(this.P.pelvis);
    const [a, b, p] = this.bend(hip, ankle, L.th.length(), L.ca.length(), pole), back = p.clone().negate();
    this.world(`thigh_${s}`, frame(L.th, V(0, 0, -1), a, back)); this.world(`calf_${s}`, frame(L.ca, V(0, 0, -1), b, back));
    this.world(`foot_${s}`, foot); this.put(`ball_${s}`, E(toe, 0, 0));
  }
  arm(k, wrist, pole, dir, palm) {
    const s = SIDE[k], L = this.limb[k], from = this.off[`upperarm_${s}`].clone().applyQuaternion(this.W[`clavicle_${s}`]).add(this.P[`clavicle_${s}`]);
    const [a, b, p] = this.bend(from, wrist, L.up.length(), L.lo.length(), pole), fold = p.clone().negate();
    this.world(`upperarm_${s}`, frame(L.up, V(0, 0, 1), a, fold));
    let w = frame(L.lo, V(0, 0, 1), b, fold); const hand = frame(L.ha, V(0, -1, 0), dir, palm);
    // The forearm takes part of the wrist's roll, as the two bones in it do.
    const axis = L.lo.clone().normalize(), rel = w.clone().invert().multiply(hand), dot = rel.x * axis.x + rel.y * axis.y + rel.z * axis.z;
    let roll = 2 * Math.atan2(dot, rel.w); if (roll > Math.PI) roll -= 2 * Math.PI; if (roll < -Math.PI) roll += 2 * Math.PI;
    w = w.multiply(Q().setFromAxisAngle(axis, clamp(roll * 0.5, -1.1, 1.1))); this.world(`lowerarm_${s}`, w); this.world(`hand_${s}`, hand);
  }
  fingers(k, curl, thumb = 0, close = 1) {
    this.straight ??= SIDE.map((s, i) => Object.fromEntries(['index', 'middle', 'ring', 'pinky'].map((f) => { const d = this.off[`${f}_02_${s}`].clone().normalize(), m = this.limb[i].ha.clone().normalize(); m.y = d.y; return [f, Q().setFromUnitVectors(d, m.normalize())]; })));
    const open = (f) => Q().slerp(this.straight[k][f], close);
 const s = SIDE[k], sg = k ? 1 : -1; for (const f of ['index', 'middle', 'ring', 'pinky']) for (const j of [1, 2, 3]) { const c = typeof curl === 'number' ? curl : curl[f]; this.put(`${f}_0${j}_${s}`, j === 1 ? E(0, 0, sg * c * 0.8, 'XYZ').multiply(open(f)) : E(0, 0, sg * c, 'XYZ')); } for (const j of [1, 2, 3]) this.put(`thumb_0${j}_${s}`, E(0, sg * thumb * -0.5, 0, 'XYZ')); }

  /**
   * walk: { cycle, amp, stride, over? }: cycle counts strides, stride is ground covered per cycle, over(z) is ground height at a distance ahead, rise how far the body follows it.
   * step: 0..1 lifts the right foot forward and holds it. turn: 0..1 with turnBy radians: small steps round on the spot.
   * bow, look: [yaw, pitch, roll], arms: 'namaste' | 'down' | 'teach' | 'rest', face: { smile, blink, worry, talk, down }, t: seconds, for breath.
   */
  set({ walk, step = 0, turn, turnBy = Math.PI, bow = 0, look = [0, 0, 0], arms = 'namaste', gesture = 0, face = {}, t = 0 }) {
    const { rest: r, W, P } = this, amp = walk?.amp ?? 0, c = mod1(walk?.cycle ?? 0), T = 2 * Math.PI, seated = this.look.seated;
    const breath = Math.sin(t * 1.5 + this.hipX * 90), sway = Math.sin(t * 0.7) * (1 - amp);
    // pelvis: over the standing foot, lowest just after each heel strike
    const side = Math.sin(c * T - 0.35) * amp, bob = -Math.cos(c * 2 * T - 1.0) * amp, S = Math.min(1.3, walk?.stride ?? 1.1);
    const over = walk?.over, lift = walk?.rise ?? 0;
    this.W.Root = Q(); this.P.Root = this.off.Root.clone();
    const shift = V(side * 0.02 + step * 0.055 + sway * 0.004, bob * 0.016 - amp * (0.018 + 0.03 * S) - bow * 0.006 - step * 0.008 - 0.004 + lift, -bow * 0.1 - step * 0.03);
    if (seated) shift.set(sway * 0.003, -r.pelvis.y + 0.1, 0);
    W.pelvis = E(amp * 0.04 + bow * 0.5 + (seated ? -0.06 : 0), Math.cos(c * T) * 0.09 * amp, -side * 0.045 - step * 0.03, 'YXZ'); P.pelvis = r.pelvis.clone().add(shift);
    const back = Math.cos(c * T) * -0.05 * amp;
    this.put('spine_01', E(bow * 0.2 + (seated ? 0.05 : 0.01), back, side * 0.03, 'YXZ')); this.put('spine_02', E(bow * 0.22 - 0.01 + breath * 0.004, back, side * 0.02 + step * 0.03)); this.put('spine_03', E(bow * 0.16 + breath * 0.006, back, 0));
    this.put('neck_01', E(bow * 0.1 + look[1] * 0.4 + 0.02, look[0] * 0.4, look[2] * 0.4)); this.put('head', E(bow * 0.15 + look[1] * 0.6 - amp * 0.02, look[0] * 0.6 + Math.cos(c * T) * 0.05 * amp, look[2] * 0.6));
    for (const k of [0, 1]) this.put(`clavicle_${SIDE[k]}`, E(0, 0, (k ? 1 : -1) * (arms === 'down' ? 0.1 : 0.05) - breath * 0.004 * (k ? -1 : 1)));

    // ---- legs
    for (const k of [0, 1]) {
      const sg = k ? -1 : 1, L = this.limb[k];
      if (seated) {
        const hip = this.off[`thigh_${SIDE[k]}`].clone().applyQuaternion(W.pelvis).add(P.pelvis), d = V(sg * 0.77, -0.1, 0.63).normalize(), e = V(-sg * 0.95, k ? 0.02 : -0.05, k ? 0.02 : 0.3).normalize(), knee = hip.clone().addScaledVector(d, L.th.length());
        this.world(`thigh_${SIDE[k]}`, frame(L.th, V(0, 0, -1), d, e)); this.world(`calf_${SIDE[k]}`, frame(L.ca, V(0, 0, -1), e, d.clone().negate()));
        void knee; this.world(`foot_${SIDE[k]}`, frame(L.ft, V(0, 1, 0), e.clone().add(V(0, -0.15, 0.5)), V(sg * 0.25, 0.55, 0.7))); this.put(`ball_${SIDE[k]}`, Q()); continue;
      }
      const ph = mod1(c + k * 0.5), ST = 0.62, heel = L.ft.length(), x = sg * lerp(this.hipX * 0.95, this.hipX * 0.62, amp);
      const stance = (q) => S * (0.3 - q); // ground under the person slides back at walking pace
      let z, pitch, up = 0;
      if (ph < ST) { z = stance(ph); pitch = ph < 0.08 ? lerp(-0.3, 0, smooth(ph / 0.08)) : smooth((ph - 0.36) / (ST - 0.36)) ** 1.5 * 0.85; } else {
        const u = (ph - ST) / (1 - ST), a = stance(ST), b = stance(0), m = -S * (1 - ST), h = (w0, w1, w2, w3) => w0 * a + w1 * m + w2 * b + w3 * m;
        z = h(2 * u ** 3 - 3 * u * u + 1, u ** 3 - 2 * u * u + u, -2 * u ** 3 + 3 * u * u, u ** 3 - u * u); pitch = lerp(0.85, -0.3, smooth(u * 1.15)); up = Math.sin(Math.PI * u) ** 2 * 0.045;
      }
      z *= amp; pitch *= amp; up *= amp;
      // rolling over the ball of the foot, or the heel
      const ball = V(0, L.ft.y, L.ft.z), at = V(x, this.ankle, z + 0.0);
      if (pitch > 0) { const q = ball.clone().applyAxisAngle(V(1, 0, 0), pitch); at.y += ball.y - q.y; at.z += ball.z - q.z; } else { const h = V(0, -this.ankle, -0.045), q = h.clone().applyAxisAngle(V(1, 0, 0), pitch); at.y += h.y - q.y; at.z += h.z - q.z; }
      at.y += up; if (over) { const g = Math.max(over(at.z), over(at.z + heel) * 0.9); at.y += g * (ph < ST ? 1 : 1.25); }
      let yaw = sg * lerp(0.16, 0.1, amp);
      if (k === 1 && step) { at.y += step * 0.26; at.z += step * 0.42; pitch = Math.sin(step * Math.PI) * 0.5 + step * 0.12; }
      if (turn !== undefined && turn > 0 && turn < 1) {
        const n = 3, m = turn * n + (k ? 0 : 0.5), i = Math.floor(m), f = smooth(clamp((m - i) * 2)), fy = clamp((i + f - (k ? 0 : 0.5)) / n) * turnBy - turn * turnBy;
        at.applyAxisAngle(V(0, 1, 0), fy); yaw += fy; at.y += Math.sin(Math.PI * clamp((m - i) * 2)) * 0.045;
      }
      const foot = E(pitch, yaw, 0, 'YXZ'), pole = V(Math.sin(yaw) * 1.0 + sg * 0.05, 0, Math.cos(yaw));
      this.leg(k, at, foot, pole, pitch > 0 ? -pitch * 0.8 : 0);
    }

    // ---- arms
    const chest = (x, y, z) => V(x, y, z).applyQuaternion(W.spine_03).add(P.spine_03), dirs = (x, y, z) => V(x, y, z).normalize().applyQuaternion(W.spine_03), fem = this.look.drape === 'saree';
    for (const k of [0, 1]) {
      const sg = k ? -1 : 1, reach = this.limb[k].up.length() + this.limb[k].lo.length();
      if (arms === 'namaste') { this.arm(k, chest(sg * 0.0255, fem ? 0.06 : 0.07, fem ? 0.27 : 0.25), dirs(sg * 0.95, -0.6, -0.2), dirs(sg * 0.012, 1, 0.2), dirs(-sg, 0, 0)); this.fingers(k, 0.02, 0.2); } else if (arms === 'teach' && k === 1) {
        const g = gesture, wob = Math.sin(t * 2.3) * 0.02;
        this.arm(k, chest(-0.21, lerp(0.02, 0.17, g) + wob, lerp(0.3, 0.27, g)), dirs(-0.6, -1, -0.2), dirs(-0.1 + wob * 3, 1, 0.12), dirs(0.15, -0.1, 1)); this.fingers(k, { index: 0.62, middle: 0.12, ring: 0.16, pinky: 0.2 }, 0.9);
      } else if (arms === 'teach' || arms === 'rest') {
        const kn = P[`calf_${SIDE[k]}`]; this.arm(k, V(kn.x - sg * 0.07, kn.y + 0.085, kn.z - 0.04), dirs(sg * 0.9, -0.3, -0.5), V(sg * 0.45, -0.25, 0.85).normalize(), V(0, 1, 0.1)); this.fingers(k, 0.3, 0.3);
      } else { const q = Math.sin(c * T + (k ? Math.PI : 0)) * 0.3 * amp; this.arm(k, chest(sg * 0.24, -reach * 0.93, 0.04 + q * 0.5), dirs(sg * 0.4, 0, -1), dirs(-sg * 0.05, -1, 0.12), dirs(-sg, 0, 0.15)); this.fingers(k, 0.25, 0.3); }
    }
    for (const n in W) { const b = this.bone[n], p = b.parent?.name; b.quaternion.copy(W[p] && p !== n ? W[p].clone().invert().multiply(W[n]) : W[n]); }
    this.bone.pelvis.position.copy(P.pelvis).sub(P.Root);

    // ---- face
    const { smile = 0, blink = 0, worry = 0, talk = 0, down = 0, side: lookSide = 0 } = face;
    const m = { mouthSmileLeft: smile * 0.45, mouthSmileRight: smile * 0.42, cheekSquintLeft: smile * 0.3, cheekSquintRight: smile * 0.3, browInnerUp: (this.look.drape === 'saree' ? 0.34 : 0.1) + worry * 0.7, browOuterUpLeft: 0.15, browOuterUpRight: 0.15, mouthFrownLeft: worry * 0.35, mouthFrownRight: worry * 0.35,
      eyeBlinkLeft: clamp(Math.max(blink, down * 0.38)), eyeBlinkRight: clamp(Math.max(blink, down * 0.38)), eyeWideLeft: worry * 0.3 * (1 - blink), eyeWideRight: worry * 0.3 * (1 - blink),
      aa_02: talk * 0.34 * Math.max(0, Math.sin(t * 11 + Math.sin(t * 3.1) * 2)), ow_08: talk * 0.3 * Math.max(0, Math.sin(t * 7.3 + 1)), jawOpen: talk * 0.12 };
    for (const q of Object.values(this.mesh)) if (q.morphTargetDictionary) for (const n in m) { const i = q.morphTargetDictionary[n]; if (i !== undefined) q.morphTargetInfluences[i] = m[n]; }
    for (const n of ['eye_l', 'eye_r']) this.bone[n].quaternion.copy(E(down * 0.32, lookSide * 0.3 + Math.sin(t * 0.9) * 0.02, 0));
    if (this.skirt) this.hang();
  }
}
