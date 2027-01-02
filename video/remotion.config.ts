import { existsSync } from 'node:fs';
import { Config } from '@remotion/cli/config';

// Cloud sessions ship a browser; elsewhere Remotion downloads its own.
const local = '/opt/pw-browsers/chromium_headless_shell';
if (existsSync(local)) Config.setBrowserExecutable(local);
Config.setChromiumOpenGlRenderer('swangle');
Config.setEntryPoint('src/Root.tsx');
