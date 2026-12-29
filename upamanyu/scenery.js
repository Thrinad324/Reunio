import { DYE, piece, drawPiece, smooth, poly, fill, cut, cutLine, cutTaper, ink, within, cloud, beads, beadLine, plum, lattice, coin, waves, meander, strata, flameTongue } from './carve.js';
import { region } from './puppets.js';
import { mulberry, vnoise } from '/core/lib.js';
const PI = Math.PI, TAU = PI * 2, S = p => q => smooth(q, p), P = p => q => poly(q, p), C = (x, y, r) => q => { q.moveTo(x + r, y); q.arc(x, y, r, 0, TAU); };
const E = (x, y, a, b, r = 0) => q => { q.moveTo(x + a * Math.cos(r), y + a * Math.sin(r)); q.ellipse(x, y, a, b, r, 0, TAU); };
export function buildScenery() {
  const A = {};
  // ground: wide carved strip, 520 deep; the subtitles sit on it
  A.ground = piece([0, -14, 1200, 540], g => {
    region(g, '#5a2a14', q => q.rect(-10, 0, 1220, 560), null, 0);
    region(g, DYE.crim, q => q.rect(-10, 0, 1220, 58), q => { for (let k = 0; k < 25; k++) { coin(q, 24 + k * 48, 30, 15); } beadLine(q, 0, 7, 1200, 7, 2.6, 12); beadLine(q, 0, 53, 1200, 53, 2.6, 12); }, 3);
    region(g, DYE.gold, q => q.rect(-10, 58, 1220, 22), q => meander(q, 4, 76, 1200, 12, 3), 2.4);
    for (let k = 0; k < 8; k++) { const x = 75 + k * 150; region(g, DYE.brown, q => { q.moveTo(x - 66, 96); q.lineTo(x + 66, 96); q.quadraticCurveTo(x + 60, 176, x, 214); q.quadraticCurveTo(x - 60, 176, x - 66, 96); q.closePath(); }, q => { cloud(q, x - 26, 128, 17, 0, 3.4); cloud(q, x + 26, 128, 17, PI, 3.4, -1); plum(q, x, 172, 10); }, 2.4); }
    for (let k = 0; k < 13; k++) for (let j = 0; j < 3; j++) cut(g, C(k * 100 + (j % 2) * 50, 400 + j * 50, 4));
  }, { ss: 1.3, seed: 1 });
  const mount = (col, seed, h, n) => piece([0, -h - 60, 1500, 30], g => {
    const r = mulberry(seed), pts = [[-60, 40]]; for (let k = 0; k <= n; k++) { const x = -60 + k * 1620 / n; pts.push([x, -h * (k % 2 ? .75 + r() * .25 : .28 + r() * .2)]); } pts.push([1560, 40]);
    const path = q => { q.moveTo(-60, 40); for (let i = 1; i < pts.length - 1; i++) q.lineTo(...pts[i]); q.lineTo(1560, 40); q.closePath(); };
    region(g, col, path, q => {
      for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], pk = i % 2 === 0; if (!pk) continue;
        cut(q, P([[x, y + 14], [x - 44, y + 96], [x - 20, y + 82], [x - 4, y + 112], [x + 18, y + 80], [x + 42, y + 100]]));   // snow = light
        for (let k = 0; k < 7; k++) { cutTaper(q, [[x - 12 - k * 9, y + 126 + k * 40], [x - 46 - k * 15, y + 172 + k * 42], [x - 96 - k * 15, y + 226 + k * 44]], 11); cutTaper(q, [[x + 12 + k * 9, y + 126 + k * 40], [x + 46 + k * 15, y + 172 + k * 42], [x + 96 + k * 15, y + 226 + k * 44]], 11); }
      } }, 3.4);
  }, { ss: 1.2, seed });
  A.mFar = mount('#6fa3a5', 4, 760, 6); A.mNear = mount(DYE.teal, 9, 520, 8); A.mWarm = mount('#c98f55', 6, 430, 8);
  A.hut = piece([-330, -560, 330, 10], g => {
    region(g, '#b06a35', q => q.rect(-220, -270, 440, 275), q => { lattice(q, -210, -240, -90, -60, 30, 6); lattice(q, 100, -240, 212, -60, 30, 6); beadLine(q, -214, -20, 214, -20, 4, 16); }, 3);
    region(g, '#3c1c0e', q => { q.moveTo(-62, 5); q.lineTo(-62, -170); q.arc(0, -170, 62, PI, 0); q.lineTo(62, 5); q.closePath(); }, null, 3); region(g, DYE.gold, q => { q.rect(-76, -30, 13, 35); q.rect(63, -30, 13, 35); }, null, 1.6);
    region(g, DYE.yellow, S([[-320, -240], [-230, -330], [-120, -450], [-20, -540], [20, -540], [120, -450], [230, -330], [320, -240], [240, -232], [0, -250], [-240, -232]]), q => { for (let j = 0; j < 7; j++) for (let k = -14; k <= 14; k++) { const x = k * 24 + (j % 2) * 12, y = -520 + j * 42 + Math.abs(x) * .12; cutTaper(q, [[x, y], [x * 1.05, y + 16], [x * 1.1, y + 34]], 6); } }, 3.2);
  }, { ss: 1.6, seed: 3 });
  A.tree = piece([-320, -960, 320, 10], g => {
    region(g, DYE.brown, S([[-60, 6], [-34, -60], [-30, -300], [-90, -460], [-70, -480], [-10, -380], [10, -520], [34, -520], [34, -370], [100, -470], [120, -450], [44, -290], [40, -60], [74, 6]]), q => { for (let k = 0; k < 5; k++) cutTaper(q, [[-16 + k * 10, -30], [-20 + k * 11, -180], [-12 + k * 9, -330]], 5); }, 3);
    const r = mulberry(8); region(g, DYE.green, S([[-250, -450], [-310, -560], [-270, -690], [-180, -760], [-120, -880], [10, -940], [140, -890], [200, -770], [290, -690], [310, -560], [240, -450], [110, -430], [0, -470], [-120, -430]]), q => {
      for (let j = 0; j < 12; j++) for (let k = 0; k < 15; k++) { const x = -300 + k * 43 + (j % 2) * 21, y = -920 + j * 43, a = r() * PI; q.save(); q.translate(x, y); q.rotate(a); cut(q, z => { z.moveTo(-15, 0); z.quadraticCurveTo(0, -12, 15, 0); z.quadraticCurveTo(0, 12, -15, 0); }); q.restore(); } }, 3.2);
    for (let k = 0; k < 9; k++) region(g, DYE.orange, E(-230 + k * 58, -500 - (k % 3) * 110, 15, 21), q => cut(q, C(-234 + k * 58, -506 - (k % 3) * 110, 4)), 2);
  }, { ss: 1.5, seed: 4 });
  // linga on its base; origin = ground centre
  const linga = clay => piece([-190, -330, 190, 10], g => {
    const c1 = clay ? '#9a6238' : '#4a3a34', c2 = clay ? '#7d4a28' : '#5e4638';
    region(g, c1, q => { q.moveTo(-66, -90); q.lineTo(-66, -236); q.bezierCurveTo(-66, -324, 66, -324, 66, -236); q.lineTo(66, -90); q.closePath(); }, q => { for (let k = 0; k < 3; k++) ink(q, 6, r => { r.moveTo(-42, -214 + k * 16); r.quadraticCurveTo(0, -206 + k * 16, 42, -214 + k * 16); }, '#fff2d8'); if (!clay) fill(q, DYE.red, C(0, -198, 9)); beadLine(q, -56, -128, 56, -128, 4, 14); }, 3.4);
    region(g, c2, S([[-120, -96], [0, -88], [130, -96], [184, -110], [186, -84], [130, -62], [84, -48], [96, -20], [120, 0], [-120, 0], [-96, -20], [-80, -48], [-128, -66]]), q => { for (let k = -5; k <= 5; k++) coin(q, k * 18, -74, 6); for (let k = -4; k <= 4; k++) cutTaper(q, [[k * 18, -40], [k * 22, -22], [k * 25, -8]], 7); }, 3.2);
  }, { ss: 2.2, seed: clay ? 5 : 6 });
  A.clay = linga(true); A.linga = linga(false);
  A.lump = piece([-150, -130, 150, 10], g => region(g, '#8a552e', S([[-140, 0], [-120, -50], [-60, -104], [10, -120], [80, -90], [126, -40], [140, 0]]), q => { for (let k = 0; k < 14; k++) cutTaper(q, [[-100 + k * 16, -30 - (k % 3) * 18], [-92 + k * 16, -24 - (k % 3) * 18], [-84 + k * 16, -26 - (k % 3) * 18]], 5); }, 3), { seed: 7 });
  A.pot = piece([-90, -150, 90, 8], g => region(g, '#a5522a', S([[-34, -140], [34, -140], [30, -118], [76, -78], [70, -20], [30, 0], [-30, 0], [-70, -20], [-76, -78], [-30, -118]]), q => { beadLine(q, -66, -82, 66, -82, 4, 14); for (let k = -3; k <= 3; k++) cutTaper(q, [[k * 17 - 8, -66], [k * 17, -48], [k * 17 + 8, -66]], 5); cutLine(q, 3, r => { r.moveTo(-60, -38); r.quadraticCurveTo(0, -26, 60, -38); }); }, 2.8), { seed: 8 });
  // tumbler / cup: pivot at its middle
  A.cup = piece([-34, -34, 34, 34], g => region(g, '#b8782f', S([[-26, -26], [26, -26], [23, 10], [14, 27], [-14, 27], [-23, 10]]), q => { beadLine(q, -20, -14, 20, -14, 2, 7); cutLine(q, 2, r => { r.moveTo(-19, 8); r.quadraticCurveTo(0, 14, 19, 8); }); }, 2.4), { seed: 9 });
  A.quernB = piece([-150, -56, 150, 10], g => region(g, '#6e625a', S([[-140, -46], [140, -46], [146, -20], [128, 2], [-128, 2], [-146, -20]]), q => { for (let k = -7; k <= 7; k++) cutTaper(q, [[k * 18, -40], [k * 18 + 6, -22], [k * 18, -6]], 5); }, 3), { seed: 10 });
  A.quernT = piece([-120, -56, 120, 8], g => { region(g, '#8a7b6e', S([[-108, -44], [108, -44], [114, -20], [104, 2], [-104, 2], [-114, -20]]), q => beadLine(q, -92, -22, 92, -22, 5, 18), 3); }, { seed: 11 });
  A.wave = k => 0;
  // milk swell: pale hide so thin that it is nearly all light. origin = crest line, left end
  const wave = (seed, h) => piece([0, -90, 1500, h], g => {
    const top = q => { q.moveTo(-10, h + 10); q.lineTo(-10, 0); for (let k = 0; k < 10; k++) { const x = k * 150; q.bezierCurveTo(x + 46, 8, x + 58, -62, x + 104, -64); q.bezierCurveTo(x + 142, -64, x + 146, -26, x + 120, -22); q.bezierCurveTo(x + 122, -4, x + 138, 2, x + 150, 0); } q.lineTo(1510, h + 10); q.closePath(); };
    fill(g, '#fdf3dc', top, 'nonzero'); ink(g, 6, top, '#6b3c1c');
    for (let k = 0; k < 10; k++) { const x = k * 150; ink(g, 3, q => { for (let i = 0; i <= 26; i++) { const a = 2.4 + i / 26 * 5, r = 25 * (1 - i / 34); const X = x + 104 + Math.cos(a) * r, Y = -32 + Math.sin(a) * r; i ? q.lineTo(X, Y) : q.moveTo(X, Y); } }, '#7d4a24'); }
    for (let j = 0; j < Math.floor(h / 44); j++) for (let k = 0; k < 15; k++) ink(g, 2.4, q => { const x = k * 100 + (j % 2) * 50, y = 40 + j * 44; q.moveTo(x, y); q.quadraticCurveTo(x + 24, y - 22, x + 50, y); q.quadraticCurveTo(x + 66, y + 10, x + 82, y); }, '#a06a38');
  }, { ss: 1.2, seed });
  A.w1 = wave(12, 420); A.w2 = wave(13, 560);
  A.wavePath = (g, x, y, h) => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y); for (let k = 0; k < 10; k++) { const X = x + k * 150; g.bezierCurveTo(X + 46, y + 8, X + 58, y - 62, X + 104, y - 64); g.bezierCurveTo(X + 142, y - 64, X + 146, y - 26, X + 120, y - 22); g.bezierCurveTo(X + 122, y - 4, X + 138, y + 2, X + 150, y); } g.lineTo(x + 1500, y + h); g.closePath(); };
  A.cloud = piece([-190, -110, 190, 40], g => region(g, '#d8b27a', S([[-170, 14], [-180, -20], [-130, -40], [-110, -80], [-50, -74], [-20, -104], [50, -96], [70, -60], [130, -62], [170, -20], [150, 14], [60, 24], [-70, 24]]), q => { cloud(q, -104, -30, 26, 0, 5); cloud(q, -10, -54, 30, .6, 5); cloud(q, 94, -28, 26, 1.2, 5); }, 2.6), { ss: 1.6, seed: 14 });
  // sky: an indigo hide pierced with stars, for the mountain nights
  A.sky = piece([0, 0, 1080, 1500], g => { const gr = g.createLinearGradient(0, 0, 0, 1500); gr.addColorStop(0, '#2c4c78'); gr.addColorStop(.6, '#5f7f9c'); gr.addColorStop(1, '#c9b58c'); g.fillStyle = gr; g.fillRect(0, 0, 1080, 1500); const r = mulberry(3); for (let k = 0; k < 90; k++) { const x = r() * 1080, y = Math.pow(r(), 1.5) * 1100, z = 2 + r() * 4; if (k % 6 === 0) { cut(g, q => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, R = i % 2 ? z * .9 : z * 3; i ? q.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R) : q.moveTo(x + R, y); } q.closePath(); }); } else cut(g, C(x, y, z)); } }, { ss: 1, seed: 15 });
  A.sun = piece([-130, -130, 130, 130], g => { for (let k = 0; k < 16; k++) { g.save(); g.rotate(k / 16 * TAU); g.translate(0, -74); region(g, k % 2 ? DYE.orange : DYE.red, q => flameTongue(q, 46, 28, k % 2 ? 1 : -1), null, 1.8); g.restore(); } region(g, DYE.orange, C(0, 0, 76), q => { for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; cut(q, C(Math.cos(a) * 62, Math.sin(a) * 62, 6)); } cut(q, C(0, 0, 40)); }, 2.4); }, { seed: 16 });
  A.moon = piece([-100, -100, 100, 100], g => region(g, '#f6ead0', q => { q.arc(0, 0, 80, .7, 5.0); q.arc(38, -22, 64, 4.3, 1.35, true); q.closePath(); }, q => beadLine(q, -62, -30, -34, 54, 4, 15), 2.6), { seed: 17 });
  A.bowl = piece([-60, -20, 60, 44], g => region(g, '#8c5a2c', S([[-54, -14], [54, -14], [44, 22], [20, 40], [-20, 40], [-44, 22]]), q => beadLine(q, -42, 2, 42, 2, 3, 10), 2.4), { seed: 18 });
  A.jewel = piece([-80, -110, 80, 60], g => { region(g, DYE.gold, S([[-66, 0], [66, 0], [52, 34], [20, 50], [-20, 50], [-52, 34]]), q => beadLine(q, -52, 14, 52, 14, 3.4, 11), 2.4); for (let k = 0; k < 9; k++) { const x = -48 + (k % 5) * 24 + (k > 4 ? 12 : 0), y = k > 4 ? -30 : -8; region(g, [DYE.red, DYE.gold, DYE.jade][k % 3], C(x, y, 13), q => cut(q, C(x, y, 4)), 1.8); } region(g, DYE.red, P([[0, -100], [20, -74], [0, -46], [-20, -74]]), q => cut(q, P([[0, -86], [9, -74], [0, -60], [-9, -74]])), 2); }, { seed: 19 });
  A.cradle = null;
  A.pillar = piece([0, 0, 420, 1920], g => { region(g, '#2a0f08', q => q.rect(0, -10, 420, 1940), null, 0); }, { ss: .5, tex: false });
  // vibhuti: a hooked cloud of ash, dark lines on pale hide
  A.ash = piece([-150, -110, 150, 110], g => { region(g, '#c9bba2', S([[140, 0], [100, -44], [60, -40], [40, -84], [-20, -78], [-50, -46], [-104, -60], [-140, -20], [-104, 0], [-140, 30], [-90, 58], [-44, 44], [-10, 84], [50, 72], [70, 36], [112, 40]]), q => { cloud(q, 82, 0, 28, 0, 5); cloud(q, 14, -34, 28, .8, 5); cloud(q, 12, 36, 28, 2, 5, -1); cloud(q, -66, 0, 30, 0, 5); }, 3); }, { seed: 20 });
  // plaques with cut-out letters
  const plaque = (text, w, h, size, font = 'TeTitle') => piece([-w / 2 - 40, -h / 2 - 40, w / 2 + 40, h / 2 + 40], g => {
    const box = m => q => { const X = w / 2 - m, Y = h / 2 - m, r = 40 - m * .4; q.moveTo(-X + r, -Y); q.arcTo(X, -Y, X, Y, r); q.arcTo(X, Y, -X, Y, r); q.arcTo(-X, Y, -X, -Y, r); q.arcTo(-X, -Y, X, -Y, r); q.closePath(); };
    region(g, DYE.crim, box(0), q => { beadLine(q, -w / 2 + 34, -h / 2 + 15, w / 2 - 34, -h / 2 + 15, 5, 20); beadLine(q, -w / 2 + 34, h / 2 - 15, w / 2 - 34, h / 2 - 15, 5, 20); beadLine(q, -w / 2 + 15, -h / 2 + 40, -w / 2 + 15, h / 2 - 40, 5, 20); beadLine(q, w / 2 - 15, -h / 2 + 40, w / 2 - 15, h / 2 - 40, 5, 20); }, 4);
    region(g, '#2e130a', box(30), null, 3);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) region(g, DYE.jade, C(sx * (w / 2 - 24), sy * (h / 2 - 24), 32), q => cloud(q, sx * (w / 2 - 24), sy * (h / 2 - 24), 20, 0, 4), 2.6);
    g.font = `${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(text), y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillText(text, 0, y); g.restore();
  }, { ss: 2, seed: text.length });
  A.name = plaque('ఉపమన్యు', 800, 330, 178); A.om = plaque('ఓం నమః శివాయ', 980, 300, 132);
  A.syl = ['న', 'మః', 'శి', 'వా', 'య'].map((s, i) => piece([-90, -90, 90, 90], g => {
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; region(g, k % 2 ? DYE.orange : DYE.red, C(Math.cos(a) * 66, Math.sin(a) * 66, 18), q => cut(q, C(Math.cos(a) * 71, Math.sin(a) * 71, 5)), 2); }
    region(g, '#3a170c', C(0, 0, 62), null, 3); g.font = '84px TeTitle'; g.textAlign = 'center'; const m = g.measureText(s), y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillText(s, x, y); g.globalCompositeOperation = 'source-over';
  }, { seed: 30 + i }));
  return A;
}
