import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { selectComposition } from '@remotion/renderer';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shell = '/opt/pw-browsers/chromium_headless_shell';
export const browser = {
  browserExecutable: existsSync(shell) ? shell : null,
  chromiumOptions: { gl: process.env.REMOTION_GL ?? 'swangle' }, // software drawing works everywhere; use "angle" with a GPU
  timeoutInMilliseconds: 120000,
};
export const open = async (slug, inputProps = {}) => {
  if (!slug) throw new Error('Name the video, for example: npm run qa -- lock');
  const timing = JSON.parse(readFileSync(path.join(root, 'src/videos', slug, 'timing.json'), 'utf8'));
  if (!existsSync(path.join(root, 'public', timing.audio))) throw new Error(`No narration audio. Run: npm run narrate -- ${slug}`);
  const serveUrl = await bundle({ entryPoint: path.join(root, 'src/Root.tsx'), publicDir: path.join(root, 'public') });
  const composition = await selectComposition({ serveUrl, id: slug, inputProps, ...browser });
  return { timing, serveUrl, composition, inputProps };
};
