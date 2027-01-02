// Bundles src/ into public/3d/. Both hosts serve public/ as static files with no build step,
// so the output is committed; CI rebuilds it and fails if the two differ.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(root, 'public', '3d');
const watch = process.argv.includes('--watch');

rmSync(outdir, { recursive: true, force: true });
mkdirSync(path.join(outdir, 'draco'), { recursive: true });
for (const file of ['draco_wasm_wrapper.js', 'draco_decoder.wasm']) {
  copyFileSync(path.join(root, 'node_modules/three/examples/jsm/libs/draco/gltf', file), path.join(outdir, 'draco', file));
}

/** @type {esbuild.BuildOptions} */
const options = {
  absWorkingDir: root,
  entryPoints: { main: 'src/main.js' },
  outdir,
  bundle: true,
  splitting: true,
  format: 'esm',
  target: ['es2022', 'safari16'],
  minify: true,
  legalComments: 'eof',
  chunkNames: '[name]-[hash]',
  logLevel: 'info'
};

if (watch) await (await esbuild.context(options)).watch();
else await esbuild.build(options);
