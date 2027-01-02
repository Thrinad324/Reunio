import { useEffect } from 'react';
import { useCurrentFrame, useDelayRender, useVideoConfig } from 'remotion';
import { cameraAt, type Shot } from './camera';
import type { Timing } from './timing';

/** In QA stills only: reports label boxes, colours and camera motion to scripts/qa.mjs through the console. */
export const Qa = ({ shots, timing }: { shots: Shot[]; timing: Timing }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { delayRender, continueRender } = useDelayRender();
  useEffect(() => {
    const handle = delayRender('QA measurement');
    void document.fonts.ready.then(() => {
      const root = document.querySelector<HTMLElement>('[data-qa-root]')?.offsetParent?.getBoundingClientRect();
      const labels = [...document.querySelectorAll<HTMLElement>('[data-label]')].map((el) => {
        const r = el.getBoundingClientRect(), css = getComputedStyle(el);
        return {
          name: el.dataset.label, x: r.left - (root?.left ?? 0), y: r.top - (root?.top ?? 0), w: r.width, h: r.height,
          anchor: el.dataset.anchor?.split(',').map(Number), opacity: Number(css.opacity), background: css.backgroundColor,
          text: [...el.querySelectorAll<HTMLElement>('[data-text]')].map((n) => ({ color: getComputedStyle(n).color, px: parseFloat(getComputedStyle(n).fontSize) })),
        };
      });
      const a = cameraAt(shots, timing, frame / fps), b = cameraAt(shots, timing, (frame + 1) / fps);
      console.log('QA ' + JSON.stringify({ frame, labels, motion: a.pos.distanceTo(b.pos) + a.target.distanceTo(b.target) }));
      continueRender(handle);
    });
  }, [frame, fps, shots, timing, delayRender, continueRender]);
  return <div data-qa-root />;
};
