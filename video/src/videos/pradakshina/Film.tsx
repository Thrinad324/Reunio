import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { continueRender, delayRender } from 'remotion';
import { Callout } from '../../kit/Callout';
import type { Shot } from '../../kit/camera';
import { fontsReady } from '../../kit/fonts';
import { Captions } from '../../kit/Captions';
import { Stage, useFilm, type FilmProps } from '../../kit/Stage';
import type { Timing } from '../../kit/timing';
import { PX } from './path';
import { createWorld } from './world';
import data from './timing.json';

export const timing: Timing = data;

const TOP: Pick<Shot, 'pos' | 'target' | 'fov' | 'blur' | 'drift'> = { pos: [1.0, 28, 11], target: [0.75, 0, 3.3], fov: 49, blur: 0.08, drift: 0.03 };
const shots: Shot[] = [
  { cue: 'hook', pos: [8, 15, 23], target: [0.6, 2.2, 1], fov: 44, blur: 0.12, drift: 0.07 },
  { cue: 'never-0.2', pos: [12.5, 11, 14], target: [2.4, 1.6, 0.4], fov: 44, glide: 2.2, blur: 0.15, drift: 0.06 },
  { cue: 'line-0.2', pos: [8.6, 2.1, 4.4], target: [4.6, 0.7, -0.2], fov: 42, blur: 0.5, drift: 0.08 },
  { cue: 'crowd', pos: [8.9, 3.9, 7.4], target: [4.2, 1.0, -0.8], fov: 42, blur: 0.4, drift: 0.07 },
  { cue: 'mystery', pos: [6.7, 1.35, 2.9], target: [4.2, 0.5, 0], fov: 40, blur: 1, focus: [5.6, 0.1, 0.66], rack: [{ to: [4.0, 0.1, -0.2], from: 'mystery+0.9', over: 1 }] },
  { cue: 'later-0.4', pos: [5.6, 1.9, 4.2], target: [2.9, 1.2, 0], fov: 42, glide: 2.2, blur: 0.6 },
  { cue: 'source', pos: [-0.7, 7.4, 5.2], target: [0, 0, 0.55], fov: 46, blur: 0.35, drift: 0.05 },
  { cue: 'book+0.1', pos: [0.35, 8.0, 4.3], target: [0, 0, 0.45], fov: 42, glide: 2.6, blur: 0.35, drift: 0.05 },
  { cue: 'sage', pos: [0.9, 2.3, 7.4], target: [0, 1.25, -0.3], fov: 40, blur: 0.5, drift: 0.07 },
  { cue: 'nocut-0.3', pos: [0.6, 3.9, 6.0], target: [0, 0.75, 0.5], fov: 41, glide: 1.8, blur: 0.5, drift: 0.06 },
  { cue: 'secret', pos: [3.4, 4.4, 22], target: [0, 4.0, 0], fov: 42, blur: 0.15 },
  { cue: 'pour-0.8', pos: [1.5, 2.9, 7.2], target: [0, 1.75, 0], fov: 42, glide: 1.8, blur: 0.45 },
  { cue: 'offer', pos: [2.5, 3.1, 5.8], target: [0.9, 1.05, 0], fov: 42, glide: 2, blur: 0.45 },
  { cue: 'wall-0.3', pos: [4.7, 2.5, 6.6], target: [3.0, 0.95, 0], fov: 42, glide: 1.5, blur: 0.4 },
  { cue: 'drain', pos: [7.4, 4.5, 8.4], target: [4.6, 0.5, 0], fov: 44, glide: 1.6, blur: 0.35 },
  { cue: 'sacred', pos: [6.4, 1.2, 3.3], target: [3.9, 0.55, 0], fov: 40, blur: 0.9, focus: [5.6, 0.1, 0.66], rack: [{ to: [4.0, 0.1, -0.2], from: 'sacred+0.5', over: 1 }] },
  { cue: 'step-0.6', pos: [7.9, 1.9, 3.3], target: [4.5, 1.0, -0.7], fov: 42, blur: 0.6 },
  { cue: 'start', pos: [-3.3, 3.2, 14.4], target: [0.1, 1.7, 6], fov: 42, blur: 0.4 },
  { cue: 'front+0.6', ...TOP, glide: 1.2 },
  { cue: 'reach+0.9', pos: [8.3, 3.1, 4.6], target: [4.4, 1.05, -0.8], fov: 42, blur: 0.55 },
  { cue: 'back+0.7', ...TOP },
  { cue: 'far+0.3', pos: [4.2, 20, 14.5], target: [1.7, 0, 4.2], fov: 49, glide: 1.4, blur: 0.15, drift: 0.04 },
  { cue: 'means-0.05', pos: [0.9, 31, 7.5], target: [1.0, 0, 2.3], fov: 44, blur: 0.05, drift: 0.04, dollyZoom: { toFov: 54, from: 'that', over: 1.8 } },
  { cue: 'ask', pos: [-1.9, 2.0, 16.8], target: [0.5, 3.9, 4], fov: 51, blur: 0.3 },
  { cue: 'you', pos: [6.6, 2.5, 8.6], target: [4.3, 1.1, -0.8], fov: 42, blur: 0.5, drift: 0.07 },
  { cue: 'orr', pos: [8.9, 2.5, 5.4], target: [4.4, 1.5, -1], fov: 44, blur: 0.5 },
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
// The book is lettered on a canvas, so the font has to arrive before the world is built.
export const PradakshinaFilm = (props: FilmProps) => {
  const [ready, setReady] = useState(false), [hold] = useState(() => delayRender('Lettering the book'));
  useEffect(() => { void fontsReady.then(() => setReady(true)); }, []);
  useEffect(() => { if (ready) continueRender(hold); }, [ready, hold]);
  return ready ? <Picture {...props} /> : null;
};

const Picture = ({ qa }: FilmProps) => (
  <Stage
    qa={qa} timing={timing} shots={shots} background="#141629" lens="cinema" bed="pradakshina/bed.flac"
    overlay={
      <>
        <Callout name="line" from="line+0.4" until="crowd-0.3" point={[4.4, 0.12, 0]} offset={[60, -520]} title="దాటకూడని గీత" accent={RED} />
        <Callout name="agastya" from="sage+0.3" until="nocut-0.4" point={[0.2, 1.95, -0.7]} offset={[90, -300]} title="అగస్త్య మహర్షి" accent={GOLD} />
        <Callout name="abhisheka" from="milk" until="offer" point={[0.05, 1.98, 0.03]} offset={[150, -230]} title="అభిషేకం" accent={BLUE} />
        <Callout name="peetham" from="peetham" until="wall-0.1" point={[0.75, 1.04, 0.7]} offset={[150, -330]} title="లింగపీఠం" accent={GOLD} />
        <Callout name="somasutra" from="name" until="sacred-0.3" point={[4.9, 0.12, 0]} offset={[-60, -420]} title="సోమసూత్రం" detail="అభిషేక జలం వెళ్ళే దారి" accent={BLUE} />
        <Callout name="nocross" from="wrong" until="start-0.3" point={[4.5, 0.12, 0]} offset={[10, -560]} title="దాటకూడదు" accent={RED} />
        <Callout name="nandi" from="start+0.5" until="front+0.35" point={[0, 1.35, 5.3]} offset={[70, -330]} title="ఇక్కడే మొదలు" accent={GOLD} />
        <Callout name="halt" from="halt" until="back+0.4" point={[PX, 0.15, 0]} offset={[-150, -560]} title="ఆగండి" accent={RED} />
        <Callout name="return" from="same" until="far-0.3" point={[-PX, 0.1, 1]} offset={[40, -640]} title="అదే దారిలో వెనక్కి" accent={BLUE} />
        <Callout name="other" from="far+1.5" until="home+0.6" point={[PX, 0.1, 1.05]} offset={[-130, -520]} title="అవతలి వైపు" accent={BLUE} />
        <Callout name="gap" from="broken+0.1" until="that-0.1" point={[PX + 0.3, 0.1, 0]} offset={[-60, -560]} title="సోమసూత్రం" accent={BLUE} />
        <Captions />
      </>
    }
  >
    <World />
  </Stage>
);
