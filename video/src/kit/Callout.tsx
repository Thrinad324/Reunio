import { useVideoConfig } from 'remotion';
import { Vector3 } from 'three';
import type { Vec3 } from './camera';
import { useFilm } from './Stage';
import { at, clamp01, ease, type Cue } from './timing';

export const FONT = "'Archivo', 'Noto Sans Telugu', sans-serif";

/**
 * A label pinned to a point in the 3D scene. The line draws from the object to
 * the label, then the label opens, starting on the spoken cue.
 * `offset` is in pixels at 1080p, from the pinned point to the label's near edge.
 */
export const Callout = ({ name, from, until, point, offset, title, detail, ink = '#16211f', paper = '#fffdf7', accent = '#0b7a6b' }: {
  name: string; from: Cue; until?: Cue; point: Vec3; offset: [number, number]; title: string; detail?: string;
  ink?: string; paper?: string; accent?: string;
}) => {
  const { t, timing, camera } = useFilm();
  const { width, height } = useVideoConfig();
  const start = at(timing, from), end = until ? at(timing, until) : Infinity;
  if (t < start || t > end + 0.25) return null;
  const line = ease((t - start) / 0.35), open = ease((t - start - 0.15) / 0.35), gone = clamp01((t - end) / 0.25);
  const p = new Vector3(...point).project(camera);
  if (p.z > 1) return null;
  const unit = Math.min(width, height) / 1080;
  const x = ((p.x + 1) / 2) * width, y = ((1 - p.y) / 2) * height;
  const lx = x + offset[0] * unit, ly = y + offset[1] * unit, left = offset[0] < 0;
  return (
    <div style={{ opacity: 1 - gone }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <line x1={x} y1={y} x2={x + (lx - x) * line} y2={y + (ly - y) * line} stroke={paper} strokeWidth={7 * unit} strokeLinecap="round" />
        <line x1={x} y1={y} x2={x + (lx - x) * line} y2={y + (ly - y) * line} stroke={accent} strokeWidth={3.5 * unit} strokeLinecap="round" />
        <circle cx={x} cy={y} r={9 * unit * line} fill={accent} stroke={paper} strokeWidth={3 * unit} />
      </svg>
      <div
        data-label={name} data-anchor={`${x},${y}`}
        style={{
          position: 'absolute', left: left ? undefined : lx, right: left ? width - lx : undefined, top: ly, transform: `translateY(-50%)`,
          clipPath: left ? `inset(0 0 0 ${(1 - open) * 100}%)` : `inset(0 ${(1 - open) * 100}% 0 0)`,
          background: paper, padding: `${16 * unit}px ${26 * unit}px`, borderRadius: 8 * unit,
          fontFamily: FONT, color: ink, whiteSpace: 'nowrap',
        }}
      >
        <div data-text style={{ fontSize: 42 * unit, fontWeight: 700, lineHeight: 1.15 }}>{title}</div>
        {detail ? <div data-text style={{ fontSize: 30 * unit, fontWeight: 500, lineHeight: 1.3 }}>{detail}</div> : null}
      </div>
    </div>
  );
};
