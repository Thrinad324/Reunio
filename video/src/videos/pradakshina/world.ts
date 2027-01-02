import * as THREE from 'three';
import { at, ease, ramp, type Timing } from '../../kit/timing';
import { Human, type People } from '../../people/human.js';
import { LOOKS } from '../../people/looks.js';
import { makeGrove } from '../../models/grove.js';
import { makeHermitage } from '../../models/hermitage.js';
import { makeManuscript } from '../../models/palmleaf.js';
import { Bag, box, clamp, lathe, lerp, M, mat, mould, NOISE, rng, sph, tor, tube } from '../../models/sculpt.js';
import { C, CUT, deepam, diya, INSIDE, makeChannel, makeLinga, makeNandi, makeTemple, MATS } from '../../models/temple.js';
import { waterMat } from '../../models/water.js';
import { along, BACK, DRAIN_EAST, DRAIN_WEST, FRONT, LEN, PX } from './path';

const GOLD = new THREE.Color(1.7, 0.85, 0.2), PALE = new THREE.Color(1.4, 1.25, 0.92);
const DARK = new THREE.Matrix4().makeScale(0, 0, 0);
export const MOON = new THREE.Vector3(0.13, 0.43, -0.9).normalize();

const sky = () => new THREE.Mesh(new THREE.SphereGeometry(100, 40, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { nz: { value: NOISE }, tm: { value: 0 }, mn: { value: MOON } },
  vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader: `varying vec3 d;uniform float tm;uniform vec3 mn;uniform sampler2D nz;void main(){vec3 n=normalize(d);float h=n.y;
   vec3 c=mix(vec3(.62,.25,.15),vec3(.16,.15,.33),smoothstep(-.02,.2,h));c=mix(c,vec3(.018,.04,.14),smoothstep(.12,.7,h));
   vec2 p=n.xz/(h+.25);float cl=texture2D(nz,p*.14+vec2(tm*.001,0.)).r*.6+texture2D(nz,p*.45).r*.4;c=mix(c,vec3(.5,.24,.24),smoothstep(.52,.8,cl)*smoothstep(.02,.15,h)*(1.-smoothstep(.25,.6,h))*.6);
   vec3 q=floor(n*150.);float r=fract(sin(dot(q,vec3(12.98,78.2,37.7)))*43758.5);c+=step(.994,r)*smoothstep(.35,0.,length(fract(n*150.)-.5))*(1.1+sin(tm*2.+r*900.))*vec3(1.,.95,.85)*smoothstep(.08,.4,h);
   float md=distance(n,mn);float mk=smoothstep(.056,.053,md)*smoothstep(.05,.056,distance(n,normalize(mn+vec3(.024,.026,0.))));c+=mk*vec3(2.6,2.5,2.2)+vec3(.35,.42,.62)*.4*exp(-md*10.);gl_FragColor=vec4(c,1.);}`,
}));

/** Ridge line on the horizon. */
const hills = (z: number, h: number, color: string, s: number) => {
  const shape = new THREE.Shape(), n = 120;
  shape.moveTo(-95, -2);
  for (let i = 0; i <= n; i++) { const x = (i / n) * 12 + s; shape.lineTo(lerp(-95, 95, i / n), h * (0.55 + 0.3 * Math.sin(x * 1.3) + 0.18 * Math.sin(x * 2.9 + s) + 0.07 * Math.sin(x * 7.3))); }
  shape.lineTo(95, -2);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false }));
  m.position.z = z;
  return m;
};

/** Old granite flagstones, with a paler worn track where people walk. */
const floorTexture = () => {
  const S = 2048, c = document.createElement('canvas'), r = rng(11), u = S / 30;
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2c2a2b'; g.fillRect(0, 0, S, S);
  const slab = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = `hsl(${24 + r() * 14},${5 + r() * 7}%,${39 + r() * 11}%)`;
    g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 5); g.fill();
    g.fillStyle = 'rgba(255,245,230,.10)'; g.fillRect(x + 5, y + 4, w - 10, 3);
  };
  for (let j = 0; j < 30; j++) for (let x = -(j % 2) * 0.6; x < 30;) { const w = 1 + r() * 0.8; slab(x * u, j * u, w * u, u); x += w; }
  const X = (x: number) => (x + 15) * u, Z = (z: number) => (z + 13) * u;
  const track = (o: number, w: number, style: string) => { g.beginPath(); g.roundRect(X(-PX - o), Z(BACK - o), (PX + o) * 2 * u, (FRONT - BACK + 2 * o) * u, (1.5 + o) * u); g.lineWidth = w * u; g.strokeStyle = style; g.stroke(); };
  track(0, 1.7, 'rgba(214,188,150,.55)'); track(0.84, 0.07, '#e8dcc2'); track(-0.84, 0.07, '#e8dcc2');
  // kolam at the entrance
  g.strokeStyle = '#f4ecdc'; g.save(); g.translate(X(0), Z(10.9));
  for (let k = 0; k < 12; k++) { g.rotate(Math.PI / 6); g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(45, -30, 40, -85, 0, -100); g.bezierCurveTo(-40, -85, -45, -30, 0, 0); g.stroke(); g.beginPath(); g.arc(0, -115, 5, 0, 7); g.stroke(); }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

