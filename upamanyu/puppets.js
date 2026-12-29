// Original jointed puppets. Every figure faces +x; pivot = hip (figures), feet line y=0 (animals).
import { DYE, piece, drawPiece, smooth, poly, fill, cut, cutLine, ink, within, scales, scalesOpen, cloud, beads, beadLine, plum, lattice, coin, rivet, waves, meander, flameTongue, strata } from './carve.js';
import { vnoise } from '/core/lib.js';
const PI = Math.PI, TAU = PI * 2;
export const region = (g, col, path, inner, lw = 2) => { fill(g, col, path, 'nonzero'); if (inner) within(g, path, () => inner(g)); ink(g, lw, path); };
const S = pts => q => smooth(q, pts), P = pts => q => poly(q, pts), C = (x, y, r) => q => { q.moveTo(x + r, y); q.arc(x, y, r, 0, TAU); };
const E = (x, y, a, b, r = 0) => q => { q.moveTo(x + a * Math.cos(r), y + a * Math.sin(r)); q.ellipse(x, y, a, b, r, 0, TAU); };

// ---------- faces ----------
function eye(g, x, y, w, mode) {
  if (mode === 'closed') {
    ink(g, 3.2, q => { q.moveTo(x - w * .5, y); q.quadraticCurveTo(x, y + w * .34, x + w * .55, y - 1); });
    for (let k = -1; k <= 1; k++) ink(g, 1.5, q => { q.moveTo(x + k * w * .28, y + 5); q.lineTo(x + k * w * .34, y + 10); });
    ink(g, 3.4, q => { q.moveTo(x - w * .55, y - 13); q.quadraticCurveTo(x, y - 25, x + w * .5, y - 17); }); return;
  }
  const alm = q => { q.moveTo(x - w * .62, y + 2); q.quadraticCurveTo(x - 1, y - w * .5, x + w * .5, y); q.quadraticCurveTo(x, y + w * .38, x - w * .62, y + 2); q.closePath(); };
  fill(g, '#fff6e6', alm); ink(g, 3, alm); fill(g, DYE.ink, C(x + w * .06, y - 1, w * .17));
  ink(g, 2.4, q => { q.moveTo(x - w * .6, y + 2); q.lineTo(x - w * .85, y - 1); });
  if (mode === 'angry') ink(g, 5, q => { q.moveTo(x - w * .6, y - 21); q.quadraticCurveTo(x, y - 24, x + w * .55, y - 9); });
  else if (mode === 'sad') ink(g, 3.6, q => { q.moveTo(x - w * .6, y - 11); q.quadraticCurveTo(x, y - 20, x + w * .5, y - 26); });
  else ink(g, 3.8, q => { q.moveTo(x - w * .6, y - 13); q.quadraticCurveTo(x, y - 30, x + w * .55, y - 17); });
}
const FACE = [[-20, 24], [-20, 0], [-26, -22], [-50, -44], [-58, -84], [-38, -122], [2, -134], [32, -120], [42, -98], [41, -86], [43, -80], [55, -66], [64, -57], [62, -51], [48, -48], [47, -46], [56, -41], [54, -37], [47, -35], [53, -30], [50, -25], [45, -22], [47, -10], [36, 0], [17, 0], [14, 10], [18, 24]];
const BOYFACE = [[-20, 24], [-20, 0], [-28, -18], [-52, -42], [-58, -84], [-38, -122], [2, -134], [34, -120], [46, -98], [45, -84], [43, -76], [50, -66], [57, -58], [55, -51], [46, -48], [46, -45], [54, -40], [52, -36], [46, -34], [51, -29], [48, -24], [43, -20], [42, -8], [30, 2], [14, 2], [14, 10], [18, 24]];
export function headPiece(kind, mode, skin) {
  return piece([-150, -300, 130, 60], g => {
    // behind the face
    if (kind === 'indra') region(g, DYE.gold, C(-12, -78, 92), q => { cut(q, r => { for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; C(-12 + Math.cos(a) * 80, -78 + Math.sin(a) * 80, 6)(r); } }, 'nonzero'); }, 2.4);
    if (kind === 'shiva') { // matted locks falling behind
      for (let k = 0; k < 4; k++) region(g, '#3a2014', S([[-30 - k * 9, -96], [-62 - k * 12, -60], [-58 - k * 14, -10], [-74 - k * 14, 36], [-88 - k * 13, 40], [-80 - k * 14, -10], [-88 - k * 10, -66], [-50, -110]]), q => cutLine(q, 2, r => { r.moveTo(-40 - k * 9, -90); r.quadraticCurveTo(-74 - k * 12, -40, -78 - k * 13, 30); }), 1.6);
    }
    region(g, skin, S(kind === 'boy' ? BOYFACE : FACE), null, 2.8);
    // cheek arabesque: carved, the face stays open
    ink(g, 2, q => q.arc(6, -40, 11, -.4, 3.6), '#fbeed2'); fill(g, '#fbeed2', C(6, -40, 2.6));
    eye(g, kind === 'boy' ? 21 : 22, kind === 'boy' ? -76 : -80, kind === 'boy' ? 42 : 36, mode);
    fill(g, DYE.red, S([[47, -47], [57, -41], [47, -36], [38, mode === 'sad' || mode === 'angry' ? -33 : -39]])); fill(g, DYE.red, S([[44, -35], [53, -30], [45, -26], [38, -32]]));
    ink(g, 1.8, q => { q.moveTo(48, -36.5); q.quadraticCurveTo(42, mode === 'sad' || mode === 'angry' ? -38 : -35, 34, mode === 'sad' || mode === 'angry' ? -30 : -40); });
    ink(g, 1.8, q => q.arc(54, -52, 4, .4, 2.4));
    // ear + ring
    region(g, skin, S([[-16, -84], [-28, -86], [-32, -70], [-22, -52], [-13, -62]]), null, 2.2);
    ink(g, 1.6, q => q.arc(-21, -72, 6, 2, 5.4));
    region(g, DYE.gold, C(-20, -42, 9), null, 1.8); cut(g, C(-20, -42, 4));
    if (kind === 'boy') {
      region(g, DYE.ink, S([[40, -104], [22, -112], [-4, -108], [-22, -92], [-30, -62], [-34, -34], [-54, -40], [-68, -84], [-48, -132], [0, -148], [36, -130]]), q => {
        for (let k = 0; k < 7; k++) cutLine(q, 1.7, r => { r.moveTo(34 - k * 4, -112 - k * 3.5); r.quadraticCurveTo(-26 - k * 2, -122 - k * 2 + k * 4, -36 - k * 3.6, -46); }); }, 2);
      region(g, DYE.ink, S([[-16, -140], [-34, -160], [-24, -188], [0, -196], [20, -182], [22, -158], [6, -142]]), q => { cloud(q, -4, -168, 15, 0, 2); }, 2);
      region(g, DYE.red, S([[-20, -138], [14, -142], [16, -152], [-22, -149]]), q => beadLine(q, -16, -145, 12, -148, 1.8, 6), 1.6);
      for (let k = 0; k < 3; k++) ink(g, 2.8, q => { q.moveTo(6, -106 + k * 6.5 - 5); q.lineTo(38, -110 + k * 6.5); }, '#fff6e6');
    }
    if (kind === 'mother') {
      region(g, DYE.ink, S([[40, -106], [20, -118], [-8, -106], [-24, -84], [-28, -58], [-50, -48], [-66, -82], [-48, -130], [0, -146], [36, -130]]), q => {
        for (let k = 0; k < 7; k++) cutLine(q, 1.6, r => { r.moveTo(36 - k * 5, -116 - k * 3); r.quadraticCurveTo(-24, -128 + k * 5, -40 - k * 3, -58); }); }, 2);
      region(g, DYE.ink, C(-72, -66, 30), q => { cloud(q, -72, -66, 20, 1, 2.2); }, 2);
      for (let k = 0; k < 7; k++) { const a = 1.2 + k * .62; region(g, DYE.white, C(-72 + Math.cos(a) * 32, -66 + Math.sin(a) * 32, 8), q => plum(q, -72 + Math.cos(a) * 32, -66 + Math.sin(a) * 32, 4), 1.3); }
      fill(g, DYE.red, C(37, -101, 5.5)); region(g, DYE.gold, C(55, -52, 4.6), null, 1.2);
    }
    if (kind === 'sage') {
      region(g, DYE.white, S([[-24, -60], [-18, -36], [4, -26], [30, -28], [46, -22], [50, 6], [40, 50], [22, 58], [-2, 30], [-22, 0], [-34, -40]]), q => { for (let k = 0; k < 7; k++) cutLine(q, 2.2, r => { r.moveTo(-20 + k * 10, -26); r.quadraticCurveTo(-8 + k * 8, 8, 14 + k * 4, 50); }); }, 2);
      region(g, DYE.hide2, S([[40, -106], [16, -114], [-20, -92], [-34, -40], [-56, -44], [-66, -88], [-46, -134], [0, -146], [36, -130]]), q => { for (let k = 0; k < 6; k++) cutLine(q, 2, r => { r.moveTo(34 - k * 5, -114 - k * 3); r.quadraticCurveTo(-26, -122 + k * 5, -44 - k * 3, -50); }); }, 2);
      region(g, DYE.hide2, S([[-22, -138], [-36, -166], [-6, -190], [22, -172], [16, -142]]), q => cloud(q, -6, -164, 16, 0, 2.4), 2);
    }
    if (kind === 'indra') {
      region(g, DYE.red, S([[44, -104], [16, -112], [-22, -96], [-44, -56], [-62, -70], [-52, -124], [0, -140], [40, -126]]), q => beadLine(q, 34, -114, -46, -84, 2.6, 9), 2);
      region(g, DYE.gold, P([[46, -112], [-54, -96], [-58, -128], [-34, -150], [-34, -190], [-16, -204], [-14, -238], [0, -270], [14, -240], [18, -206], [34, -194], [34, -152], [50, -134]]), q => {
        lattice(q, -56, -128, 50, -108, 15, 2.6); coin(q, 0, -168, 15); coin(q, 1, -214, 10); beadLine(q, -28, -148, 30, -152, 2.8, 9); beadLine(q, -12, -196, 14, -198, 2.4, 7); cut(q, C(0, -250, 3.4)); }, 2.4);
      region(g, DYE.red, C(0, -274, 7), null, 1.6); fill(g, DYE.red, E(37, -100, 3.5, 8));
    }
    if (kind === 'shiva') {
      region(g, '#3a2014', S([[42, -104], [20, -114], [-10, -108], [-26, -84], [-30, -46], [-52, -44], [-68, -86], [-50, -134], [0, -150], [38, -130]]), q => { for (let k = 0; k < 7; k++) cutLine(q, 2.2, r => { r.moveTo(36 - k * 5, -114 - k * 4); r.quadraticCurveTo(-24, -124 + k * 5, -40 - k * 3.4, -50); }); }, 2);
      region(g, '#3a2014', S([[-34, -134], [-54, -164], [-42, -206], [-14, -236], [18, -226], [34, -190], [28, -156], [14, -138]]), q => { for (let k = 0; k < 5; k++) cutLine(q, 2.6, r => { r.moveTo(-44 + k * 2, -152 - k * 17); r.quadraticCurveTo(0, -136 - k * 19, 34, -160 - k * 14); }); cloud(q, -6, -212, 13, 0, 2.2); }, 2.2);
      region(g, DYE.gold, S([[-44, -138], [-4, -146], [34, -140], [36, -152], [-4, -160], [-48, -151]]), q => beadLine(q, -38, -145, 30, -148, 2.4, 8), 1.8);
      // crescent
      const cr = q => { q.arc(40, -186, 25, -1.2, 2.2); q.arc(31, -194, 22, 1.95, -.95, true); q.closePath(); }; region(g, '#fff6e2', cr, null, 2);
      for (let k = 0; k < 3; k++) ink(g, 3.2, q => { q.moveTo(2, -112 + k * 6.6); q.lineTo(38, -111 + k * 6.4); }, '#fff6e6');
      region(g, DYE.red, E(33, -103, 4.6, 9, .1), null, 1.4);
      region(g, '#2f62a8', S([[-20, 24], [-21, 2], [17, 1], [15, 12], [18, 24]]), q => waves(q, -24, 4, 20, 30, 7, 1.6), 2);
    }
  }, { seed: kind.length * 7 + (mode || '').length });
}
// ---------- limbs ----------
function limb(len, w0, w1, col, deco) {
  return piece([-w0 - 14, -w0 - 6, w0 + 14, len + w1 + 6], g => {
    const path = q => { q.arc(0, 0, w0, PI, 0); q.bezierCurveTo(w0 * 1.1, len * .4, w1, len * .7, w1, len); q.arc(0, len, w1, 0, PI); q.bezierCurveTo(-w1, len * .7, -w0 * .9, len * .4, -w0, 0); q.closePath(); };
    region(g, col, path, deco, 2.2);
  }, { seed: len });
}
function forearm(len, w0, w1, skin, bang, fist) {
  return piece([-34, -26, 40, len + 56], g => {
    // fingers first, palm on top
    if (fist) region(g, skin, S([[-13, len], [-16, len + 18], [-6, len + 30], [10, len + 28], [16, len + 14], [12, len]]), q => { for (let k = 0; k < 3; k++) cutLine(q, 1.4, r => { r.moveTo(-9 + k * 7, len + 16); r.lineTo(-7 + k * 7, len + 28); }); }, 2);
    else {
      const F = [[-9, -.16, 30], [-3, -.03, 35], [4, .1, 33], [10, .24, 26]];
      for (const [x, a, l] of F) { g.save(); g.translate(x, len + 13); g.rotate(-a); region(g, skin, S([[-4.4, 0], [-4.4, l * .8], [0, l], [4.4, l * .8], [4.4, 0]]), null, 1.7); g.restore(); }
      region(g, skin, S([[10, len + 2], [22, len + 10], [27, len + 25], [21, len + 27], [12, len + 17]]), null, 1.7);
      region(g, skin, S([[-12, len - 4], [-15, len + 14], [-8, len + 24], [8, len + 24], [15, len + 12], [11, len - 4]]), null, 1.8); fill(g, DYE.red, C(0, len + 13, 4.2));
    }
    const path = q => { q.arc(0, 0, w0, PI, 0); q.bezierCurveTo(w0, len * .4, w1, len * .7, w1, len + 2); q.lineTo(-w1, len + 2); q.bezierCurveTo(-w1, len * .7, -w0, len * .4, -w0, 0); q.closePath(); };
    region(g, skin, path, null, 2.2);
    for (let k = 0; k < bang.length; k++) region(g, bang[k], q => q.rect(-w1 - 3, len - 5 - k * 9, w1 * 2 + 6, 7), q => beadLine(q, -w1, len - 1.5 - k * 9, w1, len - 1.5 - k * 9, 1.5, 5), 1.4);
  }, { seed: len + 3 });
}
// ---------- torsos: hip (0,0) to neck (0,-138), shoulders at y -118 ----------
const TOR = [[-34, 6], [-32, -30], [-40, -76], [-48, -112], [-36, -130], [-14, -138], [16, -138], [38, -130], [48, -110], [42, -74], [33, -30], [34, 6]];
function torsoPiece(kind, skin) {
  return piece([-90, -160, 90, 40], g => {
    region(g, skin, S(TOR), q => {
      if (kind !== 'indra') { cutLine(q, 1.8, r => r.arc(-17, -84, 15, .5, 2.7)); cutLine(q, 1.8, r => r.arc(19, -84, 15, .4, 2.6)); cut(q, C(2, -24, 3)); }
    }, 2.6);
    if (kind === 'boy') {
      cutLine(g, 3, q => { q.moveTo(-34, -126); q.quadraticCurveTo(10, -70, 30, -16); });
      for (let k = 0; k < 9; k++) { const a = .35 + k * .3; region(g, '#7a3418', C(Math.cos(a) * 28, -126 + Math.sin(a) * 34, 5), null, 1.3); }
      for (let k = 0; k < 3; k++) cutLine(g, 2.2, q => { q.moveTo(-20, -58 + k * 7); q.lineTo(20, -58 + k * 7); });
    }
    if (kind === 'sage') { cutLine(g, 3, q => { q.moveTo(-34, -126); q.quadraticCurveTo(10, -70, 30, -16); });
      region(g, DYE.orange, S([[-48, -114], [-30, -134], [-10, -120], [6, -60], [-2, 6], [-34, 8], [-34, -30], [-44, -76]]), q => { for (let k = 0; k < 5; k++) cutLine(q, 2.4, r => { r.moveTo(-40 + k * 8, -122); r.quadraticCurveTo(-30 + k * 8, -60, -30 + k * 7, 4); }); }, 2); }
    if (kind === 'mother') {
      region(g, DYE.green, S([[-46, -110], [-34, -130], [-12, -132], [0, -112], [14, -132], [36, -128], [46, -108], [38, -62], [0, -56], [-36, -62]]), q => { q.save(); beads(q, Array.from({ length: 40 }, (_, k) => [-42 + (k % 8) * 12, -122 + Math.floor(k / 8) * 14]), 2.4); q.restore(); }, 2);
      region(g, '#a8321c', S([[-34, 8], [-20, -40], [10, -92], [22, -134], [42, -132], [52, -106], [44, -60], [36, 8]]), q => { for (let k = 0; k < 6; k++) cutLine(q, 2.4, r => { r.moveTo(24 + k * 5, -134); r.quadraticCurveTo(6 + k * 7, -60, -26 + k * 12, 6); }); beadLine(q, 18, -126, -26, 0, 2.6, 8); }, 2.2);
      for (let k = 0; k < 7; k++) { const a = .5 + k * .36; region(g, DYE.ink, C(Math.cos(a) * 20, -128 + Math.sin(a) * 18, 3), null, 1); }
    }
    if (kind === 'indra') {
      region(g, DYE.jade, S(TOR), q => { scalesOpen(q, -56, -104, 56, 4, 11); }, 2.6);
      region(g, DYE.gold, S([[-50, -118], [-30, -138], [0, -132], [32, -138], [52, -116], [38, -92], [0, -76], [-38, -92]]), q => { cloud(q, -24, -112, 12, 0, 2.4); cloud(q, 24, -112, 12, PI, 2.4, -1); coin(q, 0, -104, 10); }, 2.2);
      for (let k = 0; k < 11; k++) { const a = .25 + k * .264; region(g, DYE.white, C(Math.cos(a) * 32, -100 + Math.sin(a) * 44, 5), null, 1.2); }
    }
    if (kind === 'shiva') {
      for (let j = 0; j < 2; j++) for (let k = 0; k < 13 + j * 3; k++) { const n = 12 + j * 3, a = .2 + k * (PI - .4) / n; region(g, '#7a3418', C(Math.cos(a) * (28 + j * 10), -124 + Math.sin(a) * (30 + j * 24), 4.8), null, 1.2); }
      for (let k = 0; k < 3; k++) cutLine(g, 3, q => { q.moveTo(-24, -46 + k * 8); q.lineTo(24, -46 + k * 8); });
      // serpent across the chest
      ink(g, 12, q => { q.moveTo(-38, -128); q.bezierCurveTo(-10, -60, 30, -80, 40, -20); }, DYE.ink); ink(g, 8.6, q => { q.moveTo(-38, -128); q.bezierCurveTo(-10, -60, 30, -80, 40, -20); }, DYE.jade);
      cut(g, q => { for (let k = 1; k < 12; k++) { const u = k / 12, v = 1 - u, x = v * v * v * -38 + 3 * v * v * u * -10 + 3 * v * u * u * 30 + u * u * u * 40, y = v * v * v * -128 + 3 * v * v * u * -60 + 3 * v * u * u * -80 + u * u * u * -20; C(x, y, 2.2)(q); } }, 'nonzero');
    }
    const belt = kind === 'mother' ? DYE.gold : kind === 'shiva' ? DYE.yellow : DYE.red;
    region(g, belt, S([[-37, -8], [0, -4], [37, -8], [38, 12], [0, 17], [-38, 12]]), q => { for (let k = -3; k <= 3; k++) coin(q, k * 11, 4, 4); }, 2);
  }, { seed: kind.length });
}
// ---------- lower bodies ----------
const thigh = col => limb(92, 32, 27, col, q => { for (let k = -3; k <= 3; k++) cutLine(q, 2.3, r => { r.moveTo(k * 9, -28); r.quadraticCurveTo(k * 11 + 5, 40, k * 6, 118); }); });
function shin(cloth, skin) {
  return piece([-46, -34, 74, 128], g => {
    region(g, skin, S([[-15, 20], [-14, 60], [-10, 92], [-16, 104], [-14, 114], [30, 116], [56, 113], [52, 104], [30, 98], [13, 86], [15, 54], [18, 20]]), null, 2.2);
    for (let k = 0; k < 4; k++) ink(g, 1.4, q => { q.moveTo(36 + k * 5, 104); q.lineTo(38 + k * 5, 113); });
    region(g, DYE.gold, q => q.rect(-15, 78, 29, 8), q => beadLine(q, -12, 82, 12, 82, 2, 6), 1.5);
    region(g, cloth, S([[-28, -4], [-22, -24], [0, -30], [22, -24], [29, 0], [31, 46], [12, 56], [-6, 50], [-28, 58]]), q => { for (let k = -2; k <= 3; k++) cutLine(q, 2.3, r => { r.moveTo(k * 9, -26); r.lineTo(k * 10, 40); }); beadLine(q, -26, 46, 30, 42, 2.2, 7); }, 2.2);
  }, { seed: 11 });
}
function skirt(col, trim) {
  return piece([-130, -20, 150, 220], g => {
    region(g, DYE.skin, S([[30, 192], [34, 206], [90, 210], [84, 196], [56, 186]]), null, 2);
    region(g, col, S([[-36, -10], [36, -10], [50, 40], [66, 110], [92, 190], [80, 200], [0, 204], [-88, 200], [-92, 190], [-66, 110], [-48, 40]]), q => {
      for (let k = -6; k <= 6; k++) cutLine(q, 2.6, r => { r.moveTo(k * 5.6, 14); r.quadraticCurveTo(k * 8, 80, k * 14, 156); });
    }, 2.6);
    region(g, trim, S([[-81, 160], [0, 170], [81, 160], [94, 192], [80, 202], [0, 206], [-88, 202], [-94, 192]]), q => { for (let k = -5; k <= 5; k++) coin(q, k * 16, 186 - Math.abs(k) * .8, 6.4); beadLine(q, -76, 169, 76, 169, 2.2, 8); }, 2);
  }, { seed: 5 });
}
function seated(col, skin, trim, tiger) {   // cross-legged; the seat line is at y = 62
  return piece([-160, -40, 170, 90], g => {
    region(g, col, S([[-38, -14], [38, -14], [78, 0], [138, 22], [150, 48], [118, 64], [0, 66], [-118, 64], [-148, 46], [-134, 20], [-78, 0]]), q => {
      for (let k = 0; k < 6; k++) { cutLine(q, 2.6, r => { r.moveTo(20 + k * 4, -8 + k * 5); r.quadraticCurveTo(80, 6 + k * 7, 140 - k * 6, 34 + k * 5); }); cutLine(q, 2.6, r => { r.moveTo(-20 - k * 4, -8 + k * 5); r.quadraticCurveTo(-80, 6 + k * 7, -140 + k * 6, 34 + k * 5); }); }
      if (tiger) for (let k = 0; k < 16; k++) fill(q, DYE.ink, E(-128 + k * 17, 24 + Math.sin(k * 2.1) * 16, 3.2, 11, k * .8));
    }, 2.6);
    region(g, trim, S([[-24, -8], [24, -8], [34, 58], [0, 68], [-34, 58]]), q => { for (let k = -2; k <= 2; k++) cutLine(q, 2.4, r => { r.moveTo(k * 7, -2); r.lineTo(k * 11, 60); }); }, 2);
    for (const s of [1, -1]) { region(g, skin, S([[s * 20, 52], [s * 40, 40], [s * 72, 44], [s * 84, 54], [s * 68, 63], [s * 28, 65]]), null, 2); for (let k = 0; k < 4; k++) ink(g, 1.3, q => { q.moveTo(s * (24 + k * 5), 52); q.lineTo(s * (22 + k * 5), 60); }); }
  }, { seed: 9 });
}
// ---------- the rig ----------
const armDeco = (c1) => q => { q.fillStyle = c1; q.fillRect(-30, 22, 60, 13); beadLine(q, -16, 28, 16, 28, 2.4, 7); ink(q, 1.6, r => { r.moveTo(-30, 22); r.lineTo(30, 22); r.moveTo(-30, 35); r.lineTo(30, 35); }); };
export function build() {
  const mk = (kind, skin, o) => {
    const heads = {}; for (const m of o.modes) heads[m] = headPiece(kind, m, skin);
    return { kind, heads, torso: torsoPiece(kind, skin), ua: limb(78, 19, 14, o.sleeve || skin, o.sleeve ? q => { lattice(q, -20, -16, 20, 70, 13, 2.6); q.fillStyle = o.trim; q.fillRect(-30, 66, 60, 14); } : armDeco(o.trim)),
      fa: forearm(68, 14, 10, skin, o.bang, false), ff: forearm(68, 14, 10, skin, o.bang, true), th: thigh(o.cloth), sh: shin(o.cloth, skin), sit: seated(o.cloth, skin, o.trim2 || o.trim, kind === 'shiva'), skirt: o.skirt ? skirt(o.cloth, o.trim) : null, hs: o.hs || 1 };
  };
  return {
    boy: mk('boy', DYE.skin, { modes: ['open', 'sad', 'closed', 'angry'], cloth: DYE.yellow, trim: DYE.red, bang: [DYE.gold], hs: 1.46 }),
    mother: mk('mother', '#e9bd86', { modes: ['open', 'sad', 'closed'], cloth: '#a8321c', trim: DYE.gold, sleeve: DYE.green, bang: [DYE.red, DYE.gold, DYE.red], skirt: true, hs: 1.12 }),
    sage: mk('sage', '#dca878', { modes: ['open'], cloth: DYE.orange, trim: DYE.brown, bang: ['#7a3418'], hs: 1.12 }),
    indra: mk('indra', '#e8b070', { modes: ['open'], cloth: DYE.crim, trim: DYE.gold, sleeve: DYE.jade, bang: [DYE.gold, DYE.red], hs: 1.12 }),
    shiva: mk('shiva', '#86b8fa', { modes: ['open', 'closed'], cloth: DYE.yellow, trim: '#7a3418', trim2: DYE.orange, bang: ['#7a3418', DYE.gold], hs: 1.06 }),
    elephant: elephant(), bull: bull(false), cow: bull(true), front: shivaFront(),
  };
}
function bone(g, p, a, b, k = 1) { g.save(); g.translate(a[0], a[1]); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) - PI / 2); g.scale(k, 1); drawPiece(g, p); g.restore(); }
function ik(a, t, l1, l2, bend) { let dx = t[0] - a[0], dy = t[1] - a[1], d = Math.hypot(dx, dy) || 1; const m = (l1 + l2) * .995; if (d > m) { dx *= m / d; dy *= m / d; d = m; } d = Math.max(d, Math.abs(l1 - l2) + 8);
  const A = Math.atan2(dy, dx), c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))), e = A + bend * c; return [[a[0] + Math.cos(e) * l1, a[1] + Math.sin(e) * l1], [a[0] + dx, a[1] + dy]]; }
