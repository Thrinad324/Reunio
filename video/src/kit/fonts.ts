import '@fontsource/archivo/500.css';
import '@fontsource/archivo/700.css';
import '@fontsource/noto-sans-telugu/500.css';
import '@fontsource/noto-sans-telugu/700.css';
import { continueRender, delayRender } from 'remotion';

const handle = delayRender('Loading fonts');
Promise.all(['500', '700'].flatMap((w) => [document.fonts.load(`${w} 40px Archivo`, 'Aa'), document.fonts.load(`${w} 40px "Noto Sans Telugu"`, 'తెలుగు')]))
  .then((sets) => { if (sets.some((s) => !s.length)) throw new Error('A caption font did not load'); continueRender(handle); });
