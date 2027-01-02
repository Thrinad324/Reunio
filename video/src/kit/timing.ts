export type Word = { text: string; start: number; end: number; beat: string; estimated?: boolean };
export type Timing = {
  engine: string; voice: string; duration: number; audio: string;
  cues: Record<string, number>;
  beats: { id: string; start: number; end: number; text: string }[];
  words: Word[];
};

/** A moment in the narration: a cue name, optionally shifted: "lift", "lift+0.4", "lift-0.2". */
export type Cue = string;

/** Seconds at which a cue is spoken. Unknown names throw, so a beat can never drift off the voice. */
export const at = (timing: Timing, cue: Cue): number => {
  const m = /^([A-Za-z][\w-]*?)([+-]\d+(?:\.\d+)?)?$/.exec(cue);
  const base = m ? timing.cues[m[1]!] : undefined;
  if (base === undefined) throw new Error(`Unknown cue "${cue}". The script has: ${Object.keys(timing.cues).join(', ')}`);
  return base + Number(m![2] ?? 0);
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Smootherstep: zero speed and zero acceleration at both ends. */
export const ease = (x: number) => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
/** 0 to 1, starting when a cue is spoken and lasting `over` seconds. */
export const ramp = (timing: Timing, t: number, cue: Cue, over = 0.8) => ease((t - at(timing, cue)) / over);
