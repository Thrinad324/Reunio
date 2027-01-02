import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Group, InstancedMesh, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Path, Raycaster,
  RepeatWrapping, Shape, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3
} from 'three';

// Brand palette, from public/theme.css.
const CORAL = '#e9683f';
const PINE = '#1d3a2e';
const LIME = '#c7f36b';
const PAPER = '#f2f1e6';
const BRASS = '#f0cd7c';
/** Claim tag: where it hangs on the bag's front, and its size. */
const TAG = { x: 0.28, y: 0.74, width: 0.42, height: 0.63 };

/** @param {number} x @param {number} y @param {number} z */
const v = (x, y, z) => new Vector3(x, y, z);

/** @param {number} size @param {(context: CanvasRenderingContext2D, size: number) => void} paint */
function canvasTexture(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  paint(context, size);
  return new CanvasTexture(canvas);
}

/** Height map of a 2/2 twill weave, tiled over every cloth surface. */
function createWeave() {
  const texture = canvasTexture(256, (context, size) => {
    const threads = 16;
    const cell = size / threads;
    for (let row = 0; row < threads; row++) {
      for (let column = 0; column < threads; column++) {
        const over = (column + row) % 4 < 2;
        const across = context.createLinearGradient(column * cell, 0, (column + 1) * cell, 0);
        const down = context.createLinearGradient(0, row * cell, 0, (row + 1) * cell);
        const thread = over ? across : down;
        thread.addColorStop(0, '#333');
        thread.addColorStop(0.5, over ? '#fff' : '#aaa');
        thread.addColorStop(1, '#333');
        context.fillStyle = thread;
        context.fillRect(column * cell, row * cell, cell, cell);
      }
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/**
 * A stuffed-cloth volume: a subdivided box with rounded corners, then a sculpting pass.
 * Normals are averaged by position so the box seams disappear; UVs are world scale so the weave is even.
 * @param {number} width @param {number} height @param {number} depth @param {number} radius
 * @param {(point: Vector3) => void} [sculpt]
 */
function cushion(width, height, depth, radius, sculpt = () => {}) {
  const geometry = new BoxGeometry(width, height, depth, 36, 44, 20);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const faceNormal = geometry.attributes.normal;
  const point = new Vector3();
  const core = new Vector3();
  /** @type {string[]} */
  const ids = [];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    ids.push(`${point.x.toFixed(4)},${point.y.toFixed(4)},${point.z.toFixed(4)}`);
    const side = Math.abs(faceNormal.getX(i)) > 0.5;
    const cap = Math.abs(faceNormal.getY(i)) > 0.5;
    uv.setXY(i, (side ? point.z : point.x) * 4.5, (cap ? point.z : point.y) * 4.5);
    core.set(
      Math.max(-width / 2 + radius, Math.min(width / 2 - radius, point.x)),
      Math.max(-height / 2 + radius, Math.min(height / 2 - radius, point.y)),
      Math.max(-depth / 2 + radius, Math.min(depth / 2 - radius, point.z))
    );
    point.sub(core);
    if (point.lengthSq() > 0) point.setLength(radius);
    point.add(core);
    sculpt(point);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  /** @type {Map<string, Vector3>} */
  const shared = new Map();
  ids.forEach((id, i) => {
    const sum = shared.get(id) ?? new Vector3();
    shared.set(id, sum.add(core.fromBufferAttribute(normal, i)));
  });
  ids.forEach((id, i) => {
    const sum = core.copy(/** @type {Vector3} */ (shared.get(id))).normalize();
    normal.setXYZ(i, sum.x, sum.y, sum.z);
  });
  return geometry;
}

/** Keeps only the triangles below `y`. @param {BufferGeometry} geometry @param {number} y */
function keepBelow(geometry, y) {
  const index = /** @type {import('three').BufferAttribute} */ (geometry.index);
  const position = geometry.attributes.position;
  const kept = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (face.every(vertex => position.getY(vertex) < y)) kept.push(...face);
  }
  geometry.setIndex(kept);
  return geometry;
}

/** @param {BufferGeometry} geometry @param {import('three').Material} material */
function solid(geometry, material) {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** @param {Vector3[]} points @param {number} radius @param {import('three').Material} material @param {boolean} [closed] */
const cord = (points, radius, material, closed = false) =>
  solid(new TubeGeometry(new CatmullRomCurve3(points, closed, 'centripetal'), Math.max(24, points.length * 4), radius, 8, closed), material);

/** A flat strap that follows a curve. @param {Vector3[]} points @param {number} width @param {number} thickness @param {import('three').Material} material */
function strap(points, width, thickness, material) {
  const shape = new Shape();
  const w = width / 2;
  const t = thickness / 2;
  shape.moveTo(-t, -w).lineTo(t, -w).lineTo(t, w).lineTo(-t, w).closePath();
  return solid(new ExtrudeGeometry(shape, { steps: 48, extrudePath: new CatmullRomCurve3(points), bevelEnabled: false }), material);
}

/** @param {number} anisotropy */
async function createTagFace(anisotropy) {
  // The label uses the site's fonts; never hold the scene back for more than a second for them.
  await Promise.race([
    Promise.all([document.fonts.load('700 40px "Space Grotesk"'), document.fonts.load('500 24px "DM Mono"')]).catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 1000))
  ]);
  const texture = canvasTexture(1024, (context, size) => {
    context.fillStyle = LIME;
    context.fillRect(0, 0, size, size);
    // The tag is 2:3, so draw in a 680 x 1024 space and stretch across the square texture.
    context.scale(size / 680, 1);
    context.fillStyle = '#14241f';
    context.font = '500 34px "DM Mono", monospace';
    context.fillText('REUNIO', 62, 300);
    context.textAlign = 'right';
    context.fillText('FOUND', 618, 300);
    context.textAlign = 'left';
    context.fillRect(62, 326, 556, 5);
    context.font = '700 124px "Space Grotesk", sans-serif';
    context.fillText('Whose', 54, 462);
    context.fillText('is this?', 54, 580);
    context.font = '500 34px "DM Mono", monospace';
    context.fillText('PRIVATE CLUES', 62, 700);
    // Redacted on purpose: the product never shows hidden clues.
    [[62, 486], [62, 556], [62, 372]].forEach(([x, width], row) => context.fillRect(x, 734 + row * 66, width, 40));
  });
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** @param {number} anisotropy */
async function createTag(anisotropy) {
  const { width, height } = TAG;
  const outline = new Shape();
  const w = width / 2;
  const cut = 0.1;
  const r = 0.035;
  outline.moveTo(-w + r, -height).lineTo(w - r, -height).quadraticCurveTo(w, -height, w, -height + r)
    .lineTo(w, -cut).lineTo(w - cut, 0).lineTo(-w + cut, 0).lineTo(-w, -cut).lineTo(-w, -height + r)
    .quadraticCurveTo(-w, -height, -w + r, -height);
  outline.holes.push(new Path().absarc(0, -0.075, 0.032, 0, Math.PI * 2, true));
  const geometry = new ExtrudeGeometry(outline, { depth: 0.016, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 });
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) geometry.attributes.uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 1);
  const face = new MeshPhysicalMaterial({ map: await createTagFace(anisotropy), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const edge = new MeshStandardMaterial({ color: '#a9d351', roughness: 0.5 });
  const brass = new MeshStandardMaterial({ color: BRASS, metalness: 1, envMapIntensity: 1.7, roughness: 0.26 });
  const tag = new Mesh(geometry, [face, edge]);
  tag.castShadow = true;
  const eyelet = solid(new TorusGeometry(0.042, 0.011, 10, 32), brass);
  eyelet.position.set(0, -0.075, 0.018);
  return new Group().add(tag, eyelet);
}

/** @param {number} anisotropy */
async function createBackpack(anisotropy) {
  const root = new Group();
  const weave = createWeave();
  /** @param {string} color @param {string} sheen */
  const cloth = (color, sheen) => new MeshPhysicalMaterial({
    color, roughness: 0.88, bumpMap: weave, bumpScale: 1.1, sheen: 0.55, sheenRoughness: 0.5, sheenColor: sheen
  });
  const shell = cloth(CORAL, '#ffb592');
  const trim = cloth(PINE, '#5f8b74');
  const leather = new MeshPhysicalMaterial({ color: '#b9783f', roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.55 });
  const brass = new MeshStandardMaterial({ color: BRASS, metalness: 1, envMapIntensity: 1.7, roughness: 0.28 });
  const tape = new MeshStandardMaterial({ color: '#12241c', roughness: 0.8 });

  /** Shoulders narrow towards the top, the front bellies out and the cloth sags a little. @param {Vector3} p */
  const sculptBody = p => {
    const up = (p.y + 1) / 2;
    p.x *= 1.03 - 0.17 * up * up;
    p.z *= 1.04 - 0.3 * up * up;
    if (p.z > 0) p.z += 0.07 * Math.cos(p.x * 1.6) * Math.sin(Math.PI * Math.min(1, up * 1.05));
    p.x += 0.012 * Math.sin(p.y * 9 + p.z * 4);
    p.z += 0.012 * Math.sin(p.x * 6 + p.y * 5);
    p.y -= 0.025 * Math.cos(p.x * 2.2) * up;
  };
  const body = solid(cushion(1.5, 2, 0.84, 0.37, sculptBody), shell);
  root.add(body);

  const base = solid(keepBelow(cushion(1.5, 2, 0.84, 0.37, p => { sculptBody(p); p.x *= 1.014; p.z *= 1.02; p.y = (p.y + 1) * 1.0 - 1.008; }), -0.63), trim);
  root.add(base);

  // Anything sewn on is found by casting a ray at the body, so it always sits on the cloth.
  body.updateMatrixWorld(true);
  const ray = new Raycaster();
  /** @param {Vector3} from @param {Vector3} to @param {number} lift @param {Mesh} [surface] */
  const onSurface = (from, to, lift, surface = body) => {
    ray.set(from, to.clone().sub(from).normalize());
    const hit = ray.intersectObject(surface)[0];
    return hit?.face ? hit.point.addScaledVector(hit.face.normal, lift) : to;
  };
  /** @param {number} x @param {number} y @param {number} lift @param {Mesh} [surface] */
  const onFront = (x, y, lift, surface) => onSurface(v(x, y, 4), v(x, y, 0), lift, surface);

  // Binding between shell and base.
  const rim = Array.from({ length: 64 }, (_, i) => {
    const angle = (i / 64) * Math.PI * 2;
    return onSurface(v(Math.cos(angle) * 3, -0.655, Math.sin(angle) * 3), v(0, -0.655, 0), 0.014);
  });
  root.add(cord(rim, 0.019, leather, true));

  // Main zip: tape, two rows of brass teeth, and a slider.
  const zipPath = new CatmullRomCurve3(Array.from({ length: 49 }, (_, i) => {
    const angle = -0.16 + (i / 48) * (Math.PI + 0.32);
    return onSurface(v(Math.cos(angle) * 3, 0.2 + Math.sin(angle) * 3, 0.17), v(0, 0.2, 0.17), 0.004);
  }));
  root.add(solid(new TubeGeometry(zipPath, 120, 0.034, 8), tape));
  const teeth = new InstancedMesh(new BoxGeometry(0.014, 0.018, 0.034), brass, 190);
  const placer = new Object3D();
  for (let i = 0; i < teeth.count; i++) {
    const along = (i + 0.5) / teeth.count;
    const at = zipPath.getPointAt(along);
    const outward = v(at.x, at.y - 0.2, 0).normalize();
    placer.position.copy(at).addScaledVector(outward, 0.032).add(v(0, 0, i % 2 ? 0.007 : -0.007));
    placer.up.copy(outward);
    placer.lookAt(placer.position.clone().add(v(0, 0, 1)));
    placer.updateMatrix();
    teeth.setMatrixAt(i, placer.matrix);
  }
  root.add(teeth);

  // Front pocket with a flap, two leather straps and buckles.
  const pocket = solid(cushion(1.14, 0.84, 0.34, 0.15, p => {
    p.z += 0.05 * Math.cos(p.x * 2.1) * Math.cos(p.y * 2.4);
    p.x *= 1 - 0.05 * (p.y + 0.42);
    p.z += 0.007 * Math.sin(p.x * 9 + p.y * 6);
  }), shell);
  pocket.position.set(0, -0.36, 0.46);
  root.add(pocket);
  const flap = solid(cushion(1.18, 0.4, 0.4, 0.13, p => {
    p.z += 0.055 * Math.cos(p.x * 2.1);
    p.y -= 0.05 * Math.cos(p.x * 2.6) * (p.y < 0 ? 1 : 0);
  }), trim);
  flap.position.set(0, -0.1, 0.465);
  root.add(flap);
  pocket.updateMatrixWorld(true);
  flap.updateMatrixWorld(true);
  for (const x of [-0.33, 0.33]) {
    const points = [0.02, -0.06, -0.14, -0.22].map(y => onFront(x, y, 0.012, flap))
      .concat([-0.36, -0.45, -0.54].map(y => onFront(x, y, 0.014, pocket)));
    root.add(strap(points, 0.1, 0.022, leather));
    const buckle = solid(new TorusGeometry(0.078, 0.014, 8, 4), brass);
    buckle.geometry.rotateZ(Math.PI / 4);
    buckle.scale.set(1.15, 0.95, 1);
    buckle.position.copy(onFront(x, -0.25, 0.035, flap));
    root.add(buckle);
  }

  // Leather patch.
  const patch = new Shape();
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const x = Math.cos(angle) * 0.16;
    const y = Math.sin(angle) * 0.12;
    if (i) patch.lineTo(x, y); else patch.moveTo(x, y);
  }
  const badge = solid(new ExtrudeGeometry(patch.closePath(), { depth: 0.012, bevelSize: 0.01, bevelThickness: 0.006, bevelSegments: 2 }), leather);
  const badgeAt = onFront(-0.3, 0.46, 0.006);
  badge.position.copy(badgeAt);
  badge.rotation.x = -0.1;
  root.add(badge);

  // Haul loop, shoulder straps and the side pocket that holds the bottle.
  const loopY = onSurface(v(0, 4, -0.08), v(0, 0, -0.08), 0).y;
  root.add(strap([v(-0.24, loopY - 0.05, -0.1), v(-0.2, loopY + 0.11, -0.1), v(0, loopY + 0.19, -0.1), v(0.2, loopY + 0.11, -0.1), v(0.24, loopY - 0.05, -0.1)], 0.1, 0.045, leather));
  for (const side of [-1, 1]) {
    root.add(strap([v(side * 0.3, 0.72, -0.3), v(side * 0.52, 0.66, -0.58), v(side * 0.74, 0.1, -0.68), v(side * 0.82, -0.48, -0.52), v(side * 0.66, -0.8, -0.26)], 0.19, 0.05, trim));
  }

  // The luggage tag hangs from a brass ring on the zip slider and swings freely.
  const sliderAt = zipPath.getPointAt(0.3);
  const slider = solid(new BoxGeometry(0.09, 0.06, 0.13), brass);
  slider.position.copy(sliderAt).add(v(0.02, 0.03, 0.02));
  slider.rotation.z = -0.7;
  root.add(slider);
  const pivot = new Group();
  const tagAt = onFront(TAG.x, TAG.y, 0.055);
  pivot.position.copy(tagAt);
  // Lean the tag out by the steepest slope beneath it, so it lies against the cloth instead of cutting in.
  let lean = 0;
  for (const dx of [-0.24, 0, 0.24]) {
    for (let dy = 0.1; dy <= TAG.height; dy += 0.08) {
      lean = Math.max(lean, (onFront(TAG.x + dx, TAG.y - dy, 0.03).z - tagAt.z) / dy);
    }
  }
  pivot.rotation.x = -Math.atan(lean);
  root.add(cord([slider.position.clone().add(v(0, 0, 0.05)), slider.position.clone().lerp(pivot.position, 0.5).add(v(0.03, 0.03, 0.09)), pivot.position.clone()], 0.012, leather));
  const ring = solid(new TorusGeometry(0.05, 0.009, 8, 28), brass);
  ring.position.y = -0.035;
  ring.rotation.y = 0.6;
  const tag = await createTag(anisotropy);
  tag.position.z = 0.01;
  pivot.add(ring, tag);
  root.add(pivot);

  root.position.y = 1.008;
  return { root, pivot };
}

function createBottle() {
  const steel = new MeshPhysicalMaterial({ color: '#dfe7dc', roughness: 0.34, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const cap = new MeshStandardMaterial({ color: PINE, roughness: 0.55 });
  const band = new MeshStandardMaterial({ color: LIME, roughness: 0.5 });
  const profile = [[0, 0], [0.17, 0], [0.19, 0.02], [0.19, 0.74], [0.18, 0.82], [0.13, 0.91], [0.115, 0.95], [0.115, 1]].map(([x, y]) => new Vector2(x, y));
  const bottle = new Group();
  const lid = solid(new CylinderGeometry(0.135, 0.135, 0.15, 40), cap);
  lid.position.y = 1.06;
  const stripe = solid(new CylinderGeometry(0.1925, 0.1925, 0.09, 48, 1, true), band);
  stripe.position.y = 0.3;
  const loop = solid(new TorusGeometry(0.075, 0.016, 10, 28, Math.PI), cap);
  loop.position.y = 1.13;
  bottle.add(solid(new LatheGeometry(profile, 56), steel), lid, stripe, loop);
  return bottle;
}

function createNotebook() {
  const cover = new MeshStandardMaterial({ color: '#31585a', roughness: 0.62 });
  const pages = new MeshStandardMaterial({ color: '#f5efdc', roughness: 0.9 });
  const elastic = new MeshStandardMaterial({ color: CORAL, roughness: 0.7 });
  const book = new Group();
  for (const y of [0.012, 0.118]) {
    const board = solid(new BoxGeometry(0.62, 0.02, 0.84), cover);
    board.position.y = y;
    book.add(board);
  }
  const block = solid(new BoxGeometry(0.58, 0.09, 0.8), pages);
  block.position.set(0.008, 0.065, 0);
  const spine = solid(new BoxGeometry(0.02, 0.126, 0.84), cover);
  spine.position.set(-0.31, 0.065, 0);
  const band = solid(new BoxGeometry(0.035, 0.134, 0.85), elastic);
  band.position.set(0.2, 0.065, 0);
  book.add(block, spine, band);
  return book;
}

function createKeys() {
  const brass = new MeshStandardMaterial({ color: BRASS, metalness: 1, envMapIntensity: 1.7, roughness: 0.3 });
  const steel = new MeshStandardMaterial({ color: '#c9cfcb', metalness: 1, roughness: 0.32 });
  const shape = new Shape().absarc(0, 0, 0.085, 0.3, Math.PI * 2 - 0.3, false);
  shape.lineTo(0.25, -0.025).lineTo(0.27, -0.05).lineTo(0.29, -0.025).lineTo(0.31, -0.052).lineTo(0.34, -0.025).lineTo(0.37, 0).lineTo(0.34, 0.025);
  shape.holes.push(new Path().absarc(-0.035, 0, 0.022, 0, Math.PI * 2, true));
  const geometry = new ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 });
  const keys = new Group();
  const ring = solid(new TorusGeometry(0.1, 0.01, 8, 40), steel);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.012;
  keys.add(ring);
  [[0.25, brass], [-0.5, steel]].forEach(([angle, material], i) => {
    const key = solid(geometry, /** @type {MeshStandardMaterial} */ (material));
    key.rotation.set(-Math.PI / 2, 0, /** @type {number} */ (angle));
    key.position.set(Math.cos(/** @type {number} */ (angle)) * 0.12, 0.008 + i * 0.02, -Math.sin(/** @type {number} */ (angle)) * 0.12);
    keys.add(key);
  });
  return keys;
}

/**
 * The staged subject: a found backpack with its claim tag, on a plinth with a few other lost things.
 * @param {{ anisotropy: number, model?: Group }} options
 */
export async function createDesk({ anisotropy, model }) {
  const root = new Group();
  const surfaceY = -1.02;
  const plinthProfile = [[0, -0.16], [1.5, -0.16], [1.54, -0.13], [1.54, -0.03], [1.51, 0], [0, 0]].map(([x, y]) => new Vector2(x, y));
  const plinth = solid(new LatheGeometry(plinthProfile, 128), new MeshStandardMaterial({ color: PAPER, roughness: 0.82, side: DoubleSide }));
  plinth.castShadow = false;
  plinth.position.y = surfaceY;
  root.add(plinth);

  const subject = new Group();
  subject.position.y = surfaceY;
  root.add(subject);

  /** @type {Group | null} */
  let pivot = null;
  const focus = new Vector3(0, 0.1, 0.4);
  if (model) {
    subject.add(model);
  } else {
    const backpack = await createBackpack(anisotropy);
    const bottle = createBottle();
    bottle.position.set(1.02, 0, -0.12);
    const notebook = createNotebook();
    notebook.position.set(-1.02, 0, -0.28);
    notebook.rotation.y = 0.35;
    const keys = createKeys();
    keys.position.set(-0.3, 0, 1.06);
    keys.rotation.y = 0.5;
    subject.add(backpack.root, bottle, notebook, keys);
    pivot = backpack.pivot;
    root.updateMatrixWorld(true);
    pivot.getWorldPosition(focus);
    focus.y -= 0.32;
  }

  let angle = 0.35;
  let velocity = 0;
  return {
    root,
    surfaceY,
    focus,
    /**
     * Steps the tag as a damped pendulum, pushed by how fast the camera orbits.
     * @param {number} dt @param {number} push
     * @returns {boolean} whether it is still moving
     */
    update(dt, push) {
      if (!pivot) return false;
      velocity += (-38 * angle - 2.6 * velocity + push * 3.2) * dt;
      angle = Math.max(-0.5, Math.min(0.5, angle + velocity * dt));
      pivot.rotation.z = angle;
      return Math.abs(angle) + Math.abs(velocity) > 0.002;
    }
  };
}
