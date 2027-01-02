import './kit/fonts';
import { Composition, registerRoot } from 'remotion';
import type { ComponentType } from 'react';
import type { FilmProps } from './kit/Stage';
import type { Timing } from './kit/timing';
import { PradakshinaFilm, timing as pradakshina } from './videos/pradakshina/Film';
import { LockFilm, timing as lock } from './videos/lock/Film';

// One line per video. The id is the folder name under src/videos.
const films: { id: string; film: ComponentType<FilmProps>; timing: Timing; fps?: number; size?: [number, number] }[] = [
  { id: 'lock', film: LockFilm, timing: lock },
  { id: 'pradakshina', film: PradakshinaFilm, timing: pradakshina, fps: 24, size: [1080, 1920] },
];

registerRoot(() => (
  <>
    {films.map(({ id, film, timing, fps = 30, size = [1920, 1080] }) => (
      <Composition key={id} id={id} component={film} defaultProps={{ qa: false }} durationInFrames={Math.ceil(timing.duration * fps)} fps={fps} width={size[0]} height={size[1]} />
    ))}
  </>
));
