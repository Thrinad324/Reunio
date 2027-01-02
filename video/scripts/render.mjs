// Final export: npm run render -- <slug> [--draft]
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { renderMedia } from '@remotion/renderer';
import { browser, open, root } from './common.mjs';

const slug = process.argv[2], draft = process.argv.includes('--draft');
const { timing, serveUrl, composition, inputProps } = await open(slug);
if (timing.engine === 'draft' && !draft) { console.error('This narration is the draft voice. Narrate with a real voice, or pass --draft for a timing preview.'); process.exit(1); }
const file = path.join(root, 'out', slug, `${slug}${draft ? '-draft' : ''}.mp4`);
mkdirSync(path.dirname(file), { recursive: true });
let shown = -1;
await renderMedia({ serveUrl, composition, inputProps, codec: 'h264', crf: 18, audioCodec: 'aac', audioBitrate: '192k', outputLocation: file, ...browser,
  concurrency: Math.max(1, os.cpus().length - 1),
  onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p > shown) { shown = p; console.log(`${p * 10}%`); } } });
console.log(file);
