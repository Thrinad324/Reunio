// Final export: npm run render -- <slug> [--draft]
// The film is drawn in pieces by several separate browsers, because one browser
// draws all its 3D on a single CPU core. The pieces are then joined without re-encoding.
import { mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { combineChunks, openBrowser, renderMedia } from '@remotion/renderer';
import { browser, open, root } from './common.mjs';
import { finish } from './finish.mjs';

const slug = process.argv[2], draft = process.argv.includes('--draft');
const { timing, serveUrl, composition, inputProps } = await open(slug);
if (timing.engine === 'draft' && !draft) { console.error('This narration is the draft voice. Narrate with a real voice, or pass --draft for a timing preview.'); process.exit(1); }
const file = path.join(root, 'out', slug, `${slug}${draft ? '-draft' : ''}.mp4`), dir = path.join(root, 'out', slug, 'pieces');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const total = composition.durationInFrames, size = composition.fps * 5, audioCodec = 'aac';
const pieces = Array.from({ length: Math.ceil(total / size) }, (_, i) => ({ from: i * size, to: Math.min(total, (i + 1) * size) - 1, video: path.join(dir, `${i}.ts`), audio: path.join(dir, `${i}.aac`) }));
const queue = [...pieces], began = Date.now();
let done = 0;
await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, async () => {
  const chrome = await openBrowser('chrome', { browserExecutable: browser.browserExecutable, chromiumOptions: browser.chromiumOptions });
  for (let p; (p = queue.shift());) {
    await renderMedia({ serveUrl, composition, inputProps, codec: 'h264-ts', crf: 18, audioCodec, audioBitrate: '192k', frameRange: [p.from, p.to], outputLocation: p.video, separateAudioTo: p.audio,
      enforceAudioTrack: true, forSeamlessAacConcatenation: true, compositionStart: 0, numberOfGifLoops: null, concurrency: 1, puppeteerInstance: chrome, ...browser });
    console.log(`${++done}/${pieces.length} pieces, ${Math.round((Date.now() - began) / 1000)} s`);
  }
  await chrome.close({ silent: true });
}));
await combineChunks({ outputLocation: file, videoFiles: pieces.map((p) => p.video), audioFiles: pieces.map((p) => p.audio), codec: 'h264', audioCodec, audioBitrate: '192k', fps: composition.fps, framesPerChunk: size, compositionDurationInFrames: total, frameRange: null });
rmSync(dir, { recursive: true, force: true });
console.log(`Loudness ${finish(file)} LUFS, now -14`);
console.log(file);
process.exit(0);
