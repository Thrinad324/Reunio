// Page entry. Stays tiny: it decides *whether* to load the 3D stack, then lazy-loads it.
// Until the scene has drawn its first frame (or if it never can), the page keeps the
// static illustration already in the HTML.

/** @param {HTMLElement} host */
async function start(host) {
  const status = host.querySelector('.scene-loader');
  host.dataset.scene = 'loading';
  try {
    const { mountScene } = await import('./scene.js');
    await mountScene(host, {
      modelUrl: host.dataset.model,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onProgress: ratio => host.style.setProperty('--scene-progress', String(ratio)),
      onLost: () => { host.dataset.scene = 'fallback'; }
    });
    host.dataset.scene = 'ready';
  } catch (error) {
    host.dataset.scene = 'fallback';
    console.info('3D scene unavailable, keeping the illustration.', error);
  } finally {
    status?.remove();
  }
}

const host = /** @type {HTMLElement | null} */ (document.querySelector('[data-scene3d]'));
const connection = /** @type {{ connection?: { saveData?: boolean } }} */ (navigator).connection;

if (host && !connection?.saveData) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    const idle = window.requestIdleCallback || (callback => setTimeout(callback, 200));
    idle(() => start(host), { timeout: 1500 });
  }, { rootMargin: '200px' });
  observer.observe(host);
}
