// Node module-resolution hook used only by the test suite.
// Hatchable resolves `lib/<name>.js` from the project root and provides the `hatchable`
// SDK at runtime. Under plain Node we map both: `lib/*` to the repo's lib folder and
// `hatchable` to an in-memory stub the tests can program.
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const stubUrl = pathToFileURL(path.join(root, 'tests', 'support', 'hatchable-stub.mjs')).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'hatchable') return { url: stubUrl, shortCircuit: true };
  if (specifier.startsWith('lib/')) {
    return { url: pathToFileURL(path.join(root, specifier)).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
