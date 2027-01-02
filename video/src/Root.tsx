import './kit/fonts';
import { Composition, registerRoot } from 'remotion';
import type { ComponentType } from 'react';
import type { FilmProps } from './kit/Stage';
import type { Timing } from './kit/timing';
import { LockFilm, timing as lock } from './videos/lock/Film';

const FPS = 30;
// One line per video. The id is the folder name under src/videos.
const films: { id: string; film: ComponentType<FilmProps>; timing: Timing }[] = [{ id: 'lock', film: LockFilm, timing: lock }];

registerRoot(() => (
  <>
    {films.map(({ id, film, timing }) => (
      <Composition key={id} id={id} component={film} defaultProps={{ qa: false }} durationInFrames={Math.ceil(timing.duration * FPS)} fps={FPS} width={1920} height={1080} />
    ))}
  </>
));
