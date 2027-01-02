import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

/**
 * @typedef {{ azimuth: number, elevation: number, distance: number, x: number, y: number, z: number, lift: number, turn: number }} Shot
 */

/**
 * Smooth scroll that shares GSAP's clock, so ScrollTrigger and the camera never disagree by a frame.
 * @returns {() => void} dispose
 */
function createSmoothScroll() {
  const lenis = new Lenis({
    autoRaf: false,
    lerp: 0.12,
    // Dialogs scroll natively; otherwise Lenis swallows the wheel while the page is locked.
    prevent: node => node.classList.contains('modal-backdrop')
  });
  lenis.on('scroll', ScrollTrigger.update);
  /** @param {number} time seconds */
  const raf = time => lenis.raf(time * 1000);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);

  // The report modal locks the page with `body { overflow: hidden }`. Lenis scrolls
  // programmatically and would ignore that, so it follows the same lock.
  const followLock = () => (document.body.style.overflow === 'hidden' ? lenis.stop() : lenis.start());
  const lock = new MutationObserver(followLock);
  lock.observe(document.body, { attributes: true, attributeFilter: ['style'] });

  // In-page navigation. Focus moves too, as it would with a native jump.
  const nav = document.querySelector('.nav');
  /** @param {Event} event */
  const onNavigate = event => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    const hash = link?.getAttribute('href');
    const section = hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    const mouse = /** @type {MouseEvent} */ (event);
    if (!section || mouse.metaKey || mouse.ctrlKey || mouse.shiftKey) return;
    event.preventDefault();
    history.pushState(null, '', hash);
    section.tabIndex = -1;
    section.focus({ preventScroll: true });
    lenis.scrollTo(section); // honours the page's scroll-padding-top
  };
  nav?.addEventListener('click', onNavigate);

  return () => {
    nav?.removeEventListener('click', onNavigate);
    lock.disconnect();
    gsap.ticker.remove(raf);
    lenis.destroy();
  };
}

/**
 * Owns all motion. Nothing here touches three.js: it only tweens the plain `shot` object.
 * @param {object} options
 * @param {HTMLElement} options.host
 * @param {Shot} options.shot
 * @param {{ x: number, y: number, z: number }} options.focus the detail the camera pushes in to
 * @param {{ x: number, y: number }} options.pointer
 * @param {(dt: number) => void} options.frame
 * @param {boolean} options.reducedMotion
 */
export function createChoreography({ host, shot, focus, pointer, frame, reducedMotion }) {
  const phone = matchMedia('(max-width: 600px)').matches;
  Object.assign(shot, { azimuth: -0.38, elevation: 0.2, distance: phone ? 1.1 : 1.02, x: phone ? -0.05 : -0.16, y: -0.08, z: 0 });
  if (reducedMotion) return { play() {}, dispose() {} };

  const stopScroll = createSmoothScroll();
  const opening = { ...shot };
  const context = gsap.context(() => {
    gsap.timeline({
      defaults: { ease: 'power1.inOut' },
      // `clamp` starts from the real scroll position when the hero is already in view on load.
      scrollTrigger: { trigger: host, start: 'clamp(top 24%)', end: 'bottom 76px', scrub: true }
    })
      .fromTo(shot,
        { azimuth: opening.azimuth, elevation: opening.elevation, distance: opening.distance, x: opening.x, y: opening.y, z: opening.z },
        { azimuth: 0.24, elevation: 0.28, distance: 0.84, x: 0, y: 0.1, z: 0, duration: 0.3, immediateRender: false })
      // The sticky header eats the top of the panel, so the tag is framed low and left of centre.
      .to(shot, { azimuth: 0.1, elevation: 0.08, distance: 0.56, x: focus.x + 0.2, y: focus.y + 0.24, z: focus.z, duration: 0.35 })
      .to(shot, { azimuth: 0.02, duration: 0.35 })
      .to(host.querySelectorAll('.hero-caption'), { autoAlpha: 0, duration: 0.12 }, 0.34);
  });

  /** @param {PointerEvent} event */
  const onPointer = event => {
    if (event.pointerType === 'touch') return;
    pointer.x = -((event.clientX / innerWidth) * 2 - 1);
    pointer.y = (event.clientY / innerHeight) * 2 - 1;
  };
  addEventListener('pointermove', onPointer, { passive: true });

  /** @param {number} _time @param {number} delta milliseconds */
  const tick = (_time, delta) => frame(delta / 1000);
  shot.turn = -0.9;
  shot.lift = -0.25;

  return {
    play() {
      gsap.ticker.add(tick);
      context.add(() => { gsap.to(shot, { turn: 0, lift: 0, duration: 1.3, ease: 'power3.out' }); });
    },
    dispose() {
      gsap.ticker.remove(tick);
      removeEventListener('pointermove', onPointer);
      context.revert();
      stopScroll();
    }
  };
}
