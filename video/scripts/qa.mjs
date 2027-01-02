// Storyboard check: npm run qa -- <slug>
// Renders a frame after every spoken cue and between beats, measures the labels,
// Add cue names to re-check only those after a small fix: npm run qa -- <slug> start front
// checks pacing and camera motion, and writes out/<slug>/storyboard.jpg to look at.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openBrowser, renderStill } from '@remotion/renderer';
import { browser, open, root } from './common.mjs';

const [slug, ...only] = process.argv.slice(2);
const { timing, serveUrl, composition, inputProps } = await open(slug, { qa: true });
const { fps, width, height, durationInFrames } = composition;
const dir = path.join(root, 'out', slug, only.length ? 'recheck' : 'storyboard');
for (const c of only) if (!(c in timing.cues)) throw new Error(`No cue called "${c}"`);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const moments = Object.entries(timing.cues).sort((a, b) => a[1] - b[1]);
const wanted = new Map([['opening', 0]]);
moments.forEach(([name, s], i) => {
  const next = moments[i + 1]?.[1] ?? timing.duration;
  wanted.set(`${name}-in`, Math.round((s + Math.min(0.25, (next - s) / 4)) * fps));
  wanted.set(`${name}-held`, Math.round((s + (next - s) * 0.85) * fps));
});
wanted.set('last', durationInFrames - 1);
const jobs = [...wanted].filter(([name]) => !only.length || only.includes(name.replace(/-(in|held)$/, ''))).map(([name, frame], i) => ({ name, frame: Math.min(frame, durationInFrames - 1), file: path.join(dir, `${String(i).padStart(2, '0')}-${name}.jpg`) }));

const problems = [], reports = [];
const queue = [...jobs];
await Promise.all(Array.from({ length: 4 }, async () => {
  const chrome = await openBrowser('chrome', { browserExecutable: browser.browserExecutable, chromiumOptions: browser.chromiumOptions });
  for (let job; (job = queue.shift());) {
    let report;
    await renderStill({ serveUrl, composition, inputProps, frame: job.frame, output: job.file, imageFormat: 'jpeg', jpegQuality: 90, puppeteerInstance: chrome, ...browser,
      onBrowserLog: (l) => { if (l.text.startsWith('QA ')) { const r = JSON.parse(l.text.slice(3)); if (r.frame === job.frame) report = r; } else if (l.type === 'error') problems.push(`${job.name}: ${l.text}`); } });
    if (!report) problems.push(`${job.name}: no measurements came back`);
    else reports.push({ ...job, ...report });
  }
  await chrome.close({ silent: true });
}));

const lum = (css) => { const [r, g, b] = css.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const edge = Math.min(width, height) * 0.04, minText = Math.min(width, height) * 0.026;
for (const r of reports.sort((a, b) => a.frame - b.frame)) {
  const where = `${r.name} (${(r.frame / fps).toFixed(2)} s)`;
  if (r.motion < 1e-4) problems.push(`${where}: the camera is standing still`);
  for (const l of r.labels) {
    if (l.x < edge || l.y < edge || l.x + l.w > width - edge || l.y + l.h > height - edge) problems.push(`${where}: label "${l.name}" leaves the safe area`);
    for (const t of l.text) {
      if (t.px < minText) problems.push(`${where}: label "${l.name}" has ${t.px}px text, under ${minText.toFixed(0)}px`);
      if (contrast(t.color, l.background) < 4.5) problems.push(`${where}: label "${l.name}" has low contrast`);
    }
  }
  r.labels.forEach((a, i) => r.labels.slice(i + 1).forEach((b) => {
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) problems.push(`${where}: labels "${a.name}" and "${b.name}" overlap`);
  }));
  for (const a of r.labels) for (const b of r.labels) {
    if (a !== b && a.anchor && a.anchor[0] > b.x && a.anchor[0] < b.x + b.w && a.anchor[1] > b.y && a.anchor[1] < b.y + b.h) problems.push(`${where}: label "${b.name}" covers the point "${a.name}" is pinned to`);
  }
}
timing.words.slice(1).forEach((w, i) => { const gap = w.start - timing.words[i].end; if (gap > 0.8) problems.push(`${gap.toFixed(2)} s of silence before "${w.text}"`); });
if (timing.words[0].start > 0.6) problems.push('the voice starts late');
if (timing.duration - timing.words.at(-1).end > 2) problems.push('more than 2 s of silence at the end');

const sheet = path.join(root, 'out', slug, only.length ? 'recheck.jpg' : 'storyboard.jpg');
const inputs = jobs.flatMap((j) => ['-i', j.file]);
const cols = width > height ? 3 : 7, cell = width > height ? 640 : 300, rowH = Math.round(cell * height / width);
const scaled = jobs.map((_, i) => `[${i}]scale=${cell}:${rowH}[s${i}]`).join(';');
const layout = jobs.map((_, i) => `${(i % cols) * cell}_${Math.floor(i / cols) * rowH}`).join('|');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', `${scaled};${jobs.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${jobs.length}:layout=${layout}:fill=black`, '-frames:v', '1', sheet]);
writeFileSync(path.join(root, 'out', slug, only.length ? 'recheck.json' : 'qa.json'), JSON.stringify({ problems, reports }, null, 1));
console.log(`${jobs.length} frames in order: ${jobs.map((j) => j.name).join(', ')}`);
if (timing.engine === 'draft') console.log('NOTE: this uses the draft voice. Narrate with a real voice before delivery.');
console.log(problems.length ? `${problems.length} problem(s):\n- ${[...new Set(problems)].join('\n- ')}` : 'Measured checks pass. Now look at the storyboard: crossing geometry, focus and lighting need eyes.');
console.log(sheet);
process.exit(problems.length ? 1 : 0);
