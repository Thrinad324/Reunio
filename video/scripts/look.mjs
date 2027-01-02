// Quick look at chosen moments: npm run look -- <slug> stop+1 name moon+3 12.5
// Writes out/<slug>/look.jpg plus full-size frames in out/<slug>/look/.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { openBrowser, renderStill } from '@remotion/renderer';
import { browser, open, root } from './common.mjs';

const [slug, ...names] = process.argv.slice(2);
const { timing, serveUrl, composition, inputProps } = await open(slug);
const { fps, width, height, durationInFrames } = composition;
const at = (n) => { const m = n.match(/^([A-Za-z][\w]*)([+-][\d.]+)?$/); if (!m) return Number(n); if (!(m[1] in timing.cues)) throw new Error(`No cue named ${m[1]}`); return timing.cues[m[1]] + Number(m[2] ?? 0); };
const dir = path.join(root, 'out', slug, 'look');
mkdirSync(dir, { recursive: true });
const jobs = names.map((name) => ({ frame: Math.max(0, Math.min(durationInFrames - 1, Math.round(at(name) * fps))), file: path.join(dir, `${name}.jpg`), name }));
const chrome = await openBrowser('chrome', { browserExecutable: browser.browserExecutable, chromiumOptions: browser.chromiumOptions });
const queue = [...jobs], errors = new Set();
await Promise.all([0, 1, 2].map(async () => {
  for (let j; (j = queue.shift());) await renderStill({ serveUrl, composition, inputProps, frame: j.frame, output: j.file, imageFormat: 'jpeg', jpegQuality: 90, puppeteerInstance: chrome, ...browser, onBrowserLog: (l) => { if (l.type === 'error') errors.add(l.text.slice(0, 600)); } });
}));
await chrome.close({ silent: true });
const cols = Math.min(jobs.length, width > height ? 3 : 5), w = width > height ? 640 : 400, h = Math.round(w * height / width);
if (jobs.length > 1) execFileSync('ffmpeg', ['-v', 'error', '-y', ...jobs.flatMap((j) => ['-i', j.file]), '-filter_complex', `${jobs.map((_, i) => `[${i}]scale=${w}:${h}[s${i}]`).join(';')};${jobs.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${jobs.length}:layout=${jobs.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|')}:fill=black`, '-frames:v', '1', path.join(root, 'out', slug, 'look.jpg')]);
if (errors.size) console.log([...errors].join('\n'));
console.log('done', names.join(' '));
process.exit(0);
