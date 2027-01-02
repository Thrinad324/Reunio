import { useFrame, useThree } from '@react-three/fiber';
import { Audio } from '@remotion/media';
import { ThreeCanvas } from '@remotion/three';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ACESFilmicToneMapping, HalfFloatType, LinearSRGBColorSpace, NoToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Vector2, WebGLRenderTarget, type IUniform } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { applyCamera, cameraAt, type CameraState, type Shot } from './camera';
import { Qa } from './Qa';
import { Post } from '../models/sculpt.js';
import type { Timing } from './timing';

const TimeContext = createContext<{ t: number; timing: Timing; camera: PerspectiveCamera } | null>(null);
/** Narration time in seconds, its timing, and the current camera. Works inside and outside the 3D scene. */
export const useFilm = () => {
  const film = useContext(TimeContext);
  if (!film) throw new Error('useFilm() needs to be inside <Stage>');
  return film;
};

/** Draws the scene through the lens. The only useFrame in the project: it renders, it never animates. */
const Lens = ({ state, width, height }: { state: CameraState; width: number; height: number }) => {
  const { gl, scene, camera } = useThree();
  const rig = useMemo(() => {
    const target = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: 4 });
    const composer = new EffectComposer(gl, target);
    composer.setPixelRatio(1);
    composer.setSize(width, height);
    const bokeh = new BokehPass(scene, camera as PerspectiveCamera, { focus: 1, aperture: 0, maxblur: 0.008 });
    bokeh.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bokeh);
    composer.addPass(new OutputPass());
    return { composer, bokeh };
  }, [gl, scene, camera, width, height]);
  useEffect(() => () => { rig.bokeh.dispose(); rig.composer.dispose(); }, [rig]);
  useEffect(() => {
    const maker = new PMREMGenerator(gl);
    const env = maker.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.45;
    return () => { scene.environment = null; env.dispose(); maker.dispose(); };
  }, [gl, scene]);
  useFrame(() => {
    applyCamera(camera as PerspectiveCamera, state, width / height);
    const lens = rig.bokeh.uniforms as Record<'focus' | 'aperture', IUniform<number>>;
    lens.focus.value = state.focus;
    lens.aperture.value = state.blur * 0.006;
    rig.composer.render();
  }, 1);
  return null;
};

/** Film look: contact shadows, glow round bright things, soft focus and grading in one pass. Needs HDR colours. */
const CinemaLens = ({ state, width, height, t }: { state: CameraState; width: number; height: number; t: number }) => {
  const { gl, scene, camera } = useThree();
  const post = useMemo(() => new Post(gl, width, height), [gl, width, height]);
  useFrame(() => {
    gl.toneMapping = NoToneMapping;
    gl.outputColorSpace = LinearSRGBColorSpace;
    applyCamera(camera as PerspectiveCamera, state, width / height);
    post.render(scene, camera as PerspectiveCamera, { fo: state.focus, ap: state.blur, ex: 1.15, vg: 0.9, tm: t, fade: 1 });
  }, 1);
  return null;
};

export type FilmProps = { qa?: boolean };

/**
 * Voice, camera and lens for one film. `children` is the 3D scene,
 * `overlay` the flat layer of callouts, which stays sharp at any focus.
 */
export const Stage = ({ timing, shots, background, children, overlay, qa, lens = 'studio', bed }: {
  timing: Timing; shots: Shot[]; background: string; children: ReactNode; overlay?: ReactNode;
  lens?: 'studio' | 'cinema';
  /** Music and ambience under the voice, already mixed to the right level. */
  bed?: string;
} & FilmProps) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const state = cameraAt(shots, timing, t);
  const film = { t, timing, camera: applyCamera(new PerspectiveCamera(), state, width / height) };
  const size = useMemo(() => new Vector2(width, height), [width, height]);
  return (
    <AbsoluteFill style={{ backgroundColor: background }}>
      <ThreeCanvas width={size.x} height={size.y} dpr={1} shadows={{ type: PCFShadowMap }} gl={{ antialias: false, toneMapping: ACESFilmicToneMapping }}>
        <color attach="background" args={[background]} />
        <TimeContext.Provider value={film}>{children}</TimeContext.Provider>
        {lens === 'cinema' ? <CinemaLens state={state} width={width} height={height} t={t} /> : <Lens state={state} width={width} height={height} />}
      </ThreeCanvas>
      <TimeContext.Provider value={film}>
        <AbsoluteFill>{overlay}</AbsoluteFill>
      </TimeContext.Provider>
      <Audio src={staticFile(timing.audio)} />
      {bed ? <Audio src={staticFile(bed)} /> : null}
      {qa ? <Qa shots={shots} timing={timing} /> : null}
    </AbsoluteFill>
  );
};
