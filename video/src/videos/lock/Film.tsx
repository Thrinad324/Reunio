import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace, type BufferGeometry } from 'three';
import { Callout } from '../../kit/Callout';
import type { Shot, Vec3 } from '../../kit/camera';
import { Stage, useFilm, type FilmProps } from '../../kit/Stage';
import { ramp, type Timing } from '../../kit/timing';
import { barrelParts, CEILING, DRIVER, housingParts, keyShape, pinAt, PINS, RIGHT, LEFT, SHEAR, spring } from './mechanism';
import data from './timing.json';

export const timing: Timing = data;
const BOARD: Vec3 = [4.4, 2.1, -7];

const shots: Shot[] = [
  { cue: 'hook', pos: [3.4, 2.6, 8.4], target: [-0.1, 1, 0], fov: 38, blur: 0.5 },
  { cue: 'split', pos: [-1.2, 1.7, 5.2], target: [0.1, 1.25, 0], fov: 36, glide: 1.2, blur: 0.3 },
  { cue: 'shear', pos: [0.9, 1.3, 7], target: [0.55, SHEAR, 0], fov: 30, glide: 1, blur: 0.3, drift: 0.03, dollyZoom: { toFov: 52, from: 'shear+0.6', over: 2 } },
  { cue: 'key', pos: [-3, 2.3, 8], target: [-0.7, 0.8, 0], fov: 38, glide: 1.2, blur: 0.35 },
  { cue: 'lift', pos: [0.8, 1.9, 7.4], target: [0.4, 1, 0], fov: 38, glide: 1.4, blur: 0.3 },
  { cue: 'rotate', pos: [3.2, 2.9, 9], target: [1.1, 1.1, 0], fov: 42, glide: 1.1, blur: 0.5, focus: [0, 1, 0], rack: [{ to: BOARD, from: 'door-0.2', over: 0.8 }] },
];

/** The sketch behind the lock: a door edge with its bolt. */
const Board = () => {
  const { t } = useFilm();
  const open = ramp(timing, t, 'door', 1.1);
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 960;
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
    return map;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useMemo(() => {
    const g = (texture.image as HTMLCanvasElement).getContext('2d')!;
    g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 1280, 960);
    g.lineWidth = 14; g.lineJoin = 'round'; g.strokeStyle = '#2b3a37';
    g.fillStyle = '#d9a86a'; g.fillRect(90, 90, 610, 780); g.strokeRect(90, 90, 610, 780);
    g.fillStyle = '#b9c3bf'; g.fillRect(790, 90, 400, 780); g.strokeRect(790, 90, 400, 780);
    g.fillStyle = '#f4efe2'; g.fillRect(790, 400, 190, 160); g.strokeRect(790, 400, 190, 160);
    const x = 560 - 250 * open;
    g.fillStyle = open > 0.5 ? '#0b7a6b' : '#c2452d'; g.fillRect(x, 420, 370, 120); g.strokeRect(x, 420, 370, 120);
    g.fillStyle = '#2b3a37'; g.beginPath(); g.arc(250, 660, 46, 0, 7); g.fill();
    texture.needsUpdate = true;
  }, [texture, open]);
  return (
    <mesh position={BOARD}>
      <planeGeometry args={[7.2, 5.4]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
};

const Parts = ({ parts, color, metalness, roughness }: { parts: BufferGeometry[]; color: string; metalness: number; roughness: number }) => (
  <>{parts.map((g, i) => <mesh key={i} geometry={g} castShadow receiveShadow><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} /></mesh>)}</>
);

