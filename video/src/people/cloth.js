// The dhoti and the lower part of a saree, as real cloth: a closed tube of fabric, pleated at the front,
// held at the waist, pulled down by its weight and pushed out by the hips, thighs, calves and heels.
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const PLEATS = 7, PER = 8, FRONT = PLEATS * PER, REST = 56, N = FRONT + REST, ROWS = 34, SUB = 16, DT = 1 / 24 / SUB;
const TURN = 48, LEVELS = 16; // how finely the hips are measured

export class Cloth {
  /** skin: [{p, body, bone}] at rest. waist, len in the figure's own units. joints(k) gives [hip, knee, ankle, heel, ball]. */
  constructor({ skin, rest, waist, crotch, len, legs, full, slim = 1 }) {
    Object.assign(this, { rest, waist, crotch, len, legs });
    // ---- hips: distance from the axis to the skin, by height and direction
    this.hip = new Float32Array(LEVELS * TURN); this.low = crotch - 0.03; this.high = waist + 0.02;
    const pts = skin.filter((s) => s.body && /pelvis|spine|thigh/.test(s.bone) && s.p.y > this.low - 0.03 && s.p.y < this.high + 0.03).map((s) => [s.p.y, Math.atan2(s.p.x, s.p.z), Math.hypot(s.p.x, s.p.z)]);
    for (let l = 0; l < LEVELS; l++) {
      const y = lerp(this.low, this.high, l / (LEVELS - 1)), row = Array.from({ length: TURN }, (_, k) => { const a = (k / TURN) * 2 * Math.PI; return pts.reduce((m, [py, pa, pr]) => (Math.abs(py - y) < 0.022 && Math.cos(pa - a) > 0.985 ? Math.max(m, pr) : m), 0); });
      for (let n = 0; n < 4; n++) for (let k = 0; k < TURN; k++) if (!row[k]) row[k] = Math.max(row[(k + 1) % TURN], row[(k + TURN - 1) % TURN]) * 0.98;
      for (let k = 0; k < TURN; k++) this.hip[l * TURN + k] = (row[(k + TURN - 1) % TURN] + 2 * row[k] + row[(k + 1) % TURN]) / 4 + 0.006;
    }
    for (let l = 0; l < LEVELS; l++) for (let k = 0; k < TURN; k++) this.hip[l * TURN + k] *= lerp(slim, 1, clamp((l / (LEVELS - 1) - 0.1) / 0.9));
    // Cloth is tied snugly but does not cling: it leaves the waist in a straight line to the widest part below.
    for (let k = 0; k < TURN; k++) for (let l = LEVELS - 2; l > 0; l--) { const g = (q) => this.hip[q * TURN + k]; let m = g(l); for (let b = 0; b < l; b++) m = Math.max(m, lerp(g(b), g(LEVELS - 1), (l - b) / (LEVELS - 1 - b))); this.hip[l * TURN + k] = m; }
    const round = (y) => { let s = 0; for (let k = 0; k < TURN; k++) { const a = (k / TURN) * 2 * Math.PI, b = ((k + 1) / TURN) * 2 * Math.PI, p = this.radius(y, a), q = this.radius(y, b); s += Math.hypot(p * Math.sin(a) - q * Math.sin(b), p * Math.cos(a) - q * Math.cos(b)); } return s; };
    const top = round(waist), hips = Math.max(...Array.from({ length: 8 }, (_, i) => round(lerp(crotch + 0.02, waist, i / 7))));
    // ---- the cut: smooth at the sides and back, with spare width folded into the front
    const ds = (this.ds = len / ROWS), wide = new Float32Array((ROWS + 1) * N), front = 0.19;
    for (let j = 0; j <= ROWS; j++) {
      const v = j / ROWS, base = lerp(top, hips * 1.05, clamp((j * ds) / 0.16)), spare = lerp(0.1, full, clamp(v * 1.5)), f = front * (base / hips);
      for (let i = 0; i < N; i++) wide[j * N + i] = i < FRONT ? (f + spare) / FRONT : (base - f) / REST;
    }
    this.share = Float32Array.from({ length: N + 1 }, (_, i) => (i <= FRONT ? (i / FRONT) * front : front + ((i - FRONT) / REST) * (hips - front)) / hips); // place round the body
    const A = [], B = [], L = [], K = [], C = [], at = (i, j) => j * N + ((i + N) % N), link = (a, b, l, k, c) => { A.push(a); B.push(b); L.push(l); K.push(k); C.push(c); };
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i < N; i++) {
      const w = wide[j * N + i], w2 = wide[j * N + ((i + 1) % N)];
      if (j > 1) { link(at(i, j), at(i + 1, j), w, 0.9, 0.35); link(at(i, j), at(i + 2, j), w + w2, 0, i < FRONT ? 0.03 : 0.12); }
      if (j > 0) { link(at(i, j - 1), at(i, j), ds, 1, 0.5); const d = Math.hypot(ds, w); link(at(i, j - 1), at(i + 1, j), d, 0.3, 0.06); link(at(i + 1, j - 1), at(i, j), d, 0.3, 0.06); }
      if (j > 1) link(at(i, j - 2), at(i, j), 2 * ds, 0, 0.14);
    }
    this.A = Uint16Array.from(A); this.B = Uint16Array.from(B); this.L = Float32Array.from(L); this.K = Float32Array.from(K); this.C = Float32Array.from(C);
    this.x = new Float32Array((ROWS + 1) * N * 3); this.o = new Float32Array(this.x.length);
    // ---- the two held rows, in the pelvis' own frame
    this.held = new Float32Array(2 * N * 3);
    for (let j = 0; j < 2; j++) for (let i = 0; i < N; i++) { const [x, z, nx, nz] = this.around(this.share[i], waist - j * ds), out = i < FRONT ? this.zig(i) * 0.012 + 0.002 : 0.002; this.held.set([x + nx * out, waist - j * ds - rest.y, z + nz * out], (j * N + i) * 3); }
    // ---- what is drawn: the same cloth, twice as fine
    const nu = (this.nu = N * 2), nv = (this.nv = ROWS * 2), U = [], I = [], u = [0]; for (let i = 0; i < N; i++) u.push(u[i] + wide[ROWS * N + i]);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = i >> 1; U.push((i % 2 ? (u[k] + u[k + 1]) / 2 : u[k]) / u[N], 1 - j / nv); if (i < nu && j < nv) { const q = j * (nu + 1) + i; I.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); } }
    this.pleatEnd = u[FRONT] / u[N]; this.total = u[N];
    this.geometry = new THREE.BufferGeometry(); this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((nu + 1) * (nv + 1) * 3), 3)); this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); this.geometry.setIndex(I);
    this.mid = new Float32Array((ROWS + 1) * nu * 3);
    this.m = new Float32Array(12);
  }
  zig(i) { const q = (i % PER) / PER; return 1 - Math.abs(2 * q - 1); }
  radius(y, a) {
    const l = clamp((y - this.low) / (this.high - this.low)) * (LEVELS - 1), l0 = Math.min(LEVELS - 2, Math.floor(l)), f = l - l0, q = ((a / (2 * Math.PI)) % 1 + 1) % 1 * TURN, k = Math.floor(q) % TURN, g = q - Math.floor(q), n = (k + 1) % TURN, h = this.hip;
    return lerp(lerp(h[l0 * TURN + k], h[l0 * TURN + n], g), lerp(h[(l0 + 1) * TURN + k], h[(l0 + 1) * TURN + n], g), f);
  }
  /** Point and outward direction a share of the way round the body; the front pleats are centred on +z. */
  around(share, y) { const a = (share - 0.5 * this.share[FRONT]) * 2 * Math.PI, r = this.radius(y, a); return [Math.sin(a) * r, Math.cos(a) * r, Math.sin(a), Math.cos(a)]; }

  /** One film frame. body: { q, p } of the pelvis, legs: two lists of [x, y, z, r] balls joined into limbs. fresh starts again from a neat drape. */
  step(body, legs, { fresh = false, swing = 0 } = {}) {
    const e = new THREE.Matrix4().makeRotationFromQuaternion(body.q).elements, m = this.m; m.set([e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], body.p.x, body.p.y, body.p.z]);
    const limbs = Float32Array.from(legs.flatMap((l) => l.slice(0, -1).flatMap((a, i) => [...a, ...l[i + 1]])));
    const from = this.limbs && !fresh && this.limbs.length === limbs.length ? this.limbs : limbs, was = this.was && !fresh ? this.was : m.slice();
    if (fresh) this.lay(limbs);
    else if (swing) { const c = Math.cos(swing), s = Math.sin(swing); for (const a of [this.x, this.o]) for (let i = 2 * N * 3; i < a.length; i += 3) { const f = (i / a.length), x = a[i] - m[9], z = a[i + 2] - m[11], cx = lerp(1, c, f), sx = s * f; a[i] = m[9] + x * cx + z * sx; a[i + 2] = m[11] - x * sx + z * cx; } }
    const now = new Float32Array(limbs.length), mm = new Float32Array(12);
    for (let n = 0, T = fresh ? 26 * SUB : SUB; n < T; n++) { const f = fresh ? 1 : (n + 1) / T; for (let i = 0; i < now.length; i++) now[i] = lerp(from[i], limbs[i], f); for (let i = 0; i < 12; i++) mm[i] = lerp(was[i], m[i], f); this.solve(now, mm, fresh ? 0.94 : 0.982); }
    this.limbs = limbs; this.was = m.slice(); this.draw();
  }
  /** Neat starting drape: round the outside of both legs. */
  lay(limbs) {
    const { x, o, m } = this, D = 72, H = new Float32Array(D);
    for (let j = 0; j <= ROWS; j++) {
      const y0 = this.waist - j * this.ds, drop = this.waist - this.rest.y - j * this.ds, cx = m[9] + m[3] * Math.max(drop, this.crotch - this.rest.y), cz = m[11] + m[5] * Math.max(drop, this.crotch - this.rest.y), y = m[10] + drop;
      for (let d = 0; d < D; d++) {
        const a = (d / D) * 2 * Math.PI, sx = Math.sin(a), sz = Math.cos(a); let h = cx * sx + cz * sz + (y0 > this.crotch ? this.radius(y0, a) : 0.1);
        for (let l = 0; l < limbs.length; l += 8) for (let q = 0; q <= 4; q++) { const f = q / 4, ly = lerp(limbs[l + 1], limbs[l + 5], f); if (Math.abs(ly - y) < 0.12) h = Math.max(h, lerp(limbs[l], limbs[l + 4], f) * sx + lerp(limbs[l + 2], limbs[l + 6], f) * sz + lerp(limbs[l + 3], limbs[l + 7], f) + 0.01); }
        H[d] = h;
      }
      for (let n = 0; n < 2; n++) { const c = H.slice(); for (let d = 0; d < D; d++) H[d] = Math.max(c[d], (c[(d + 1) % D] + c[(d + D - 1) % D]) / 2); }
      for (let i = 0; i < N; i++) {
        const a = (this.share[i] - 0.5 * this.share[FRONT]) * 2 * Math.PI, q = (((a / (2 * Math.PI)) % 1) + 1) % 1 * D, d = Math.floor(q) % D, f = q - Math.floor(q), h = lerp(H[d], H[(d + 1) % D], f), t = (H[(d + 1) % D] - H[d]) / ((2 * Math.PI) / D), z = i < FRONT ? this.zig(i) * 0.03 : 0;
        const k = (j * N + i) * 3; x[k] = (h + z) * Math.sin(a) + t * Math.cos(a); x[k + 1] = y; x[k + 2] = (h + z) * Math.cos(a) - t * Math.sin(a);
      }
    }
    o.set(x);
  }
  solve(limbs, m, keep) {
    const { x, o, A, B, L, K, C, held } = this, G = 9.8 * DT * DT, n = x.length, pinned = 2 * N;
    for (let i = pinned * 3; i < n; i += 3) { for (let c = 0; c < 3; c++) { const p = x[i + c]; x[i + c] = p + (p - o[i + c]) * keep; o[i + c] = p; } x[i + 1] -= G; }
    for (let i = 0; i < pinned * 3; i += 3) for (let c = 0; c < 3; c++) x[i + c] = o[i + c] = m[c] * held[i] + m[3 + c] * held[i + 1] + m[6 + c] * held[i + 2] + m[9 + c];
    for (let it = 0; it < 2; it++) for (let q = 0; q < A.length; q++) {
      const ia = A[q], ib = B[q], a = ia * 3, b = ib * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, k = d > L[q] ? K[q] : C[q]; if (!k) continue;
      const wa = ia < pinned ? 0 : 1, wb = ib < pinned ? 0 : 1, w = wa + wb; if (!w) continue;
      const f = ((d - L[q]) / d) * (k / w); if (wa) { x[a] += dx * f; x[a + 1] += dy * f; x[a + 2] += dz * f; } if (wb) { x[b] -= dx * f; x[b + 1] -= dy * f; x[b + 2] -= dz * f; }
    }
    // The cloth cannot hang lower than its own length below the waist.
    for (let i = pinned; i < n / 3; i++) { const a = i * 3, t = (i % N) * 3 + N * 3, l = (((i / N) | 0) - 1) * this.ds * 1.004, dx = x[a] - x[t], dy = x[a + 1] - x[t + 1], dz = x[a + 2] - x[t + 2], d = dx * dx + dy * dy + dz * dz; if (d > l * l) { const f = l / Math.sqrt(d); x[a] = x[t] + dx * f; x[a + 1] = x[t + 1] + dy * f; x[a + 2] = x[t + 2] + dz * f; } }
    const yaw = Math.atan2(m[6], m[8]), side = (this.side ??= new Float32Array(N * 2)); // the way each strip of cloth faces
    for (let i = 0; i < N; i++) { const a = (this.share[i] - 0.5 * this.share[FRONT]) * 2 * Math.PI + yaw; side[i * 2] = Math.sin(a); side[i * 2 + 1] = Math.cos(a); }
    const per = limbs.length / 2;
    for (let i = pinned * 3; i < n; i += 3) {
      const ox = side[((i / 3) % N) * 2], oz = side[((i / 3) % N) * 2 + 1];
      let hit = false;
      const X = x[i] - m[9], Y = x[i + 1] - m[10], Z = x[i + 2] - m[11], ly = m[3] * X + m[4] * Y + m[5] * Z + this.rest.y;
      if (ly > this.crotch) { const lx = m[0] * X + m[1] * Y + m[2] * Z, lz = m[6] * X + m[7] * Y + m[8] * Z, r = Math.hypot(lx, lz), R = this.radius(ly, Math.atan2(lx, lz)) + 0.003; if (r < R && r > 1e-4) { const f = R / r - 1, ax = lx * f, az = lz * f; for (let c = 0; c < 3; c++) x[i + c] += m[c] * ax + m[6 + c] * az; hit = true; } }
      for (let l = 0; l < limbs.length; l += 8) {
        const ax = limbs[l], ay = limbs[l + 1], az = limbs[l + 2], ex = limbs[l + 4] - ax, ey = limbs[l + 5] - ay, ez = limbs[l + 6] - az, px = x[i] - ax, py = x[i + 1] - ay, pz = x[i + 2] - az;
        const t = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)), R = limbs[l + 3] + (limbs[l + 7] - limbs[l + 3]) * t, dx = px - ex * t, dy = py - ey * t, dz = pz - ez * t, d = dx * dx + dy * dy + dz * dz;
        // Cloth always stays on the outer side of a leg, however fast the leg moves.
        if ((l % per) / 8 < 5) { const back = -(dx * ox + dz * oz); if (back > 0 && back < 0.35) { const off = d - back * back; if (off < R * R * 0.5) { const f = Math.min(0.006, back + Math.sqrt(R * R - off)); x[i] += ox * f; x[i + 2] += oz * f; hit = true; continue; } } }
        // At a foot it slides off the toes or the heel, never splitting above and below.
        if ((l % per) / 8 >= 5 && d < R * R) { const al = (ex * ox + ez * oz) / Math.sqrt(ex * ex + ey * ey + ez * ez); if (Math.abs(al) > 0.45) { const f = 0.014; x[i] += ox * f; x[i + 2] += oz * f; hit = true; continue; } }
        if (d < R * R && d > 1e-8) { const f = R / Math.sqrt(d) - 1; x[i] += dx * f; x[i + 1] += dy * f; x[i + 2] += dz * f; hit = true; }
      }
      if (x[i + 1] < 0.012) { x[i + 1] = 0.012; hit = true; }
      if (hit) for (let c = 0; c < 3; c++) o[i + c] = lerp(o[i + c], x[i + c], 0.25); // cloth drags a little on skin
    }
  }
  /** How badly the cloth is behaving: deepest leg-through-cloth and longest stretch. Used by checks only. */
  faults() {
    const { x, A, B, L, K, limbs } = this; let deep = 0, long = 0, wrong = 0;
    for (let q = 0; q < A.length; q++) if (K[q] >= 0.9) { const a = A[q] * 3, b = B[q] * 3; long = Math.max(long, Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) / L[q]); }
    for (let i = 2 * N * 3; i < x.length; i += 3) for (let l = 0; l < limbs.length; l += 8) { const [ax, ay, az, r, bx, by, bz, s] = limbs.subarray(l, l + 8), ex = bx - ax, ey = by - ay, ez = bz - az, px = x[i] - ax, py = x[i + 1] - ay, pz = x[i + 2] - az, t = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)), d = Math.hypot(px - ex * t, py - ey * t, pz - ez * t), dx = px - ex * t, dz = pz - ez * t, n = (i / 3) % N, back = -(dx * this.side[n * 2] + dz * this.side[n * 2 + 1]), leg = (l % (limbs.length / 2)) / 8 < 5;
      deep = Math.max(deep, r + (s - r) * t - d); if (leg && back > 0 && back < 0.35 && d * d - back * back < r * r * 0.3) wrong++; }
    return { deep, long, wrong };
  }
  draw() {
    const { x, mid, nu, nv } = this, out = this.geometry.attributes.position.array;
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { const g = (k) => x[(j * N + ((k + N) % N)) * 3 + c], a = g(i), b = g(i + 1); mid[(j * nu + i * 2) * 3 + c] = a * 0.7 + (g(i - 1) + b) * 0.15; mid[(j * nu + i * 2 + 1) * 3 + c] = (9 * (a + b) - g(i - 1) - g(i + 2)) / 16; }
    for (let j = 0; j <= nv; j++) { const r = j >> 1, odd = j % 2, p = Math.max(0, r - 1), n = Math.min(ROWS, r + 1), n2 = Math.min(ROWS, r + 2); for (let i = 0; i <= nu; i++) for (let c = 0; c < 3; c++) { const g = (k) => mid[(k * nu + (i % nu)) * 3 + c]; out[(j * (nu + 1) + i) * 3 + c] = odd ? (9 * (g(r) + g(n)) - g(p) - g(n2)) / 16 : g(r); } }
    this.geometry.attributes.position.needsUpdate = true; this.geometry.computeVertexNormals();
    const q = this.geometry.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = new THREE.Vector3().fromBufferAttribute(q, a).add(new THREE.Vector3().fromBufferAttribute(q, b)).normalize(); q.setXYZ(a, v.x, v.y, v.z); q.setXYZ(b, v.x, v.y, v.z); }
  }
}
