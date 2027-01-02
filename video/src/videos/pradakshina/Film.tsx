import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { Callout } from '../../kit/Callout';
import type { Shot } from '../../kit/camera';
import { Captions } from '../../kit/Captions';
import { Stage, useFilm, type FilmProps } from '../../kit/Stage';
import type { Timing } from '../../kit/timing';
import { FRONT, PX } from './path';
import { createWorld } from './world';
import data from './timing.json';

export const timing: Timing = data;

const shots: Shot[] = [
  { cue: 'hook', pos: [8, 15, 23], target: [0.6, 2.2, 1], fov: 44, blur: 0.12, drift: 0.07 },
  { cue: 'ring-0.2', pos: [12.5, 11, 14], target: [2.4, 1.6, 0.4], fov: 44, glide: 2.2, blur: 0.15, drift: 0.06 },
  { cue: 'stop-0.3', pos: [8.3, 2.9, 5.2], target: [4.3, 1.0, -0.7], fov: 42, blur: 0.5, drift: 0.06 },
  { cue: 'why', pos: [3.4, 4.4, 22], target: [0, 4.0, 0], fov: 42, blur: 0.15 },
  { cue: 'pour-0.9', pos: [1.5, 2.9, 7.2], target: [0, 1.75, 0], fov: 42, glide: 1.8, blur: 0.45 },
  { cue: 'peetham', pos: [2.5, 3.1, 5.8], target: [0.9, 1.05, 0], fov: 42, glide: 1.5, blur: 0.45 },
  { cue: 'wall', pos: [4.7, 2.5, 6.6], target: [3.0, 0.95, 0], fov: 42, glide: 1.5, blur: 0.4 },
  { cue: 'drain', pos: [7.4, 4.5, 8.4], target: [4.6, 0.5, 0], fov: 44, glide: 1.6, blur: 0.35 },
  // A lamp in front is sharp first, then focus moves to the sacred water.
  { cue: 'sacred', pos: [6.7, 1.35, 2.9], target: [4.2, 0.5, 0], fov: 40, blur: 1, focus: [5.6, 0.1, 0.66], rack: [{ to: [4.0, 0.1, -0.2], from: 'sacred+1.0', over: 1 }] },
  { cue: 'nocross-0.6', pos: [7.9, 1.9, 3.3], target: [4.5, 1.0, -0.7], fov: 42, blur: 0.6 },
  { cue: 'how', pos: [-3.3, 3.2, 14.4], target: [0.1, 1.7, 6], fov: 42, blur: 0.5, focus: [0.3, 1.2, FRONT], rack: [{ to: [0, 1.2, 5.6], from: 'start', over: 0.7 }] },
  { cue: 'walk-0.1', pos: [1.0, 28, 11], target: [1.1, 0, 2.9], fov: 46, glide: 1.3, blur: 0.08, drift: 0.03 },
  { cue: 'halt-0.6', pos: [8.3, 3.1, 4.6], target: [4.4, 1.05, -0.8], fov: 42, blur: 0.55 },
  { cue: 'back+0.4', pos: [1.0, 28, 11], target: [1.1, 0, 2.9], fov: 46, blur: 0.08, drift: 0.03 },
  { cue: 'second', pos: [4.6, 19, 12.5], target: [2.2, 0, 2.6], fov: 46, glide: 1.4, blur: 0.15, drift: 0.04 },
  { cue: 'done-0.1', pos: [-3.3, 3.0, 15.2], target: [0, 2.2, 5], fov: 44, blur: 0.4 },
  { cue: 'above', pos: [0.9, 31, 7.5], target: [1.0, 0, 2.3], fov: 44, blur: 0.05, drift: 0.04, dollyZoom: { toFov: 54, from: 'moon+0.4', over: 2.2 } },
  { cue: 'end', pos: [-2.6, 1.9, 21], target: [1.0, 5.6, 0], fov: 46, blur: 0.15 },
  { cue: 'last', pos: [8.9, 2.5, 5.4], target: [4.4, 1.5, -1], fov: 44, blur: 0.5 },
];

const World = () => {
  const { t } = useFilm();
  const { gl, scene } = useThree();
  const world = useMemo(() => createWorld(gl, timing), [gl]);
  useLayoutEffect(() => { scene.environment = world.environment; scene.environmentIntensity = 0.5; scene.fog = world.fog; }, [scene, world]);
  useLayoutEffect(() => world.update(t), [world, t]);
  return <primitive object={world.root} />;
};

const BLUE = '#0b6f94', GOLD = '#9a5a08', RED = '#b3261e';
export const PradakshinaFilm = ({ qa }: FilmProps) => (
  <Stage
    qa={qa} timing={timing} shots={shots} background="#141629" lens="cinema" bed="pradakshina/bed.flac"
    overlay={
      <>
        <Callout name="stop" from="stop+0.4" until="why-0.3" point={[PX, 0.15, 0]} offset={[-150, -560]} title="ఇక్కడ ఆగాలి" accent={RED} />
        <Callout name="sanctum" from="open+1.2" until="pour-0.3" point={[0, 1.7, 0.3]} offset={[190, -330]} title="గర్భగుడి" accent={GOLD} />
        <Callout name="abhisheka" from="pour+0.5" until="peetham-0.1" point={[0.05, 1.98, 0.03]} offset={[150, -230]} title="అభిషేకం" accent={BLUE} />
        <Callout name="peetham" from="peetham+0.3" until="wall+0.2" point={[0.75, 1.04, 0.7]} offset={[150, -330]} title="పానవట్టం" accent={GOLD} />
        <Callout name="north" from="wall+1.2" until="drain-0.1" point={[3.1, 1.0, 0.1]} offset={[70, -330]} title="ఉత్తరం వైపు" accent={BLUE} />
        <Callout name="somasutra" from="name" until="sacred-0.3" point={[4.9, 0.12, 0]} offset={[-60, -420]} title="సోమసూత్రం" detail="అభిషేక జలం వెళ్ళే దారి" accent={BLUE} />
        <Callout name="nocross" from="nocross+0.3" until="how-0.3" point={[4.5, 0.12, 0]} offset={[10, -560]} title="దాటకూడదు" accent={RED} />
        <Callout name="nandi" from="start" until="start+1.4" point={[0, 1.35, 5.3]} offset={[-90, -330]} title="నంది" detail="ఇక్కడే మొదలు" accent={GOLD} />
        <Callout name="right" from="side+0.9" until="halt-0.9" point={[0, 1.9, 0]} offset={[-130, -440]} title="గుడి కుడి వైపు" accent={GOLD} />
        <Callout name="halt" from="halt" until="back" point={[PX, 0.15, 0]} offset={[-150, -560]} title="ఆగండి" accent={RED} />
        <Callout name="return" from="back+0.8" until="other-0.1" point={[-PX, 0.1, 1]} offset={[40, -640]} title="వచ్చిన దారిలోనే" accent={BLUE} />
        <Callout name="other" from="second+0.9" until="home+0.6" point={[PX, 0.1, 1.05]} offset={[-130, -520]} title="రెండో వైపు" accent={BLUE} />
        <Callout name="crescent" from="moon+2.3" until="end-0.3" point={[-2.05, 11.4, 3.7]} offset={[60, -480]} title="చంద్రవంక" accent={GOLD} />
        <Captions />
      </>
    }
  >
    <World />
  </Stage>
);
