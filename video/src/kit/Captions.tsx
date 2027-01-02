import { useVideoConfig } from 'remotion';
import { FONT } from './Callout';
import { useFilm } from './Stage';
import type { Word } from './timing';

const chunk = (words: Word[], most: number) => {
  const out: Word[][] = [];
  for (const w of words) {
    const line = out.at(-1), last = line?.at(-1);
    const full = !line || last!.beat !== w.beat || /[.?!,]$/.test(last!.text) || line.length >= 4 || [...line, w].map((x) => x.text).join(' ').length > most;
    if (full) out.push([w]); else line.push(w);
  }
  return out;
};

/** Short captions that light up word by word with the voice, for viewers with the sound off. */
export const Captions = ({ most = 24, bottom = 0.15 }: { most?: number; bottom?: number }) => {
  const { t, timing } = useFilm();
  const { width, height } = useVideoConfig();
  const lines = chunk(timing.words, most), unit = Math.min(width, height) / 1080;
  const i = lines.filter((l) => l[0]!.start - 0.06 <= t).length - 1, line = lines[i];
  if (!line || t > Math.min(line.at(-1)!.end + 0.5, lines[i + 1]?.[0]!.start ?? Infinity)) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: height * bottom, display: 'flex', justifyContent: 'center' }}>
      <div data-label="caption" style={{ background: 'rgb(22, 15, 12)', borderRadius: 14 * unit, padding: `${14 * unit}px ${30 * unit}px`, fontFamily: FONT, fontWeight: 700, fontSize: 56 * unit, lineHeight: 1.4, whiteSpace: 'nowrap' }}>
        {line.map((w, k) => <span key={k} data-text style={{ color: t >= w.start - 0.03 && t < (line[k + 1]?.start ?? Infinity) ? '#ffc93c' : '#fff6e6' }}>{w.text}{k < line.length - 1 ? ' ' : ''}</span>)}
      </div>
    </div>
  );
};
