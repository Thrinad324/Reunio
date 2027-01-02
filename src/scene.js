import {
  ACESFilmicToneMapping, Group, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene,
  Spherical, Vector3, WebGLRenderer
} from 'three';
import { disposeTree, loadModel } from './scene/assets.js';
import { createDesk } from './scene/desk.js';
import { ContactShadow, createStudio } from './scene/studio.js';
import { createChoreography } from './scene/choreography.js';

const FOV = 26;
const MAX_DPR = 2;
/** Radius of the sphere every camera distance is measured against, in scene units. */
const SUBJECT_RADIUS = 1.62;

/** Frame-rate independent damping. @param {number} from @param {number} to @param {number} rate @param {number} dt */
const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

/**
 * @typedef {object} SceneOptions
 * @property {string} [modelUrl] .glb/.gltf that replaces the built-in backpack
 * @property {boolean} [reducedMotion] draw one still frame, with no scroll, pointer or intro motion
 * @property {(ratio: number) => void} [onProgress]
 * @property {() => void} [onLost] called when the GPU context is lost and the scene has been removed
 */

/**
 * Mounts the scene in `host` and resolves once the first frame is on screen.
 * @param {HTMLElement} host
 * @param {SceneOptions} [options]
 * @returns {Promise<{ dispose: () => void }>}
 */
export async function mountScene(host, options = {}) {
  const { modelUrl, reducedMotion = false, onProgress = () => {}, onLost = () => {} } = options;

  // A software-rendered context would make the whole page stutter, so let it fail to the illustration.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
  renderer.toneMapping = modelUrl ? ACESFilmicToneMapping : NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'scene-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  const stage = new Group();
  scene.add(stage);

  /** @type {Array<() => void>} */
  const cleanup = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cleanup.reverse().forEach(release => release());
    disposeTree(scene);
    renderer.dispose();
    canvas.remove();
  };

  try {
    const studio = createStudio(renderer, scene);
    cleanup.push(studio.dispose);
    onProgress(0.3);

    const desk = await createDesk({
      anisotropy: renderer.capabilities.getMaxAnisotropy(),
      model: modelUrl ? await loadModel(modelUrl, ratio => onProgress(0.3 + ratio * 0.5)) : undefined
    });
    stage.add(desk.root);
    onProgress(0.85);

    const contact = new ContactShadow(3.6, 1.1);
    contact.group.position.y = desk.surfaceY + 0.002;
    stage.add(contact.group);
    contact.update(renderer, scene);
    cleanup.push(() => contact.dispose());

    // The choreography writes to `shot`; the camera eases towards it every frame.
    const shot = { azimuth: -0.42, elevation: 0.2, distance: 1, x: 0, y: 0, z: 0, lift: 0, turn: 0 };
    const view = { ...shot };
    const pointer = { x: 0, y: 0 };
    const target = new Vector3();
    const orbit = new Spherical();
    let fitDistance = 8;
    let dirty = true;
    let visible = true;
    let pixelRatio = Math.min(devicePixelRatio || 1, MAX_DPR);

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      // Fit to whichever side is shorter (the vmin of the panel), so nothing is cropped on phones.
      const halfAngle = Math.min((FOV * Math.PI) / 360, Math.atan(Math.tan((FOV * Math.PI) / 360) * camera.aspect));
      fitDistance = SUBJECT_RADIUS / Math.sin(halfAngle);
      dirty = true;
    };

    const placeCamera = () => {
      target.set(view.x, view.y, view.z);
      orbit.set(fitDistance * view.distance, Math.PI / 2 - view.elevation, view.azimuth);
      camera.position.setFromSpherical(orbit).add(target);
      camera.lookAt(target);
      stage.position.y = view.lift;
      stage.rotation.y = view.turn;
    };

    const draw = () => {
      placeCamera();
      renderer.render(scene, camera);
      dirty = false;
    };

    /** @type {(keyof typeof view)[]} */
    const keys = ['azimuth', 'elevation', 'distance', 'x', 'y', 'z', 'lift', 'turn'];
    let slowFrames = 0;
    /** @param {number} dt seconds */
    const frame = dt => {
      if (!visible || disposed) return;
      const step = Math.min(dt, 0.05);
      let moved = 0;
      const before = view.azimuth;
      for (const key of keys) {
        const goal = shot[key] + (key === 'azimuth' ? pointer.x * 0.16 : key === 'elevation' ? pointer.y * 0.07 : 0);
        const next = damp(view[key], goal, 6, step);
        moved += Math.abs(next - view[key]);
        view[key] = next;
      }
      const swinging = desk.update(step, (view.azimuth - before) / Math.max(step, 0.001));
      // Render on demand: once everything has settled the GPU goes idle.
      if (moved < 0.00004 && !swinging && !dirty) return;
      draw();
      slowFrames = dt > 0.034 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 45 && pixelRatio > 1) {
        pixelRatio = 1;
        slowFrames = 0;
        resize();
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      // Setting the size clears the canvas, so redraw in the same frame to avoid a flash.
      if (!disposed) draw();
    });
    cleanup.push(() => resizeObserver.disconnect());

    const onContextLost = () => { dispose(); onLost(); };
    canvas.addEventListener('webglcontextlost', onContextLost);
    cleanup.push(() => canvas.removeEventListener('webglcontextlost', onContextLost));

    const choreography = createChoreography({ host, shot, focus: desk.focus, pointer, frame, reducedMotion });
    cleanup.push(choreography.dispose);
    Object.assign(view, shot);

    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    visibility.observe(host);
    cleanup.push(() => visibility.disconnect());

    resize();
    await renderer.compileAsync(scene, camera);
    host.prepend(canvas);
    resizeObserver.observe(host);
    draw();
    onProgress(1);
    choreography.play();
    return { dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