const flat = (v: number[], uv: number[], y: number) => {
  const g = new THREE.BufferGeometry(), n = v.length / 2, p = new Float32Array(n * 3), q = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p.set([v[i * 2]!, y, v[i * 2 + 1]!], i * 3); q[i * 3 + 1] = 1; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
};
/** Water on the pitha: splits round the lingam, meets at the spout, runs out. uv.x is distance along the flow. */
const pithaWater = () => {
  const v: number[] = [], uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => [a, b, c, b, d, c].forEach((q) => { v.push(q[0]!, q[1]!); uv.push(q[2]!, q[3]!); });
  for (const s of [-1, 1]) for (let i = 0; i < 40; i++) {
    const f = (k: number, r: number, w: number) => { const a = Math.PI * (1 - k / 40); return [Math.cos(a) * r, Math.sin(a) * r * s, (k / 40) * 0.55, w]; };
    quad(f(i, 0.4, 0.15), f(i, 0.98, 0.9), f(i + 1, 0.4, 0.15), f(i + 1, 0.98, 0.9));
  }
  for (let i = 0; i < 14; i++) {
    const f = (k: number, s: number) => { const u = k / 14; return [lerp(0.9, 2.62, u), s * lerp(0.19, 0.16, u), 0.5 + u * 0.5, s < 0 ? 0 : 1]; };
    quad(f(i, -1), f(i, 1), f(i + 1, -1), f(i + 1, 1));
  }
  return flat(v, uv, 1.045);
};

const footprint = () => {
  const parts: THREE.BufferGeometry[] = [];
  const blob = (x: number, z: number, a: number, b: number) => parts.push(new THREE.CircleGeometry(1, 14).applyMatrix4(M(x, 0, z, -Math.PI / 2, 0, 0, a, b, 1)));
  blob(0, -0.15, 0.07, 0.085); blob(0.012, -0.02, 0.05, 0.13); blob(0, 0.08, 0.085, 0.075);
  ([[-0.06, 0.2, 0.03], [-0.018, 0.215, 0.022], [0.016, 0.21, 0.02], [0.046, 0.195, 0.018], [0.072, 0.17, 0.016]] as const).forEach(([x, z, r]) => blob(x, z, r, r * 1.15));
  const b = new Bag();
  parts.forEach((g) => b.add(g, '#fff', 'x'));
  return (b.build({ x: new THREE.MeshBasicMaterial() }).children[0] as THREE.Mesh).geometry;
};

/** The trail left on the ground, which lifts off and becomes the crescent moon. */
const TRAIL = 180;
const trailGeometry = () => {
  const g = new THREE.BufferGeometry(), ix: number[] = [];
  for (let i = 0; i < TRAIL; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((TRAIL + 1) * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((TRAIL + 1) * 6), 3)); g.setIndex(ix);
  return g;
};
const shapeTrail = (g: THREE.BufferGeometry, k: number, gap = 1) => {
  const p = g.attributes.position as THREE.BufferAttribute, shade = g.attributes.color as THREE.BufferAttribute, R = 2.7, d = 1.15, cx = 0.33, cz = 3.7, tip = (52 * Math.PI) / 180;
  const tx = R * Math.cos(tip), tz = R * Math.sin(tip), r = Math.hypot(tx - d, tz), b0 = Math.atan2(tz, tx - d), first = lerp((DRAIN_EAST + DRAIN_WEST) / 2, DRAIN_EAST, gap), walk = LEN - first + lerp((DRAIN_EAST + DRAIN_WEST) / 2, DRAIN_WEST, gap);
  for (let i = 0; i <= TRAIL; i++) {
    const u = i / TRAIL, s = first + u * walk, q = along(s > LEN ? s - LEN : s);
    const a = lerp(tip, 2 * Math.PI - tip, u), b = lerp(b0, 2 * Math.PI - b0, u);
    const ring = [[q.x + q.tz * 0.22, q.z - q.tx * 0.22], [q.x - q.tz * 0.22, q.z + q.tx * 0.22]], moon = [[cx + R * Math.cos(a), cz + R * Math.sin(a)], [cx + d + r * Math.cos(b), cz + r * Math.sin(b)]];
    // The moon is brighter along its outer limb.
    for (const e of [0, 1]) { const v = e ? lerp(1, 0.42, k) : 1; shade.setXYZ(i * 2 + e, v, v, v); }
    for (const e of [0, 1]) p.setXYZ(i * 2 + e, lerp(ring[e]![0]!, moon[e]![0]!, k), lerp(0.09, 11.4, k), lerp(ring[e]![1]!, moon[e]![1]!, k));
  }
  p.needsUpdate = true; shade.needsUpdate = true;
};