// pose: x,y (hip), s, dir, lean, head, mode, F/B = hand targets (hip-local units), lower 'legs'|'sit'|'skirt', walk phase, hold(g) at front hand
export function figure(g, d, o, t, seed = 1) {
  const n = (k, a) => (vnoise(t * 1.7 + seed * 31 + k * 9) - .5) * a, s = o.s, dir = o.dir || 1, tr = o.trem ?? 1;
  const lean = (o.lean || 0) + n(1, .03 * tr), X = o.x + n(2, 6 * tr), Y = o.y + n(3, 4 * tr);
  g.save(); g.translate(X, Y); g.scale(dir * s, s);
  const R = (x, y) => [x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean)];
  const sF = R(-24, -112), sB = R(28, -112), F = o.F || [18, 20], B = o.B || [44, 10];
  const f = ik(sF, [F[0] + n(4, 4), F[1] + n(5, 4)], 78, 68, o.bF ?? 1), b = ik(sB, [B[0] + n(6, 4), B[1] + n(7, 4)], 78, 68, o.bB ?? 1);
  const hand = (e, h) => { const a = Math.atan2(h[1] - e[1], h[0] - e[0]); return [h[0] + Math.cos(a) * 18, h[1] + Math.sin(a) * 18]; };
  // rod
  if (g.globalCompositeOperation !== 'destination-out') { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .28; ink(g, 3 / s, q => { q.moveTo(0, -60); q.lineTo(-40, 900); }, '#5a4028'); g.restore(); }
  bone(g, d.ua, sB, b[0], .92); bone(g, o.fistB ? d.ff : d.fa, b[0], b[1], .92); rivet(g, ...b[0]);
  if (o.holdB) { g.save(); g.translate(...hand(...b)); o.holdB(g); g.restore(); }
  const low = o.lower || 'legs';
  if (low === 'legs') {
    const w = o.walk ?? null, L = k => w === null ? [k * .1 + (o.stance || 0) * k, .04] : [Math.sin(w + (k > 0 ? 0 : PI)) * .55, Math.max(0, Math.cos(w + (k > 0 ? 0 : PI) + .5)) * .9];
    for (const k of [1, -1]) { const [a, kn] = L(k), hx = k * 10; const K = [hx + Math.sin(a) * 90, Math.cos(a) * 90]; g.save(); g.translate(K[0], K[1]); g.rotate(-a + kn); drawPiece(g, d.sh); g.restore(); bone(g, d.th, [hx, 0], K); rivet(g, ...K); }
  } else if (low === 'skirt') { g.save(); g.rotate(n(8, .05)); drawPiece(g, d.skirt); g.restore(); }
  else drawPiece(g, d.sit);
  g.save(); g.rotate(lean); drawPiece(g, d.torso); g.restore();
  const N = R(0, -134); g.save(); g.translate(...N); g.rotate(lean * .6 + (o.head || 0) + n(9, .04 * tr)); g.scale(d.hs, d.hs); drawPiece(g, d.heads[o.mode || 'open']); g.restore();
  bone(g, d.ua, sF, f[0]); bone(g, o.fist ? d.ff : d.fa, f[0], f[1]); rivet(g, ...sF); rivet(g, ...f[0]);
  const hf = hand(...f); if (o.hold) { g.save(); g.translate(...hf); o.hold(g); g.restore(); }
  g.restore();
  const W = p => [X + dir * s * p[0], Y + s * p[1]];
  return { F: W(hf), B: W(hand(...b)), head: W([N[0], N[1] - 80 * d.hs]) };
}
// ---------- animals (feet at y=0) ----------
function elephant() {
  const col = '#f1e4c8', body = piece([-330, -430, 300, -60], g => {
    ink(g, 9, q => { q.moveTo(-262, -300); q.quadraticCurveTo(-312, -220, -290, -120); }, DYE.ink); ink(g, 5, q => { q.moveTo(-262, -300); q.quadraticCurveTo(-312, -220, -290, -120); }, col);
    region(g, col, S([[-262, -200], [-270, -300], [-190, -372], [-40, -392], [110, -372], [210, -340], [252, -260], [220, -160], [120, -110], [-60, -96], [-200, -118]]), q => { for (let k = 0; k < 5; k++) { cutLine(q, 2.4, r => r.arc(-190, -220, 26 + k * 13, 1.9, 3.9)); cutLine(q, 2.4, r => r.arc(150, -230, 26 + k * 13, .2, 1.7)); } }, 3);
    region(g, DYE.red, S([[-176, -372], [-40, -396], [96, -378], [112, -300], [104, -170], [-40, -150], [-180, -176], [-186, -300]]), q => { lattice(q, -176, -340, 104, -210, 34, 6); }, 2.8);
    region(g, DYE.gold, P([[-182, -204], [-40, -182], [106, -200], [104, -164], [-40, -144], [-182, -170]]), q => { for (let k = 0; k < 11; k++) coin(q, -166 + k * 26, -178 + Math.abs(k - 5) * -2 + 4, 8.5); }, 2.4);
    for (let k = 0; k < 12; k++) region(g, DYE.gold, S([[-176 + k * 25, -158], [-184 + k * 25, -138], [-168 + k * 25, -132], [-160 + k * 25, -146]]), null, 1.5);
  }, { seed: 21, ss: 2.4 });
  const head = piece([-140, -190, 230, 330], g => {
    // trunk + skull
    region(g, col, S([[-70, -110], [-20, -156], [50, -150], [100, -100], [118, -30], [126, 60], [136, 150], [168, 206], [204, 196], [214, 214], [180, 246], [130, 236], [92, 170], [78, 80], [56, 40], [0, 60], [-60, 20]]), q => { for (let k = 0; k < 12; k++) cutLine(q, 2.6, r => { const y = 40 + k * 15; r.moveTo(76 + k * 2, y); r.quadraticCurveTo(100 + k * 2, y + 7, 124 + k * 2.4, y - 5); }); }, 3);
    region(g, DYE.white, S([[58, 26], [92, 70], [140, 88], [180, 70], [146, 74], [104, 48], [82, 14]]), q => beadLine(q, 84, 42, 92, 56, 2.4, 7), 2.4);
    region(g, DYE.red, S([[-20, -156], [50, -152], [98, -104], [92, -70], [50, -80], [30, -44], [6, -92], [-40, -120]]), q => { coin(q, 34, -106, 17); beadLine(q, -16, -138, 40, -140, 3, 10); beadLine(q, 66, -122, 88, -86, 3, 10); }, 2.4);
    region(g, DYE.gold, C(36, -40, 10), null, 1.8);
    eye(g, 76, -34, 30, 'open');
    region(g, '#e4c79a', S([[-30, -100], [-90, -104], [-128, -50], [-118, 30], [-70, 84], [-34, 50], [-8, -20]]), q => { for (let k = 0; k < 5; k++) cutLine(q, 3, r => r.arc(-30, -20, 34 + k * 15, 1.9, 4.2)); beadLine(q, -112, -44, -72, 66, 3.4, 12); }, 2.8);
  }, { seed: 22, ss: 2.4 });
  const leg = piece([-60, -40, 66, 196], g => { region(g, col, S([[-46, -30], [44, -30], [42, 60], [40, 150], [54, 178], [50, 186], [-46, 186], [-50, 176], [-38, 150], [-42, 60]]), q => { for (let k = 0; k < 4; k++) cutLine(q, 2.4, r => { r.moveTo(-40, 30 + k * 22); r.quadraticCurveTo(0, 40 + k * 22, 42, 28 + k * 22); }); }, 2.8);
    region(g, DYE.gold, q => q.rect(-44, 128, 88, 15), q => beadLine(q, -38, 135, 38, 135, 3.6, 11), 2); for (let k = 0; k < 4; k++) region(g, DYE.white, E(-30 + k * 24, 178, 9, 8), null, 1.5); }, { seed: 23, ss: 2.4 });
  return { body, head, leg };
}
export function drawElephant(g, e, o, t) {
  const w = o.walk ?? 0, a = o.walk == null ? 0 : .2, n = (vnoise(t * 1.4 + 5) - .5);
  g.save(); g.translate(o.x, o.y + (a ? -Math.abs(Math.sin(w)) * 8 * o.s : 0)); g.scale((o.dir || 1) * o.s, o.s);
  const leg = (x, ph, al) => { g.save(); g.translate(x, -182); g.rotate(Math.sin(w + ph) * a); drawPiece(g, e.leg); g.restore(); };
  leg(-110, 1.6); leg(170, 4.4); leg(-196, 0); leg(96, 3); drawPiece(g, e.body);
  g.save(); g.translate(226, -292); g.rotate(n * .1 + Math.sin(t * 1.9) * .03 + (o.head || 0)); drawPiece(g, e.head); g.restore(); g.restore();
}
function bull(cow) {
  const col = cow ? '#d99a55' : '#f6ecd6', dk = cow ? '#b06f34' : '#dcc496';
  const body = piece([-260, -360, 240, -70], g => {
    ink(g, 8, q => { q.moveTo(-196, -262); q.quadraticCurveTo(-246, -190, -222, -100); }, DYE.ink); region(g, DYE.ink, S([[-230, -108], [-214, -112], [-206, -80], [-222, -72], [-238, -84]]), null, 1);
    region(g, col, S([[-204, -180], [-206, -252], [-150, -284], [-40, -272], [40, -280], ...(cow ? [[90, -290], [140, -290]] : [[66, -330], [108, -350], [140, -320], [150, -290]]), [206, -262], [214, -200], [170, -142], [90, -116], [-60, -112], [-160, -130]]), q => { for (let k = 0; k < 4; k++) { cutLine(q, 2.4, r => r.arc(-142, -196, 22 + k * 12, 1.8, 4)); cutLine(q, 2.4, r => r.arc(132, -206, 22 + k * 12, .1, 1.8)); } }, 2.8);
    if (cow) region(g, '#e6b08c', S([[-120, -118], [-70, -112], [-74, -84], [-96, -76], [-118, -88]]), null, 2);
    region(g, cow ? DYE.green : DYE.red, S([[-120, -282], [-30, -276], [40, -284], [46, -220], [36, -160], [-36, -148], [-116, -162], [-126, -220]]), q => { lattice(q, -116, -262, 40, -190, 26, 4.6); beadLine(q, -112, -174, 34, -172, 4, 13); }, 2.4);
  }, { seed: 31, ss: 2.4 });
  const head = piece([-110, -220, 200, 160], g => {
    const horn = q => smooth(q, [[36, -96], [30, -140], [52, -186], [84, -206], [70, -170], [66, -130], [62, -92]]);
    region(g, DYE.ink, horn, q => { for (let k = 0; k < 4; k++) cutLine(q, 2.4, r => { r.moveTo(28, -112 - k * 17); r.lineTo(72, -120 - k * 17); }); }, 2);
    region(g, col, S([[-90, -40], [-40, -92], [20, -108], [70, -98], [100, -66], [140, -20], [164, 14], [156, 38], [126, 44], [92, 26], [56, 14], [30, 60], [10, 118], [-26, 130], [-60, 90], [-96, 30]]), q => { for (let k = 0; k < 6; k++) cutLine(q, 2.6, r => { r.moveTo(-60 + k * 14, -40 + k * 4); r.quadraticCurveTo(-34 + k * 12, 40, -40 + k * 12, 118); }); }, 2.8);
    region(g, dk, S([[118, -8], [146, -2], [166, 16], [156, 40], [126, 44], [112, 22]]), q => { cut(q, E(148, 14, 5, 3.4)); cutLine(q, 2, r => { r.moveTo(156, 30); r.lineTo(126, 28); }); }, 2);
    region(g, dk, S([[24, -86], [-14, -108], [-50, -92], [-30, -72], [10, -66]]), null, 2.2);
    eye(g, 76, -48, 32, 'open');
    region(g, DYE.gold, S([[52, -100], [74, -96], [98, -66], [88, -60], [64, -78]]), q => beadLine(q, 60, -90, 90, -66, 2.4, 7), 1.7);
    for (let k = 0; k < 8; k++) region(g, DYE.gold, C(-72 + k * 14.5, 56 + Math.sin(k / 7 * PI) * 30, 7.5), q => cut(q, C(-72 + k * 14.5, 56 + Math.sin(k / 7 * PI) * 30, 2.6)), 1.6);
    if (!cow) region(g, DYE.gold, S([[-22, 88], [-2, 88], [6, 118], [-30, 118]]), q => cut(q, C(-12, 106, 4)), 2);
  }, { seed: 32, ss: 2.4 });
  const leg = piece([-46, -40, 50, 172], g => { region(g, col, S([[-34, -30], [34, -30], [24, 30], [15, 70], [17, 120], [20, 140], [-18, 140], [-14, 118], [-15, 72], [-28, 30]]), null, 2.6); region(g, DYE.ink, P([[-19, 138], [21, 138], [27, 160], [-22, 160]]), null, 1.6); region(g, DYE.gold, q => q.rect(-18, 112, 37, 10), q => beadLine(q, -14, 117, 15, 117, 2.6, 8), 1.6); }, { seed: 33, ss: 2.4 });
  return { body, head, leg };
}
export function drawBull(g, b, o, t) {
  const n = vnoise(t * 1.6 + 3) - .5; g.save(); g.translate(o.x, o.y); g.rotate((o.dir || 1) * (o.rot || 0)); g.scale((o.dir || 1) * o.s, o.s);
  const L = o.legs || [0, 0, 0, 0], leg = (x, a) => { g.save(); g.translate(x, -158); g.rotate(a); drawPiece(g, b.leg); g.restore(); };
  leg(-108, L[1]); leg(134, L[3]); leg(-164, L[0]); leg(84, L[2]); drawPiece(g, b.body);
  g.save(); g.translate(190, -262); g.rotate(n * .08 + (o.head || 0)); drawPiece(g, b.head); g.restore(); g.restore();
}
// ---------- Shiva, frontal, seated: origin = seat line centre ----------
function shivaFront() {
  const sk = '#86b8fa', hair = '#3a2014';
  const halo = piece([-430, -430, 430, 430], g => {
    for (let k = 0; k < 36; k++) { const a = k / 36 * TAU; g.save(); g.rotate(a); g.translate(0, -338); region(g, k % 2 ? DYE.red : DYE.orange, q => flameTongue(q, 74, 52, k % 2 ? 1 : -1), q => cut(q, E(2, -24, 5, 14)), 2); g.restore(); }
    region(g, DYE.gold, q => { C(0, 0, 344)(q); }, null, 2.6); cut(g, C(0, 0, 290)); ink(g, 2.6, C(0, 0, 290));
    for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; coin(g, Math.cos(a) * 317, Math.sin(a) * 317, 12); }
  }, { ss: 1.6, seed: 41 });
  const sit = piece([-330, -120, 330, 130], g => {
    region(g, DYE.yellow, S([[-76, -60], [76, -60], [170, -30], [290, 20], [312, 70], [250, 100], [0, 106], [-250, 100], [-312, 70], [-290, 20], [-170, -30]]), q => {
      for (let j = 0; j < 3; j++) for (let k = 0; k < 24; k++) fill(q, DYE.ink, E(-290 + k * 25 + j * 9, -26 + j * 42 + Math.sin(k * 1.7) * 10, 5, 17, Math.sin(k * 2.3 + j) * .9));
      cutLine(q, 5, r => { r.moveTo(-70, -30); r.quadraticCurveTo(-190, 0, -290, 60); r.moveTo(70, -30); r.quadraticCurveTo(190, 0, 290, 60); });
    }, 3.4);
    for (const s of [1, -1]) { region(g, sk, S([[s * 24, 84], [s * 70, 54], [s * 150, 58], [s * 184, 78], [s * 150, 98], [s * 50, 104]]), null, 3); region(g, DYE.gold, q => q.rect(s * 140 - 8, 54, 16, 46), q => beadLine(q, s * 140, 60, s * 140, 96, 3.4, 9), 2); for (let k = 0; k < 4; k++) ink(g, 2, q => { q.moveTo(s * (34 + k * 9), 78 - k * 4); q.lineTo(s * (32 + k * 9), 96); }); }
    region(g, DYE.orange, S([[-46, -56], [46, -56], [64, 70], [0, 110], [-64, 70]]), q => { for (let k = -3; k <= 3; k++) cutLine(q, 4, r => { r.moveTo(k * 11, -40); r.lineTo(k * 16, 92); }); }, 3);
  }, { ss: 2, seed: 42 });
  const torso = piece([-200, -400, 200, 20], g => {
    region(g, sk, S([[-84, 0], [-74, -80], [-98, -180], [-140, -262], [-116, -304], [-46, -322], [-40, -372], [40, -372], [46, -322], [116, -304], [140, -262], [98, -180], [74, -80], [84, 0]]), q => {
      cutLine(q, 3.4, r => r.arc(-50, -212, 36, .5, 2.7)); cutLine(q, 3.4, r => r.arc(50, -212, 36, .4, 2.6)); cut(q, C(0, -58, 5)); for (let k = 0; k < 3; k++) cutLine(q, 5, r => { r.moveTo(-46, -128 + k * 15); r.lineTo(46, -128 + k * 15); }); }, 3.6);
    region(g, '#2f62a8', S([[-41, -372], [41, -372], [46, -324], [0, -312], [-46, -324]]), q => waves(q, -50, -362, 50, -310, 12, 3), 3);
    for (let j = 0; j < 3; j++) { const n = 15 + j * 5; for (let k = 0; k <= n; k++) { const a = .12 + k * (PI - .24) / n; region(g, '#7a3418', C(Math.cos(a) * (62 + j * 20), -312 + Math.sin(a) * (44 + j * 46), 8.4), q => cut(q, C(Math.cos(a) * (62 + j * 20), -312 + Math.sin(a) * (44 + j * 46), 2.2)), 1.7); } }
    // serpent round the neck, hood on the right shoulder
    const sn = q => { q.moveTo(-60, -334); q.bezierCurveTo(-40, -262, 60, -262, 92, -318); }; ink(g, 25, sn, DYE.ink); ink(g, 19, sn, DYE.jade); cut(g, q => { for (let k = 1; k < 10; k++) { const u = k / 10, v = 1 - u; C(v * v * v * -60 + 3 * v * v * u * -40 + 3 * v * u * u * 60 + u * u * u * 92, v * v * v * -334 + 3 * (v * v * u + v * u * u) * -262 + u * u * u * -318, 4)(q); } }, 'nonzero');
    region(g, DYE.jade, S([[82, -312], [74, -346], [92, -384], [116, -392], [138, -376], [142, -344], [116, -312]]), q => { cut(q, C(100, -360, 5)); cut(q, C(124, -360, 5)); cutLine(q, 3, r => r.arc(112, -350, 14, .3, 2.8)); }, 2.8);
    region(g, DYE.gold, S([[-86, -14], [0, -6], [86, -14], [88, 14], [0, 24], [-88, 14]]), q => { for (let k = -5; k <= 5; k++) coin(q, k * 16, 4, 6.6); }, 2.6);
  }, { ss: 2, seed: 43 });
  const head = mode => piece([-190, -400, 190, 60], g => {
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) region(g, hair, S([[s * 60, -160], [s * (104 + k * 14), -130], [s * (100 + k * 16), -50], [s * (128 + k * 14), 24], [s * (108 + k * 15), 36], [s * (82 + k * 15), -40], [s * (80 + k * 6), -120]]), q => cutLine(q, 3, r => { r.moveTo(s * 70, -150); r.quadraticCurveTo(s * (96 + k * 15), -60, s * (112 + k * 14), 24); }), 2.2);
    region(g, sk, S([[0, 18], [-42, 6], [-74, -36], [-86, -90], [-78, -150], [-40, -186], [40, -186], [78, -150], [86, -90], [74, -36], [42, 6]]), null, 3.6);
    for (const s of [1, -1]) {
      region(g, sk, S([[s * 82, -108], [s * 100, -112], [s * 104, -84], [s * 92, -56], [s * 78, -64]]), null, 2.6); region(g, DYE.gold, C(s * 94, -40, 15), q => cut(q, C(s * 94, -40, 6.5)), 2.4);
      const x = s * 39, y = -86; if (mode === 'closed') ink(g, 4.6, q => { q.moveTo(x - 26, y - 2); q.quadraticCurveTo(x, y + 18, x + 26, y - 2); });
      else { const al = q => { q.moveTo(x - 30, y + (s < 0 ? -3 : 3)); q.quadraticCurveTo(x, y - 25, x + 30, y + (s < 0 ? 3 : -3)); q.quadraticCurveTo(x, y + 17, x - 30, y + (s < 0 ? -3 : 3)); q.closePath(); }; fill(g, '#fff6e6', al); ink(g, 4, al); fill(g, DYE.ink, C(x, y - 3, 9.4)); }
      ink(g, 5.2, q => { q.moveTo(s * 12, y - 24); q.quadraticCurveTo(s * 40, y - 46, s * 74, y - 20); });
      ink(g, 2.6, q => q.arc(s * 50, -38, 12, 0, 4.6), '#eaf4ff');
    }
    ink(g, 3, q => { q.moveTo(-7, -84); q.quadraticCurveTo(-10, -56, -17, -46); q.quadraticCurveTo(0, -34, 17, -46); });
    fill(g, DYE.red, S([[-28, -21], [-8, -28], [0, -25], [8, -28], [28, -21], [12, -9], [-12, -9]])); ink(g, 2.6, q => { q.moveTo(-32, -23); q.quadraticCurveTo(0, -12, 32, -23); });
    for (let k = 0; k < 3; k++) ink(g, 5, q => { q.moveTo(-52, -156 + k * 13); q.quadraticCurveTo(0, -164 + k * 13, 52, -156 + k * 13); }, '#fff6e6');
    const te = q => { q.moveTo(0, -172); q.quadraticCurveTo(19, -146, 0, -120); q.quadraticCurveTo(-19, -146, 0, -172); q.closePath(); }; region(g, DYE.red, te, null, 3); cut(g, C(0, -146, 5));
    region(g, hair, S([[-90, -128], [-70, -186], [0, -178], [70, -186], [90, -128], [100, -176], [60, -226], [-60, -226], [-100, -176]]), q => { for (let k = -5; k <= 5; k++) cutLine(q, 3.4, r => { r.moveTo(k * 9, -230); r.quadraticCurveTo(k * 13, -196, k * 17, -140); }); }, 3);
    region(g, hair, S([[-62, -214], [-88, -262], [-70, -318], [-30, -356], [30, -356], [70, -318], [88, -262], [62, -214]]), q => { for (let k = 0; k < 6; k++) cutLine(q, 4.4, r => { r.moveTo(-90, -232 - k * 20); r.quadraticCurveTo(0, -206 - k * 23, 90, -232 - k * 20); }); cloud(q, 0, -330, 16, 0, 3.4); }, 3.2);
    region(g, DYE.gold, S([[-72, -212], [0, -222], [72, -212], [74, -232], [0, -243], [-74, -232]]), q => beadLine(q, -62, -224, 62, -224, 3.6, 12), 2.4);
    region(g, '#fff6e2', q => { q.arc(66, -292, 41, -1.2, 2.2); q.arc(51, -304, 36, 1.95, -.95, true); q.closePath(); }, null, 3);
    // Ganga: a thin spout of light
    cutLine(g, 6, q => { q.moveTo(-14, -356); q.quadraticCurveTo(-40, -396, -78, -372); q.quadraticCurveTo(-120, -340, -132, -262); });
  }, { ss: 2, seed: 44 });
  const trident = piece([-80, -160, 80, 900], g => {
    region(g, DYE.brown, q => q.rect(-7, 0, 14, 890), q => { for (let k = 0; k < 40; k++) coin(q, 0, 40 + k * 22, 4); }, 2.4);
    region(g, DYE.gold, S([[0, -150], [16, -108], [12, -40], [14, 6], [-14, 6], [-12, -40], [-16, -108]]), q => cutLine(q, 3, r => { r.moveTo(0, -120); r.lineTo(0, -40); }), 2.6);
    for (const s of [1, -1]) region(g, DYE.gold, S([[s * 6, 8], [s * 52, -8], [s * 60, -60], [s * 44, -124], [s * 74, -84], [s * 78, -20], [s * 54, 20], [s * 10, 28]]), q => cutLine(q, 3, r => { r.moveTo(s * 20, 12); r.quadraticCurveTo(s * 66, 0, s * 66, -62); }), 2.6);
    region(g, DYE.red, S([[0, 26], [34, 52], [40, 100], [10, 74], [-6, 108], [-30, 60]]), null, 2);
  }, { ss: 2, seed: 45 });
  const ua = limb(150, 38, 28, sk, q => { q.fillStyle = DYE.gold; q.fillRect(-50, 48, 100, 24); beadLine(q, -30, 60, 30, 60, 4.4, 13); ink(q, 2.4, r => { r.moveTo(-50, 48); r.lineTo(50, 48); r.moveTo(-50, 72); r.lineTo(50, 72); }); });
  const fa = piece([-68, -52, 80, 270], g => { g.scale(1.95, 1.95); drawPieceRaw(g, sk); }, { ss: 2, seed: 46 });
  return { halo, sit, torso, head: head('open'), trident, ua, fa };
}
function drawPieceRaw(g, sk) { // forearm + open hand, drawn directly
  const len = 68, F = [[-9, -.14, 30], [-3, -.03, 35], [4, .08, 33], [10, .2, 26]];
  for (const [x, a, l] of F) { g.save(); g.translate(x, len + 13); g.rotate(-a); region(g, sk, S([[-4.4, 0], [-4.4, l * .8], [0, l], [4.4, l * .8], [4.4, 0]]), null, 1.6); g.restore(); }
  region(g, sk, S([[10, len + 2], [22, len + 10], [27, len + 25], [21, len + 27], [12, len + 17]]), null, 1.6);
  region(g, sk, S([[-12, len - 4], [-15, len + 14], [-8, len + 24], [8, len + 24], [15, len + 12], [11, len - 4]]), null, 1.7); fill(g, DYE.red, C(0, len + 13, 5)); 
  region(g, sk, q => { q.arc(0, 0, 14, PI, 0); q.lineTo(10, len + 2); q.lineTo(-10, len + 2); q.closePath(); }, null, 1.9);
  for (let k = 0; k < 2; k++) region(g, k ? DYE.gold : '#7a3418', q => q.rect(-13, len - 5 - k * 9, 26, 7), q => beadLine(q, -10, len - 1.5 - k * 9, 10, len - 1.5 - k * 9, 1.5, 5), 1.2);
}
export function drawShivaFront(g, d, o, t) { // o: x,y (seat), s, raise 0..1 (blessing hand), halo
  const br = Math.sin(t * 1.5) * 3; g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s);
  if (o.halo !== 0) { g.save(); g.translate(0, -540 + br); g.rotate(t * .06); g.scale(o.halo ?? 1, o.halo ?? 1); drawPiece(g, d.halo); g.restore(); }
  g.save(); g.translate(-262, -760); g.rotate(-.03 + Math.sin(t) * .006); drawPiece(g, d.trident); g.restore();
  const up = o.raise ?? 1, arm = (s, h, bend) => { const a = [s * 108, -346 + br], [e, w] = ik(a, h, 150, 132, bend); bone(g, d.ua, a, e); bone(g, d.fa, e, w); rivet(g, ...e, 6); };
  drawPiece(g, d.sit); g.save(); g.translate(0, -90 + br); drawPiece(g, d.torso); g.restore();
  arm(1, [214 + 10 * up, -170 - 220 * up], 1); arm(-1, [-188, -96], 1);
  g.save(); g.translate(0, -470 + br); g.rotate(Math.sin(t * .8) * .012); drawPiece(g, d.head); g.restore(); g.restore();
}
