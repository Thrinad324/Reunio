import { PerspectiveCamera, Vector3 } from 'three';
import { at, ease, type Cue, type Timing } from './timing';

export type Vec3 = [number, number, number];
export type Shot = {
  /** The spoken cue on which this shot begins. The first shot always starts at 0. */
  cue: Cue;
  pos: Vec3; target: Vec3; fov: number;
  /** World point that is sharp. Defaults to the target. */
  focus?: Vec3;
  /** Blur strength: 0 is fully sharp, 1 is a strong shallow-focus look. */
  blur?: number;
  /** Seconds taken to travel here from the previous shot. 0 is a hard cut. */
  glide?: number;
  /** Change the lens while holding the target the same size, so the background stretches. */
  dollyZoom?: { toFov: number; from: Cue; over: number };
  /** Move focus to another point without moving the camera. */
  rack?: { to: Vec3; from: Cue; over: number }[];
  /** Radians of orbital drift. It may be lowered, never removed. */
  drift?: number;
};
export type CameraState = { pos: Vector3; target: Vector3; fov: number; focus: number; blur: number };

const MIN_DRIFT = 0.015;
const tan = (fov: number) => Math.tan((fov * Math.PI) / 360);
const depth = (pos: Vector3, target: Vector3, p: Vector3) => p.clone().sub(pos).dot(target.clone().sub(pos).normalize());

const settled = (shot: Shot, start: number, timing: Timing, t: number): CameraState => {
  const target = new Vector3(...shot.target);
  const arm = new Vector3(...shot.pos).sub(target);
  let fov = shot.fov;
  if (shot.dollyZoom) {
    const k = ease((t - at(timing, shot.dollyZoom.from)) / shot.dollyZoom.over);
    fov = shot.fov + (shot.dollyZoom.toFov - shot.fov) * k;
    arm.multiplyScalar(tan(shot.fov) / tan(fov));
  }
  // Two out-of-step waves: yaw and pitch never stop at the same instant, so the
  // camera is always moving. The slow push adds direction to it.
  const drift = Math.max(MIN_DRIFT, shot.drift ?? 0.05);
  const since = t - start;
  arm.applyAxisAngle(new Vector3(0, 1, 0), drift * Math.sin(t * 0.55));
  const side = new Vector3(0, 1, 0).cross(arm).normalize();
  arm.applyAxisAngle(side, drift * 0.45 * Math.cos(t * 0.55));
  arm.multiplyScalar(1 - 0.05 * (1 - Math.exp(-Math.max(0, since) / 6)));
  const pos = target.clone().add(arm);

  let focus = depth(pos, target, new Vector3(...(shot.focus ?? shot.target)));
  for (const r of shot.rack ?? []) {
    focus += (depth(pos, target, new Vector3(...r.to)) - focus) * ease((t - at(timing, r.from)) / r.over);
  }
  return { pos, target, fov, focus, blur: shot.blur ?? 0.35 };
};

const stateOf = (shots: Shot[], starts: number[], i: number, timing: Timing, t: number): CameraState => {
  const shot = shots[i]!, now = settled(shot, starts[i]!, timing, t);
  const k = i === 0 || !shot.glide ? 1 : ease((t - starts[i]!) / shot.glide);
  if (k >= 1) return now;
  const before = stateOf(shots, starts, i - 1, timing, t);
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    pos: before.pos.lerp(now.pos, k), target: before.target.lerp(now.target, k),
    fov: mix(before.fov, now.fov), focus: mix(before.focus, now.focus), blur: mix(before.blur, now.blur),
  };
};

/** The camera at time t. A pure function of time, so frames can render in any order. */
export const cameraAt = (shots: Shot[], timing: Timing, t: number): CameraState => {
  if (!shots.length) throw new Error('A video needs at least one shot');
  const starts = shots.map((s, i) => (i === 0 ? 0 : at(timing, s.cue)));
  starts.forEach((s, i) => { if (i && s <= starts[i - 1]!) throw new Error(`Shot "${shots[i]!.cue}" does not come after the one before it`); });
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1]! <= t) i++;
  return stateOf(shots, starts, i, timing, t);
};

export const applyCamera = (camera: PerspectiveCamera, s: CameraState, aspect: number) => {
  camera.position.copy(s.pos);
  camera.fov = s.fov; camera.aspect = aspect; camera.near = 0.1; camera.far = 120;
  camera.lookAt(s.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
};