export const createWorld = (gl: THREE.WebGLRenderer, timing: Timing, people: People) => {
  gl.localClippingEnabled = true;
  const root = new THREE.Group(), heavens = sky(), T = (c: string) => at(timing, c);
  heavens.frustumCulled = false; heavens.renderOrder = -1;
  root.add(heavens);
  const fog = new THREE.Fog(new THREE.Color().setRGB(0.1, 0.06, 0.08), 40, 75);
  [[-60, 17, '#3a3050', 1], [-50, 9, '#2a2a3c', 4]].forEach(([z, h, c, s]) => root.add(hills(Number(z), Number(h), String(c), Number(s))));

  // ---- courtyard
  const court = new THREE.Group();
  root.add(court);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), mat('ground', { key: 'floor', map: floorTexture(), vertexColors: false, roughness: 0.55 }));
  ground.position.z = 2; ground.receiveShadow = true;
  const yard = new Bag();
  yard.add(new THREE.CircleGeometry(57, 48), '#2c3328', 'ground', M(0, -0.06, 0, -Math.PI / 2));
  const wall = (x: number, z: number, l: number, ry: number) => {
    const q = new Bag();
    q.add(box(l, 1.5, 0.5), C.stone!, 'stone', M(0, 0.7, 0));
    for (let i = 0; i < l / 1.5; i++) { q.add(box(0.28, 1.4, 0.62), C.sand!, 'stone', M(-l / 2 + 0.75 + i * 1.5, 0.7, 0)); q.add(sph(0.16, 10, 8), C.cream!, 'stone', M(-l / 2 + 0.75 + i * 1.5, 1.82, 0)); }
    q.add(mould(l / 2, 0.26, [[0.05, 1.42], [0.14, 1.48], [0.14, 1.56], [0, 1.66], [-0.14, 1.72]]), C.terra!, 'stone');
    yard.addBag(q, M(x, 0, z, 0, ry));
  };
  wall(0, -12.6, 30, 0); wall(-14.8, 2, 29, Math.PI / 2); wall(14.8, 2, 29, Math.PI / 2);
  const lamp = deepam(2.5);
  yard.addBag(lamp, M(-6.6, 0, 9.4)); yard.addBag(lamp, M(6.6, 0, 9.4));
  const inner = deepam(1.35);
  yard.addBag(inner, M(-1.8, 0.35, -1.7)); yard.addBag(inner, M(1.8, 0.35, -1.7));
  yard.add(box(5.1, 0.34, 1.5), C.stone!, 'stone', M(0, 0.17, 0.72)); // the sanctum floor stays when the shrine is sliced
  court.add(ground, yard.build(MATS), makeGrove(MATS));

  // ---- shrine
  const temple = makeTemple(), nandi = makeNandi();
  nandi.position.set(0, 0, 5.75); nandi.scale.setScalar(0.72);
  court.add(temple.group, makeLinga(), makeChannel(), nandi);
  // Dhara patra: the copper vessel that drips over the lingam.
  const pot = new Bag();
  pot.add(lathe([[0.02, -0.3], [0.05, -0.28], [0.2, -0.08], [0.26, 0.06], [0.24, 0.17], [0.28, 0.2], [0.25, 0.2], [0.2, 0.15]], 32), '#b8764a', 'gold');
  for (const a of [0, 2.1, 4.2]) pot.add(tube([[Math.sin(a) * 0.25, 0.18, Math.cos(a) * 0.25], [Math.sin(a) * 0.1, 0.34, Math.cos(a) * 0.1], [0, 0.45, 0]], 0.012, 10, 5), C.gold!, 'gold');
  const vessel = pot.build(MATS);
  vessel.position.y = 2.42; court.add(vessel);

  // ---- water
  const stream = new THREE.Mesh(tube([[0, 2.14, 0], [0, 2.06, 0], [0, 1.98, 0], [0, 1.9, 0]], 0.03, 16, 10), waterMat({ sp: 2.6, sc: [4, 2] }));
  const sheet = (() => {
    const R = 0.382, p: number[][] = [];
    for (let i = 0; i <= 14; i++) { const a = ((90 - (i / 14) * 90) * Math.PI) / 180; p.push([Math.cos(a) * R, 1.51 + Math.sin(a) * R * 1.12]); }
    for (let i = 1; i <= 6; i++) p.push([R, 1.51 - (0.47 * i) / 6]);
    const g = lathe(p, 64), u = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), 0.14 + 0.72 * Math.abs(u.getX(i) * 2 - 1));
    return new THREE.Mesh(g, waterMat({ sp: 1.3, sc: [4, 3], al: 0.5, stk: 1 }));
  })();
  const onPitha = new THREE.Mesh(pithaWater(), waterMat({ sp: 1.1, sc: [9, 2] }));
  const fall = new THREE.Mesh(tube([[3.12, 0.87, 0], [3.25, 0.86, 0], [3.36, 0.72, 0], [3.42, 0.45, 0], [3.45, 0.1, 0]], (u) => 0.07 + 0.03 * u, 30, 12), waterMat({ sp: 2.4, sc: [5, 3] }));
  const canal = (() => {
    const v: number[] = [], uv: number[] = [];
    for (let i = 0; i < 40; i++) for (const [k, w] of [[i, 0], [i, 1], [i + 1, 0], [i, 1], [i + 1, 1], [i + 1, 0]] as const) { v.push(lerp(2.96, 6.68, k / 40), (w - 0.5) * 0.5); uv.push(k / 40, w); }
    return new THREE.Mesh(flat(v, uv, 0.1), waterMat({ sp: 1.5, sc: [9, 1.6] }));
  })();
  const pool = (() => {
    const g = new THREE.RingGeometry(0, 0.76, 48, 6).rotateX(-Math.PI / 2), a = g.attributes.position as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) u.setXY(i, (a.getX(i) + 0.76) / 1.52, 0.5 + a.getZ(i) * 0.5);
    return new THREE.Mesh(g.translate(7.45, 0.13, 0), waterMat({ sp: 0.35, sc: [4, 3] }));
  })();
  const waters = [stream, sheet, onPitha, fall, canal, pool];
  court.add(...waters);

  // ---- flowers on the water
  const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5).scale(0.5, 0.1, 0.34), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 40);
  const pr = rng(77), seeds = Array.from({ length: 40 }, () => [pr(), pr(), pr()] as const), tint = new THREE.Color();
  seeds.forEach((_, i) => petals.setColorAt(i, tint.set(['#f59a14', '#f7cf2a', '#e0442a', '#fff3dc'][i % 4]!)));
  petals.frustumCulled = false; court.add(petals);

  // ---- lamps
  const spots: [number, number, number, number][] = [[-6.6, 2.78, 9.4, 1.6], [6.6, 2.78, 9.4, 1.6], [-1.8, 1.83, -1.7, 1.2], [1.8, 1.83, -1.7, 1.2]];
  const clay = new Bag(), dish = diya();
  const light = (x: number, y: number, z: number) => { clay.addBag(dish, M(x, y, z)); spots.push([x, y + 0.08, z, 1]); };
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = lerp(FRONT, BACK, i / 8); if (s > 0 && Math.abs(z) < 1.4) continue; light(s * 5.85, 0, z); }
  for (let i = -3; i <= 3; i++) light(i * 1.3, 0, BACK - 1.25);
  for (const x of [-4, -2.9, -1.8, 1.8, 2.9, 4]) light(x, 0, FRONT + 1.25);
  for (const s of [-1, 1]) { light(s * 1.6, 0.35, 4.4); light(s * 2.5, 0.35, 2.72); for (const x of [3.3, 5.6, 6.3]) light(x, 0, s * 0.66); }
  court.add(clay.build(MATS));
  const burn = (group: THREE.Group, list: number[][]) => {
    const mesh = new THREE.InstancedMesh(lathe([[0, 0], [0.035, 0.03], [0.045, 0.075], [0.03, 0.14], [0.01, 0.2], [0, 0.23]], 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.3, 0.55), fog: false }), list.length);
    mesh.frustumCulled = false; group.add(mesh);
    return (t: number) => {
      if (!group.visible) return;
      list.forEach(([x = 0, y = 0, z = 0, s = 1], i) => { const a = Math.sin(t * 11 + i * 2.1) * 0.5 + Math.sin(t * 17.3 + i * 5) * 0.3; mesh.setMatrixAt(i, M(x, y, z, a * 0.1, 0, Math.sin(t * 5 + i * 1.7) * 0.12, s * (1 + a * 0.08), s * (1 + a * 0.16), s * (1 + a * 0.08))); });
      mesh.instanceMatrix.needsUpdate = true;
    };
  };

  // ---- footprints of light: three stretches, in the order they are walked
  const STEP = 0.52, print = footprint();
  const stretch = (from: number, to: number, lane: number, color: THREE.Color) => {
    const n = Math.floor(Math.abs(to - from) / STEP), mesh = new THREE.InstancedMesh(print, new THREE.MeshBasicMaterial({ color, fog: false }), n), dir = Math.sign(to - from);
    mesh.frustumCulled = false; court.add(mesh);
    return (done: number, glow = 1) => {
      mesh.visible = done > 0 && glow > 0;
      (mesh.material as THREE.MeshBasicMaterial).color.copy(color).multiplyScalar(glow);
      for (let i = 0; i < n; i++) {
        const gone = i * STEP, p = along(from + dir * gone), side = (i % 2 ? 0.13 : -0.13) + lane * dir;
        const k = clamp((done - gone) / 0.25);
        mesh.setMatrixAt(i, k <= 0 ? DARK : M(p.x - p.tz * dir * side, 0.035, p.z + p.tx * dir * side, 0, p.heading + (dir < 0 ? Math.PI : 0), 0, (i % 2 ? -1 : 1) * 1.45 * k, 1, 1.45 * k));
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
  };
  const WARM = new THREE.Color(2.3, 1.1, 0.25), COOL = new THREE.Color(0.5, 1.5, 2.1);
  const out1 = stretch(0, DRAIN_WEST, -0.34, WARM), back1 = stretch(DRAIN_WEST, 0, 0.34, COOL), out2 = stretch(LEN, DRAIN_EAST, 0.34, COOL), back2 = stretch(DRAIN_EAST, LEN, -0.34, WARM);
  (print as THREE.BufferGeometry).computeBoundingSphere();

  const trail = new THREE.Mesh(trailGeometry(), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, fog: false, vertexColors: true }));
  trail.frustumCulled = false; court.add(trail);

  // ---- the book and the hermitage stand where the temple does; only one set is shown at a time
  const book = makeManuscript([['శివరహస్యం', 150], ['ఉగ్రఖండం', 150], ['ఇరవై ఆరవ అధ్యాయం', 122], ['అగస్త్య మహర్షి', 134]]), who = (n: string) => new Human(people[n]!, LOOKS[n]), sage = who('sage'), students = [who('student1'), who('student2')], ashram = makeHermitage(sage, students);
  const lit = (group: THREE.Group, list: number[][]) => {
    const b = new Bag();
    list.forEach(([x = 0, y = 0, z = 0, k = 1]) => b.addBag(dish, M(x, y, z, 0, 0, 0, k)));
    group.add(b.build(MATS));
    return burn(group, list.map(([x = 0, y = 0, z = 0, k = 1]) => [x, y + 0.08 * k, z, k]));
  };
  root.add(book.group, ashram.group);
  const fires = [burn(court, spots), lit(book.group, book.flames), lit(ashram.group, ashram.flames)];

  // ---- people
  const hero = who('hero'), friend = who('friend'), crowd = [who('elder'), friend, who('youth'), who('mother'), who('uncle')];
  court.add(hero.g, ...crowd.map((d) => d.g));

  // ---- light
  const key = new THREE.DirectionalLight('#ffb98a', 2.1);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
  const box2 = key.shadow.camera; box2.left = box2.bottom = -11; box2.right = box2.top = 11; box2.near = 1; box2.far = 60;
  key.position.set(-11, 15, 17); key.target.position.set(0, 1, 2);
  const warm = ([[0, 2.2, 1.0, 9, 7], [-1.6, 3.2, 10.4, 9, 10], [3.6, 1.3, 1.6, 5, 7], [-5.4, 1.3, 1, 5, 8], [0, 1.5, -5.4, 5, 8]] as const).map(([x, y, z, i, d]) => { const p = new THREE.PointLight('#ff9f4a', i, d, 1.7); p.position.set(x, y, z); return p; });
  root.add(key, key.target, new THREE.HemisphereLight('#7f8fd8', '#5a4038', 1.5), ...warm);

  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(vec3(.3,.16,.09),vec3(.5,.3,.3),smoothstep(-.3,.1,n.y));c=mix(c,vec3(.12,.17,.38),smoothstep(.1,.9,n.y));c+=vec3(7.,4.,2.)*pow(max(0.,dot(n,normalize(vec3(-.6,.45,.5)))),40.);c+=vec3(1.2,1.6,2.6)*pow(max(0.,dot(n,normalize(vec3(.7,.5,.2)))),14.);gl_FragColor=vec4(c,1.);}`,
  })));
  const pmrem = new THREE.PMREMGenerator(gl), environment = pmrem.fromScene(env, 0.03).texture;

  /** Where the devotee is. Every moment comes from a spoken cue. */
  const move = (t: number, a: string, b: string, from: number, to: number) => {
    const k = clamp((t - T(a)) / (T(b) - T(a)));
    return { s: lerp(from, to, k < 0.5 ? 0.5 * Math.pow(2 * k, 1.35) : 1 - 0.5 * Math.pow(2 - 2 * k, 1.35)), on: clamp(Math.min(k, 1 - k) * 12), dir: Math.sign(to - from) };
  };
  const turned = (t: number, cue: string) => ramp(timing, t, cue, 0.75);

  const between = (t: number, a: string, b: string) => t >= T(a) && t < T(b);
  const lamps = { court: warm.map((l) => [...l.position.toArray(), l.intensity]), book: [[-2.2, 1.5, -2.2, 8], [2.2, 1.5, 2.2, 8], [0, 3.5, 0, 5], [-2.2, 1.2, 2.4, 5], [2.2, 1.2, -2.4, 5]], ashram: [[-2.2, 1.8, 2.2, 5], [2.3, 1.9, 1.8, 4.5], [0, 1.0, 2.6, 1.5], [-2.8, 1.8, -0.8, 3], [2.8, 1.8, -1, 3]] };

  const bowed = (t: number, a: string, b: string) => ramp(timing, t, a, 0.6) * (1 - ramp(timing, t, b, 0.5));
  const smooth01 = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
  const blinks = (t: number, i: number) => { const q = (t / (3.1 + i * 0.37) + i * 0.31) % 1; return q < 0.05 ? Math.sin((q / 0.05) * Math.PI) : 0; };

  const pose = (t: number) => {
    (heavens.material as THREE.ShaderMaterial).uniforms.tm!.value = t;
    const set = between(t, 'source', 'sage') ? 'book' : between(t, 'sage', 'secret') ? 'ashram' : 'court';
    court.visible = set === 'court'; book.group.visible = set === 'book'; ashram.group.visible = set === 'ashram';
    warm.forEach((l, i) => { const [x = 0, y = 0, z = 0, k = 0] = lamps[set][i]!; l.position.set(x, y, z); l.intensity = k * (1 + 0.04 * Math.sin(t * 13 + i * 2)); });
    key.intensity = set === 'court' ? 2.1 : set === 'book' ? 1.1 : 1.5;
    for (const f of fires) f(t);

    if (set === 'book') {
      const { leaves } = book, o = ramp(timing, t, 'source+0.7', 1.7), words = ['book', 'khanda', 'chapter', 'sage-0.6'];
      leaves.cord.visible = t < T('source+0.65');
      leaves.cover.position.set(0, 0.15 + o * 0.25 + Math.sin(Math.PI * o) * 0.5, lerp(0, -2.3, o));
      leaves.forEach(({ g, m }, i) => {
        const k = ramp(timing, t, `source+${(0.75 + i * 0.13).toFixed(2)}`, 1.4), now = ramp(timing, t, words[i]!, 0.3), past = words[i + 1] ? ramp(timing, t, words[i + 1]!, 0.5) : 0;
        g.position.set(Math.sin(i * 3) * 0.05 * k, 0.13 - i * 0.035 + Math.sin(Math.PI * k) * (0.55 - i * 0.1), lerp(0, -1.32 + i * 0.86, k));
        g.rotation.y = Math.sin(i * 5 + 1) * 0.018 * k;
        m.emissiveIntensity = 0.38 * now * (1 - 0.6 * past);
      });
      return;
    }
    if (set === 'ashram') {
      const { ring } = ashram, a = ramp(timing, t, 'sage+0.3', 1) - 0.45 * ramp(timing, t, 'clear+0.7', 0.8), point = ramp(timing, t, 'nocut', 0.5) * (1 - ramp(timing, t, 'nocut+1.6', 0.6));
      sage.set({ t, arms: 'teach', gesture: clamp(a + 0.12 * Math.sin(t * 2.1)), look: [0.28 * Math.sin(t * 0.8), 0.1 + 0.14 * point + 0.03 * Math.sin(t * 2.1), 0.04 * Math.sin(t * 1.7)], bow: 0.05 + 0.08 * point, face: { smile: 0.5, blink: blinks(t, 0), talk: 1, down: 0.25 } });
      students.forEach((d, i) => d.set({ t, look: [i ? 0.35 : -0.35, -0.12 + 0.09 * Math.max(0, Math.sin(t * 2.4 + i * 2)) * ramp(timing, t, 'nocut', 0.5), 0.03 * Math.sin(t + i)], face: { smile: 0.6, blink: blinks(t, i + 1) } }));
      // The ring of light goes round the small lingam and stops short of closing.
      ring.b.value = ease((t - T('teach-0.5')) / (T('nocut') - T('teach-0.5'))) * 0.9; ring.k.value = 1 + 0.2 * Math.sin(t * 5);
      return;
    }

    // ---- the cut: first a cross-section from the front, later a floor plan from above
    const close = between(t, 'reach+0.9', 'back+0.7'), plan = between(t, 'front+0.6', 'means-0.05') && !close;
    if (plan) { CUT.normal.set(0, -1, 0); CUT.constant = lerp(11, 1.9, ramp(timing, t, 'front+0.6', 1.1)); }
    else { CUT.normal.set(0, 0, -1); CUT.constant = between(t, 'secret', 'sacred') ? lerp(6.2, 0, ramp(timing, t, 'open-0.5', 1.4)) : 99; }
    INSIDE.visible = CUT.constant < 20;
    vessel.visible = !plan;

    // ---- water. Before the explanation it is simply "the line"; it glows red when people step over it.
    const told = t >= T('sacred'), early = t < T('secret');
    const crossing = between(t, 'crowd', 'mystery') ? ramp(timing, t, 'cross-1.1', 0.5) : between(t, 'you', 'orr') ? ramp(timing, t, 'crossed-1', 0.5) : 0;
    const red = between(t, 'line-0.2', 'crowd') ? ramp(timing, t, 'line', 0.5) : Math.max(crossing, between(t, 'step-0.6', 'start') ? ramp(timing, t, 'step', 0.3) * (1 - ramp(timing, t, 'wrong+0.7', 0.5)) : 0);
    const glow = Math.max(red * 0.75, early ? 0.15 + 0.5 * ramp(timing, t, 'mystery', 0.5) * (0.8 + 0.2 * Math.sin(t * 3)) : ramp(timing, t, 'name', 0.6) * 0.45);
    const white = early || told ? 0 : ramp(timing, t, 'milk', 0.6) * (1 - ramp(timing, t, 'drain', 1.2));
    const flow = (m: THREE.Mesh, pr: number, share = 1) => { const u = (m.material as THREE.ShaderMaterial).uniforms; u.tm!.value = t; u.pr!.value = pr; u.glow!.value = glow * share; u.red!.value = red; u.milk!.value = white; m.visible = pr > 0; };
    const run = (cue: string, over: number) => (early || told ? 2 : clamp((t - T(cue)) / over) * 1.15);
    flow(stream, run('pour+0.6', 0.35), 0); flow(sheet, run('pour+0.9', 1), 0); flow(onPitha, run('offer+0.2', 3), 0.3);
    flow(fall, run('wall+0.5', 0.6)); flow(canal, run('out', 1.5)); flow(pool, run('out+1.3', 1), 0.7);
    if (plan) stream.visible = false;
    petals.visible = early || told;
    seeds.forEach(([a, b, c], i) => { const x = 3.5 + ((a + t * 0.11) % 1) * 3.1; petals.setMatrixAt(i, M(x, 0.125 + Math.sin(t * 3 + i) * 0.008, (b - 0.5) * 0.36, 0, c * 6 + t * 0.3, 0, 0.07 + c * 0.035)); });
    petals.instanceMatrix.needsUpdate = true;

    // ---- other devotees, who walk straight over the channel without noticing
    const middle = (DRAIN_WEST + DRAIN_EAST) / 2, beside = between(t, 'start', 'front+0.6') || between(t, 'ask', 'you'), passing = between(t, 'crowd', 'mystery') || between(t, 'you', 'orr');
    crowd.forEach((d, i) => {
      d.g.visible = passing || (beside && d === friend);
      if (!passing) return;
      const first = t < T('mystery') ? T('cross-1.3') : T('crossed-1.3'), s = middle + (t - first) * 1.15 - i * 1.25, p = along(s), side = i % 2 ? 0.34 : -0.3;
      d.g.position.set(p.x - p.tz * side, 0, p.z + p.tx * side); d.g.rotation.y = p.heading; d.g.scale.setScalar(1);
      // They step up on to the kerb of the channel and over it.
      const kerb = (ahead: number) => 0.2 * (1 - smooth01((Math.abs(p.z + p.tz * ahead * 1.07) - 0.42) / 0.2));
      d.set({ t, walk: { cycle: s / 1.05 + i * 0.37, amp: 1, stride: 1.05 / 1.07, over: kerb, rise: 0.17 * Math.exp(-(p.z ** 2) * 2.2) }, look: [[-0.35, 0.1, -0.15, -0.3, 0.12][i]! + 0.08 * Math.sin(t + i * 2), 0.03, 0], face: { smile: 1, blink: blinks(t, i) } });
    });
    if (beside) { friend.g.position.set(1.75, 0, FRONT + 0.4); friend.g.rotation.y = Math.PI + 0.12; friend.set({ t, look: [0.05 * Math.sin(t), 0.05 + 0.04 * Math.sin(t * 1.3), 0], bow: between(t, 'start', 'front+0.6') ? 0.3 * bowed(t, 'start+0.35', 'front') : 0, face: { smile: 0.6, blink: blinks(t, 2) } }); }

    // ---- the devotee who knows
    hero.g.visible = between(t, 'drain', 'sacred') || between(t, 'step-0.6', 'means-0.05') || between(t, 'ask', 'you') || t >= T('orr');
    let turn: number | undefined, turnBy = Math.PI;
    let s = 0, lane = -0.34, heading = 0, on = 0, dir = 1, feet = 0, bow = 0;
    if (t < T('start')) {
      // At the water's edge: the foot lifts, then is drawn back.
      s = DRAIN_WEST + 0.1; feet = ramp(timing, t, 'step-0.1', 0.5) * (1 - ramp(timing, t, 'wrong+0.1', 0.6));
      const near = between(t, 'drain', 'start') ? DRAIN_WEST : 0;
      out1(near); back1(0); out2(0); back2(0);
    } else if (t < T('ask')) {
      const a = move(t, 'front+0.4', 'halt+0.2', 0, DRAIN_WEST), b = move(t, 'back+0.7', 'far+0.1', DRAIN_WEST, 0), c = move(t, 'far+0.1', 'home-0.3', LEN, DRAIN_EAST), d = move(t, 'home+0.2', 'means-0.1', DRAIN_EAST, LEN);
      const r1 = turned(t, 'back+0.1'), r2 = turned(t, 'home-0.35');
      let m = a; heading = r1 * Math.PI; turn = r1; lane = lerp(-0.34, 0.34, r1);
      if (t >= T('back+0.7')) m = b;
      if (t >= T('far+0.1')) m = c;
      if (t >= T('home-0.3')) { m = d; heading = Math.PI * (1 + r2); turn = r2; lane = lerp(0.34, -0.34, r2); }
      s = m.s; on = m.on; dir = m.dir; bow = bowed(t, 'halt+0.5', 'back-0.4');
      const fade = 1 - ramp(timing, t, 'others-0.2', 0.6), dim = 1 - 0.35 * ramp(timing, t, 'back', 0.5);
      out1(a.s, fade * dim); back1(DRAIN_WEST - b.s, fade); out2(t < T('far+0.1') ? 0 : LEN - c.s, fade); back2(t < T('home') ? 0 : d.s - DRAIN_EAST, fade);
    } else {
      out1(t >= T('orr') ? DRAIN_WEST : 0); back1(0); out2(0); back2(0);
      // The last shot: stop, bow to the water, turn back.
      const go = clamp((t - T('turned+0.35')) / 1.9) * 2.1;
      s = DRAIN_WEST - go; on = clamp(go * 6); turn = turned(t, 'turned-0.2'); heading = turn * Math.PI; bow = bowed(t, 'orr+0.6', 'turned-0.4'); dir = -1;
    }
    const p = along(s);
    hero.g.position.set(p.x - p.tz * lane, 0, p.z + p.tx * lane);
    hero.g.rotation.y = p.heading + heading;
    hero.g.scale.setScalar(plan ? 1.35 : 1);
    let look: [number, number, number] = [0, 0.05, 0];
    const face = { smile: 0.8, blink: blinks(t, 0), worry: 0, down: 0 };
    const water = plan ? 0 : Math.max(feet, t < T('sacred') ? 0.7 : 0, between(t, 'reach', 'back') ? 1 : 0, t >= T('orr') ? 1 - ramp(timing, t, 'turned-0.2', 0.4) : 0);
    look[1] += 0.3 * water; face.down = 0.55 * water;
    if (feet > 0) Object.assign(face, { worry: feet, smile: 0.1 });
    if (between(t, 'start', 'front+0.4')) { hero.g.position.set(0.34, 0, FRONT); hero.g.rotation.y = Math.PI; turn = undefined; bow = bowed(t, 'start+0.1', 'front-0.15'); }
    // The question is put to the viewer, so the devotee turns to face them.
    if (between(t, 'ask', 'you')) { turn = ramp(timing, t, 'ask-0.1', 0.9); turnBy = -Math.PI - 0.12; hero.g.position.set(-0.5, 0, FRONT - 0.1); hero.g.rotation.y = Math.PI + turn * turnBy; look = [0, 0.02, 0.07 * Math.sin((t - T('ask')) * 4)]; }
    const cycle = plan ? 1.9 : 1.05;
    hero.set({ t, walk: { cycle: s / cycle, amp: on, stride: cycle / 1.07 / (plan ? 1.35 : 1) }, step: feet, turn, turnBy, bow: bow * 0.75, look, face });

    // ---- the ring of light: whole at first, broken by the water, and at last the crescent moon
    const intro = t < T('line-0.2'), mm = trail.material as THREE.MeshBasicMaterial, k = ramp(timing, t, 'that', 1.5);
    trail.visible = intro || between(t, 'others-0.2', 'ask');
    trail.geometry.setDrawRange(0, Infinity);
    if (trail.visible) {
      const gap = intro ? ramp(timing, t, 'never+0.2', 0.7) : ramp(timing, t, 'broken-0.1', 0.6);
      const drawn = intro ? ease((t + 0.25) / (T('never') - 0.1)) : ease((t - T('others-0.2')) / (T('full+0.5') - T('others-0.2')));
      shapeTrail(trail.geometry, k, gap);
      trail.geometry.setDrawRange(0, Math.round(TRAIL * drawn) * 6);
      mm.opacity = 1; mm.color.copy(GOLD).lerp(PALE, k);
    }
  };

  // ---- cloth. A frame's folds depend on the frames before it, so each person's cloth is always run from the frame
  // where they came into the shot. Any frame can then be drawn on its own and still comes out the same.
  const FPS = 24, dressed = [hero, ...crowd];
  const place = (d: Human) => (court.visible && d.g.visible ? [d.g.position.x, d.g.position.z, d.g.rotation.y, d.g.scale.x] as const : null);
  const turnOf = (a: readonly number[], b: readonly number[]) => Math.atan2(Math.sin(b[2]! - a[2]!), Math.cos(b[2]! - a[2]!));
  const follows = (a: readonly number[] | null, b: readonly number[] | null) => !!a && !!b && a[3] === b[3] && Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) < 0.35 && Math.abs(turnOf(a, b)) < 0.6;
  let done = -1, before: ReturnType<typeof place>[] = dressed.map(() => null);
  const settle = (frame: number) => {
    const now = dressed.map(place);
    dressed.forEach((d, i) => { const a = before[i]!, b = now[i]!; if (b) { const on = follows(a, b); d.dress(!on, on ? turnOf(a, b) : 0); } });
    before = now; done = frame;
  };
  const update = (t: number) => {
    const frame = Math.round(t * FPS);
    pose(t);
    if (frame === done) return;
    if (frame !== done + 1) {
      let first = frame, later = dressed.map(place);
      while (first > 0 && frame - first < 480 && later.some(Boolean)) {
        pose((first - 1) / FPS);
        const now = dressed.map(place), on = later.map((b, i) => (follows(now[i]!, b) ? now[i]! : null));
        if (!on.some(Boolean)) break;
        later = on; first--;
      }
      before = dressed.map(() => null);
      for (let f = first; f < frame; f++) { pose(f / FPS); settle(f); }
      pose(t);
    }
    settle(frame);
  };
  return { root, environment, fog, update };
};
