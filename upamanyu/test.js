import { canvas, drawPiece } from './carve.js';
import { figure, drawElephant, drawBull, drawShivaFront } from './puppets.js';
export function run(Q, D, A, gl) {
  const [T, g] = canvas(1080, 1920), [F] = canvas(1080, 1920), [M, m] = canvas(1080, 1920);
  const at = (p, x, y, s = 1) => { g.save(); g.translate(x, y); g.scale(s, s); drawPiece(g, p); g.restore(); };
  window.DUR = 1; window.render = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, 1080, 1920); m.fillStyle = '#000'; m.fillRect(0, 0, 1080, 1920);
    const k = Q.get('test');
    if (k === 'a') { figure(g, D.boy, { x: 190, y: 420, s: 1.1, mode: 'sad' }, 0); figure(g, D.mother, { x: 520, y: 420, s: 1.2, lower: 'skirt', mode: 'open', F: [70, -60] }, 0); figure(g, D.sage, { x: 870, y: 480, s: 1.1, lower: 'sit' }, 0);
      figure(g, D.indra, { x: 250, y: 1080, s: 1.4, F: [110, -100] }, 0); figure(g, D.shiva, { x: 760, y: 1080, s: 1.6, F: [90, -40], mode: 'open' }, 0);
      figure(g, D.boy, { x: 200, y: 1720, s: 1.4, mode: 'angry', lower: 'sit', F: [100, -150], fist: 1 }, 0); figure(g, D.mother, { x: 680, y: 1720, s: 1.6, lower: 'sit', mode: 'closed' }, 0); }
    if (k === 'b') { drawElephant(g, D.elephant, { x: 440, y: 700, s: 1.15 }, 0); drawBull(g, D.bull, { x: 330, y: 1200, s: 1.1 }, 0); drawBull(g, D.cow, { x: 760, y: 1200, s: .8 }, 0); at(A.hut, 280, 1800, .8); at(A.tree, 780, 1850, .7); }
    if (k === 'c') drawShivaFront(g, D.front, { x: 540, y: 1400, s: 1.05 }, 0);
    if (k === 'd') { at(A.mFar, -100, 800); at(A.mNear, -300, 860); at(A.ground, 0, 1400); at(A.name, 540, 220); at(A.om, 540, 480, .9); at(A.clay, 200, 1390); at(A.linga, 480, 1390); at(A.pot, 700, 1390); at(A.cup, 800, 1300, 2); at(A.quernB, 900, 1390, .8); at(A.quernT, 900, 1350, .8); A.syl.forEach((p, i) => at(p, 130 + i * 200, 1000)); at(A.sun, 200, 1560); at(A.moon, 420, 1560); at(A.ash, 660, 1560); at(A.jewel, 880, 1560); at(A.cloud, 500, 700); at(A.w1, -50, 1800); m.fillStyle = '#fff'; A.wavePath(m, -50, 1800, 300); m.fill(); }
    gl.render(T, F, { cam: [540, 960, 1], rect: [-9999, -9999, 9999, 9999], lamps: [[540, 700, 1, .6]], sigB: 900, sigC: 160, amb: .35, expo: 1.05, time: 0, milk: 1.6 }, M);
  }; window.render(0); window.READY = true;
}