const Lock = () => {
  const { t } = useFilm();
  const housing = useMemo(housingParts, []), barrel = useMemo(barrelParts, []), key = useMemo(keyShape, []);
  // The key slides in on "Slide" and seats on "lift", when every pin meets the line.
  const out = 6 * (1 - ramp(timing, t, 'key', timing.cues.lift! - timing.cues.key! + 0.9));
  const turn = ramp(timing, t, 'rotate', 1.3) * 0.7;
  const glow = ramp(timing, t, 'shear', 0.5);
  const free = ramp(timing, t, 'lift+0.7', 0.4);
  const show = ramp(timing, t, 'key-0.1', 0.3);
  return (
    <>
      <Parts parts={housing} color="#5d6f78" metalness={0.55} roughness={0.5} />
      {PINS.map((x, i) => {
        const p = pinAt(i, out);
        return (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, p.split + DRIVER / 2 + 0.004, 0]} castShadow>
              <cylinderGeometry args={[0.2, 0.2, DRIVER - 0.008, 32]} />
              <meshStandardMaterial color="#3f86c9" metalness={0.35} roughness={0.35} />
            </mesh>
            <mesh position={[0, p.top, 0]} geometry={spring(CEILING - p.top)} castShadow>
              <meshStandardMaterial color="#e6ebec" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        );
      })}
      <group rotation-x={turn}>
        <Parts parts={barrel} color="#d8a640" metalness={0.6} roughness={0.42} />
        {PINS.map((x, i) => {
          const p = pinAt(i, out);
          return (
            <group key={x} position={[x, p.base, 0]}>
              <mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.2, 0.07, 0.12, 32]} /><meshStandardMaterial color="#d2532f" metalness={0.3} roughness={0.4} /></mesh>
              <mesh position={[0, (p.length + 0.12) / 2 - 0.002, 0]} castShadow><cylinderGeometry args={[0.2, 0.2, p.length - 0.124, 32]} /><meshStandardMaterial color="#d2532f" metalness={0.3} roughness={0.4} /></mesh>
            </group>
          );
        })}
        {show > 0 ? (
          <group position={[-out, 0, 0]}>
            <mesh geometry={key} castShadow><meshStandardMaterial color="#eef1ee" metalness={0.75} roughness={0.28} /></mesh>
            <mesh position={[LEFT - 2.1, -0.12, 0]} rotation-x={Math.PI / 2} castShadow>
              <cylinderGeometry args={[1, 1, 0.2, 48]} /><meshStandardMaterial color="#27413c" roughness={0.6} />
            </mesh>
          </group>
        ) : null}
      </group>
      <mesh position={[0, SHEAR, 0.24]} scale={[glow, 1, 1]}>
        <boxGeometry args={[RIGHT - LEFT + 0.5, 0.022, 0.012]} />
        <meshBasicMaterial color={free > 0.5 ? '#14c9a6' : '#ff3b2f'} toneMapped={false} transparent opacity={glow} />
      </mesh>
    </>
  );
};

const Set = () => (
  <>
    <directionalLight position={[4, 8, 9]} intensity={2.4} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
      shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-4} />
    <directionalLight position={[-7, 4, 3]} intensity={0.9} color="#cfe3ff" />
    <mesh rotation-x={-Math.PI / 2} position={[0, -1.46, 0]} receiveShadow>
      <planeGeometry args={[80, 80]} /><meshStandardMaterial color="#cdd8d2" roughness={0.95} />
    </mesh>
  </>
);

const set = pinAt(2, 9), seated = pinAt(4, 0);
export const LockFilm = ({ qa }: FilmProps) => (
  <Stage
    qa={qa} timing={timing} shots={shots} background="#dfe7e1"
    overlay={
      <>
        <Callout name="pins" from="pins" until="split-0.1" point={[0.8, pinAt(3, 9).top - 0.3, 0.2]} offset={[330, -170]} title="Five pins" detail="all that holds it shut" />
        <Callout name="driver" from="split+0.3" until="shear-0.2" point={[0, set.top - 0.3, 0.2]} offset={[430, -60]} title="Upper half" accent="#2566a3" />
        <Callout name="lower" from="split+0.7" until="shear-0.2" point={[0, set.split - 0.35, 0.2]} offset={[430, 120]} title="Lower half" accent="#b03c1c" />
        <Callout name="spring" from="springs" until="shear-0.2" point={[-0.8, 2.3, 0.14]} offset={[-330, -60]} title="Spring" detail="pushes down" />
        <Callout name="line" from="shear+0.7" until="key-0.1" point={[RIGHT, SHEAR, 0.24]} offset={[50, -190]} title="Shear line" detail="pins cross it: stuck" accent="#c2291e" />
        <Callout name="level" from="lift+0.8" until="turn+0.3" point={[1.6, seated.split, 0.24]} offset={[250, -170]} title="All level" detail="splits on the line" />
        <Callout name="barrel" from="rotate+0.3" until="door-0.1" point={[1.2, 0.4, 0.8]} offset={[240, 200]} title="Barrel turns" />
        <Callout name="bolt" from="door+0.5" point={[BOARD[0] - 0.1, BOARD[1] + 0.3, BOARD[2]]} offset={[60, -190]} title="Bolt slides back" />
      </>
    }
  >
    <Set /><Board /><Lock />
  </Stage>
);
