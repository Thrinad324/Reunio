import { canvas, drawPiece, DYE, ink } from './carve.js';
import * as PU from './puppets.js';
import { OFF, DUR, LINES, SHOT as K } from './story.js';
import { clamp, lerp, seg, ss, eio, eo, ei, back, spring, vnoise, hash } from '/core/lib.js';
const PI = Math.PI, TAU = PI * 2, GY = 1400;
const key = (t, ...k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ss((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]))); return k[k.length - 1][1]; };
const keyV = (t, ...k) => k[0][1].map((_, j) => key(t, ...k.map(([a, v]) => [a, v[j]])));

export function run(D, A, gl) {
  const W = 1080, H = 1920, [T, g] = canvas(W, H), [F, f] = canvas(W, H), [M, m] = canvas(W, H);
  // puppets in front of the milk hold its light back: draw each one on the cloth, then take its shape out of the light
  let lift = 0; const occ = fn => (...a) => { const v = fn(...a); if (!lift) { m.save(); m.globalCompositeOperation = 'destination-out'; m.globalAlpha = .84; fn(m, ...a.slice(1)); m.restore(); } return v; };
  const figure = occ(PU.figure), drawElephant = occ(PU.drawElephant), drawBull = occ(PU.drawBull), drawShivaFront = occ(PU.drawShivaFront);
  const stand = s => GY - 207 * s;
  let cam, t, base;                                    // cam = [cx, cy, zoom, roll]
  const setCam = c => { cam = c; base = new DOMMatrix().translate(W / 2, H / 2).scale(c[2]).rotate(c[3] || 0).translate(-c[0], -c[1]); g.setTransform(base); m.setTransform(base); };
  // o: rot, sx, sy, blur, a, mul
  const put = (p, x, y, s = 1, o = {}) => { g.save(); if (o.mul) g.globalCompositeOperation = 'multiply'; g.globalAlpha = o.a ?? 1; if (o.blur > .3) g.filter = `blur(${o.blur}px)`; g.translate(x, y); g.rotate(o.rot || 0); g.scale(s * (o.sx ?? 1), s * (o.sy ?? 1)); drawPiece(g, p); g.restore(); if (!lift && o.dark) { m.save(); m.globalCompositeOperation = 'destination-out'; m.globalAlpha = .84; m.translate(x, y); m.rotate(o.rot || 0); m.scale(s * (o.sx ?? 1), s * (o.sy ?? 1)); drawPiece(m, p); m.restore(); } };
  // press onto the cloth / lift off it
  const press = (u, fn, x, y) => { u = clamp(u); if (u <= 0) return; const e = eo(u), k = lerp(2.3, 1, e); g.save(); g.globalAlpha = clamp(u * 2.4); if (u < 1) g.filter = `blur(${(1 - e) * 30}px)`; g.translate(x, y); g.scale(k, k); g.translate(-x, -y); lift++; fn(); lift--; g.restore(); };
  const ground = (y = GY, dx = 0) => { for (let k = -2; k < 5; k++) put(A.ground, k * 1200 + dx, y, 1, { dark: 1 }); };
  const glow = (x, y, r, a) => { const q = m.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(.3, `rgba(255,255,255,${a * .42})`); q.addColorStop(1, 'rgba(255,255,255,0)'); m.globalCompositeOperation = 'lighter'; m.fillStyle = q; m.beginPath(); m.arc(x, y, r, 0, TAU); m.fill(); };
  // the only pure light: milk in a cup (at W position p)
  const milkCup = (p, s, lvl = 1, a = 1) => { m.globalCompositeOperation = 'lighter'; m.fillStyle = `rgba(255,255,255,${a})`; m.beginPath(); m.ellipse(p[0], p[1] - 26 * s, 25 * s, 9 * s * lvl, 0, 0, TAU); m.fill(); glow(p[0], p[1] - 26 * s, 170 * s, .55 * a); };
  const cupIn = (rot = 0, milk) => q => { q.save(); q.rotate(rot); drawPiece(q, A.cup); if (milk) { q.fillStyle = '#fffaf0'; q.beginPath(); q.ellipse(0, -26, 25, 8, 0, 0, TAU); q.fill(); } else if (milk === 0) { q.fillStyle = '#b59b78'; q.beginPath(); q.ellipse(0, -26, 24, 7, 0, 0, TAU); q.fill(); } q.restore(); };
  // band of milk ocean: crest at y, drawn as light plus thin carved lines
  const sea = (y, k, dx, amp = 1, dim = 1) => { const x = -300 + ((dx % 150) + 150) % 150, yy = y + Math.sin(t * 1.3 + k * 1.9) * 12 * amp; put(k % 2 ? A.w1 : A.w2, x, yy); m.globalCompositeOperation = 'source-over'; m.fillStyle = `rgb(${dim * 255},${dim * 255},${dim * 255})`; A.wavePath(m, x, yy, 900); m.fill(); };
  const drop = (x, y, r, a = 1) => { g.save(); g.fillStyle = '#fff'; g.strokeStyle = DYE.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r * 2); g.bezierCurveTo(x + r * .4, y - r, x + r, y - r * .3, x + r, y + r * .2); g.arc(x, y + r * .2, r, 0, PI); g.bezierCurveTo(x - r, y - r * .3, x - r * .4, y - r, x, y - r * 2); g.fill(); g.stroke(); g.restore(); glow(x, y, r * 5, .7 * a); };
  const sob = t => Math.sin(t * 9) * .035 + Math.sin(t * 5.3) * .02;
  const tears = (h, s, t, dir = 1) => { for (let k = 0; k < 2; k++) { const u = ((t * 1.1 + k * .5) % 1), x = h[0] + dir * 40 * s, y = h[1] + 24 * s + u * u * 170 * s; drop(x, y, 5.5 * s, 1 - u); } };
  const syll = (r, cx, cy, ph, s, a = 1) => { A.syl.forEach((p, i) => { const an = -PI / 2 + (i - 2) * .56 + ph, x = cx + Math.cos(an) * r, y = cy + Math.sin(an) * r; const u = clamp(a * 5 - i); if (u > 0) press(u, () => { put(p, x, y, s, { rot: Math.sin(t * 1.7 + i) * .05 }); glow(x, y, 110 * s, .55 * u); }, x, y); }); };

  // ------------------------------------------------------------------ scenes: each returns lamp settings
  const scenes = [
  { a: 0, b: K.name, fn(t) { // the hook: the cup falls, he cries, the light of milk rises behind him
      const z = key(t, [0, 1.2], [2.5, 1.32], [4.9, 1.0]); setCam([key(t, [0, 500], [4.9, 540]), key(t, [0, 960], [2.5, 900], [4.9, 960]), z]);
      const rise = ss(seg(t, 2.35, 4.5)); 
      if (rise > 0) { put(A.mWarm, -200, 1420, 1, { a: 1 - rise * .6 }); [0, 1, 2].forEach(k => sea(lerp(1560 + k * 60, 720 + k * 170, rise), k, t * (26 + k * 14) * (k % 2 ? -1 : 1), 1.2, .55 + .2 * k)); } else put(A.mWarm, -200, 1420);
      ground(); if (rise > 0) glow(640, 700, 700, .25 * rise);
      const h = figure(g, D.boy, { x: 520, y: 1160, s: 1.75, mode: t < 2.5 ? 'closed' : 'sad', head: key(t, [0, .12], [2.3, .2], [3.2, -.28]) + (t < 2.6 ? sob(t) : 0), lean: key(t, [0, .1], [2.6, .12], [3.3, -.08]), F: keyV(t, [0, [66, -190]], [2.4, [60, -186]], [3.3, [92, -150]]), B: keyV(t, [0, [84, -170]], [2.4, [78, -176]], [3.3, [104, -120]]), bF: 1, trem: t < 2.6 ? 2 : 1 }, t, 1);
      if (t < 2.7) tears(h.head, 1.75, t);
      const u = seg(t, .1, .42), cy = t < .42 ? lerp(960, 1372, u * u) : 1372 - Math.abs(Math.sin(seg(t, .42, .95) * PI * 1.5)) * 60 * (1 - seg(t, .42, .95)), cx = 760 + eo(seg(t, .1, 1.3)) * 70; put(A.cup, cx, cy, 1.5, { rot: lerp(.2, PI / 2 + TAU, eo(seg(t, .1, 1.3))) });
      return { I: key(t, [0, 0], [.25, .72], [2.4, .62], [4.2, .8]), x: 620, y: 760, milk: 1.5 };
  } },
  { a: K.name, b: K.ashram, fn(t) { const u = t - K.name; setCam([540, 940, 1 + u * .02]); ground();
      press(seg(u, 0, .4), () => { for (const x of [250, 830]) { g.save(); g.globalAlpha = .4; ink(g, 5, q => { q.moveTo(x, 700); q.lineTo(x + (x - 540) * .3, -200); }, '#4a3018'); g.restore(); } put(A.name, 540, 320 + Math.sin(t * 2) * 3, 1.12, { rot: Math.sin(t * 1.3) * .012 }); }, 540, 375);
      figure(g, D.boy, { x: 520, y: stand(1.36), s: 1.36, mode: 'open', head: key(u, [0, 0], [.8, -.2], [2, -.16]), F: keyV(u, [0, [30, 10]], [.9, [96, -170]], [2.2, [92, -160]]), B: [60, 0] }, t, 1);
      return { I: .72, x: 540, y: 560, milk: 1 };
  } },
  { a: K.ashram, b: K.poor, fn(t) { const u = t - K.ashram, pan = ss(seg(u, 2.05, 2.55)); // ashram -> home
      setCam([lerp(560, 2150, pan), key(u, [0, 940], [2, 980], [2.6, 960], [6, 980]), key(u, [0, 1.05], [2, 1.28], [2.5, 1.06], [6.1, 1.26])]);
      put(A.tree, 120, GY + 4, .98); put(A.hut, 1330, GY + 4, .95); put(A.tree, 2720, GY + 4, .9); put(A.hut, 1700, GY + 4, 1.1); ground();
      drawBull(g, D.cow, { x: 960, y: GY + 4, s: .82, dir: -1, head: Math.sin(t * 1.4) * .06 }, t);
      figure(g, D.sage, { x: 270, y: GY - 74, s: 1.15, lower: 'sit', F: [92, -70], head: .06 }, t, 4);
      const dr = ss(seg(u, .35, 1.0)), h = figure(g, D.boy, { x: 590, y: GY - 80, s: 1.28, lower: 'sit', mode: u > .9 ? 'closed' : 'open', head: -dr * .26, F: [lerp(110, 98, dr), lerp(-96, -196, dr)], B: [lerp(96, 90, dr), lerp(-80, -186, dr)], hold: cupIn(-dr * .5, 1) }, t, 1);
      milkCup(h.F, 1.28, 1, 1);
      // home: he tugs at his mother
      const tug = Math.sin(t * 8) * 8; figure(g, D.mother, { x: 2340, y: stand(1.72), s: 1.72, dir: -1, lower: 'skirt', mode: 'sad', head: .3, lean: .05, F: [92, -10 + tug * .5], B: [60, 20] }, t, 2);
      const b = figure(g, D.boy, { x: 1960 + eo(seg(u, 2.2, 2.9)) * 60, y: stand(1.12), s: 1.12, mode: Math.sin(t * 2.2) > -.2 ? 'sad' : 'closed', head: -.24 + sob(t), lean: .1, F: [116 + tug, -150 + tug], B: [112, -96 - tug], walk: u < 2.9 ? u * 14 : null, trem: 2 }, t, 1); tears(b.head, 1.12, t);
      return { I: .74, x: lerp(560, 2150, pan), y: 760, milk: 1.5 };
  } },
  { a: K.poor, b: K.grind, fn(t) { const u = t - K.poor; setCam([key(u, [0, 700], [2.4, 540]), key(u, [0, 1180], [2.4, 1000]), key(u, [0, 1.7], [2.4, 1.02])]);
      // the empty house: a post, a torn roof edge, upturned pots
      g.save(); g.fillStyle = '#6b3a1c'; g.fillRect(70, 260, 34, 1150); g.fillRect(976, 260, 34, 1150); g.restore();
      for (let k = 0; k < 9; k++) { if (k === 3 || k === 6) continue; put(A.cloud, 60 + k * 120, 270, .5, { rot: .1 * (k % 3 - 1) }); }
      ground(); put(A.pot, 720, GY - 128, .95, { sy: -1 }); put(A.pot, 860, GY + 2, 1.0, { rot: 1.5 }); put(A.pot, 610, GY - 112, .8, { sy: -1 }); put(A.cup, 740, GY - 160, 1.1, { rot: PI });
      figure(g, D.mother, { x: 330, y: GY - 98, s: 1.42, lower: 'sit', mode: 'sad', head: .26, F: [70, -30], B: [80, -10] }, t, 2);
      return { I: .42, x: 330, y: 700, milk: 1, gut: 1 };
  } },
  { a: K.grind, b: K.refuse, fn(t) { const u = t - K.grind; // grind, pour, hand over
      const give = ss(seg(u, 2.55, 3.1)); setCam([key(u, [0, 440], [1.3, 460], [2.3, 540], [3.4, 540]), key(u, [0, 1110], [1.3, 1140], [2.4, 1020], [3.4, 1000]), key(u, [0, 1.5], [1.3, 1.62], [2.4, 1.16], [3.4, 1.16])]);
      ground(); const a = u * 7.5, gx = 462, gr = 1 - ss(seg(u, 1.25, 1.5));
      put(A.quernB, gx, GY + 2, 1.15); put(A.quernT, gx + Math.cos(a) * 3 * gr, GY - 48, 1.1);
      const hx = gx + Math.cos(a) * 46 * gr, pour = ss(seg(u, 1.35, 1.6)) * (1 - ss(seg(u, 2.35, 2.55)));
      g.save(); ink(g, 13, q => { q.moveTo(gx + Math.cos(a) * 46, GY - 92); q.lineTo(gx + Math.cos(a) * 46, GY - 214); }, DYE.ink); ink(g, 8, q => { q.moveTo(gx + Math.cos(a) * 46, GY - 92); q.lineTo(gx + Math.cos(a) * 46, GY - 214); }, DYE.brown); g.restore();
      for (let k = 0; k < 9; k++) { const v = (u * 1.6 + k * .37) % 1; if (gr > .2) { g.fillStyle = '#c79a5a'; g.strokeStyle = DYE.ink; g.lineWidth = 1.4; g.beginPath(); g.ellipse(gx + (k % 2 ? 1 : -1) * (128 + v * 26), GY - 60 + v * v * 56, 6, 3.6, k, 0, TAU); g.fill(); g.stroke(); } }
      const s = 1.55, mx = 240, my = GY - 106, loc = (x, y) => [(x - mx) / s, (y - my) / s];
      const grindH = loc(gx + Math.cos(a) * 46 * gr - 22, GY - 168), pourH = [118, -178], giveH = [150, -90], Fh = u < 1.45 ? grindH : keyV(u, [1.45, grindH], [1.7, pourH], [2.3, pourH], [2.6, [96, -60]]);
      const Bh = keyV(u, [1.2, [70, -40]], [1.6, [122, -52]], [2.5, [122, -52]], [3.05, giveH]);
      const h = figure(g, D.mother, { x: mx, y: my, s, lower: 'sit', mode: 'sad', head: key(u, [0, .26], [2.4, .2], [3, .04]), lean: .06 + Math.sin(a) * .03 * gr, F: Fh, B: Bh, fist: u < 1.5, hold: u > 1.5 && u < 2.55 ? q => { q.save(); q.translate(6, -6); q.rotate(.4 + pour * 1.1); q.scale(.5, .5); q.translate(0, 70); drawPiece(q, A.pot); q.restore(); } : null, holdB: u > 1.4 ? cupIn(0, u > 1.7 ? 0 : undefined) : null }, t, 2);
      if (pour > .5) { g.save(); g.globalAlpha = .9; ink(g, 7, q => { q.moveTo(h.F[0] + 66, h.F[1] - 6); q.quadraticCurveTo(h.B[0] + 26, h.F[1] + 40, h.B[0] + 2, h.B[1] - 40); }, '#7a94a0'); g.restore(); }
      if (u > 2.1) figure(g, D.boy, { x: lerp(1180, 880, eo(seg(u, 2.1, 2.7))), y: stand(1.18), s: 1.18, dir: -1, mode: 'open', head: .05, F: [lerp(60, 110, give), lerp(-60, -96, give)], B: [lerp(60, 104, give), -80], walk: u < 2.7 ? u * 13 : null }, t, 1);
      return { I: .56, x: 420, y: 760, milk: 1 };
  } },
  { a: K.refuse, b: K.tears, fn(t) { const u = t - K.refuse, no = ss(seg(u, .35, .8)); setCam([540, key(u, [0, 860], [2.3, 850]), key(u, [0, 1.0], [2.3, 1.1])]); ground(GY + 210);
      const shake = Math.sin(u * 11) * .13 * no * (1 - ss(seg(u, 1.4, 1.9)));
      const h = figure(g, D.boy, { x: 420, y: 1300, s: 2.55, mode: u < .5 ? 'open' : 'sad', head: key(u, [0, .2], [.5, .1], [.9, -.1]) + shake, lean: key(u, [0, .08], [.8, -.05]), F: keyV(u, [0, [96, -150]], [.4, [96, -146]], [.9, [146, -112]]), B: keyV(u, [0, [104, -120]], [.9, [70, -40]]), hold: cupIn(key(u, [.4, 0], [1, .35]), 0) }, t, 1);
      if (u > 1.1) tears(h.head, 2.55, t);
      return { I: .58, x: 480, y: 640, milk: 1.4 };
  } },
  { a: K.tears, b: K.vow, fn(t) { const u = t - K.tears, up = eio(seg(u, 1.75, 2.9)); setCam([540, lerp(1060, 800, up), key(u, [0, 1.0], [1.7, 1.1], [3, .98])]); 
      // above: a crescent and a trident of light
      if (up > 0) { const a = up; glow(560, 430, 470, .6 * a); put(A.linga, 560, 640, 1.35, { a, dark: a > .9 }); }
      ground(GY + 210);
      const h = figure(g, D.mother, { x: 400, y: 1470, s: 2.05, lower: 'sit', mode: u < 1.75 ? 'closed' : 'sad', head: key(u, [0, .26], [1.6, .24], [2.4, -.3]), lean: key(u, [0, .06], [2.4, -.06]), F: keyV(u, [0, [84, -178]], [1.5, [84, -160]], [2.5, [112, -236]]), B: keyV(u, [0, [70, -30]], [2.5, [104, -190]]) }, t, 2);
      if (u < 2.2) { const v = clamp(u / 1.6); drop(h.head[0] + 78, h.head[1] + 44 + v * v * 190, 11, 1); }
      figure(g, D.boy, { x: 830, y: 1368, s: 1.18, dir: -1, mode: 'open', head: key(u, [0, -.1], [2.5, -.34]), F: [92, -60], B: [80, -30] }, t, 1);
      return { I: lerp(.42, .6, up), x: 540, y: lerp(900, 300, up), milk: 1.5 };
  } },
  { a: K.vow, b: K.road, fn(t) { const u = t - K.vow, z = lerp(1.3, 2.5, eo(seg(u, .12, .34))); setCam([lerp(520, 580, seg(u, .12, .34)), lerp(820, 720, seg(u, .12, .34)), z + u * .08]); ground(GY + 200);
      figure(g, D.boy, { x: 460, y: 1210, s: 2.3, mode: 'angry', head: -.05, fist: 1, F: [80, -120], B: [70, -90], fistB: 1, trem: .6 }, t, 1);
      return { I: u < .12 ? .35 : .95 - u * .15, x: 600, y: 640, milk: 1 };
  } },
  { a: K.road, b: K.linga, fn(t) { const u = t - K.road, d = u * 620; setCam([540, 960, 1.02]);
      put(A.sun, 800, 420, 1.3, { rot: t * .3 }); put(A.mFar, -260 - d * .12, 1390, 1.2); put(A.mNear, -320 - d * .38, 1390, 1.15); ground(GY, -d);
      put(A.cloud, 300 - d * .2, 330, 1.1, { mul: 1 }); figure(g, D.boy, { x: lerp(300, 620, seg(u, 0, 1.2)), y: 1192 - Math.abs(Math.sin(u * 13)) * 22, s: 1.5, mode: 'angry', lean: .16, head: -.12, walk: u * 13, F: [70 + Math.sin(u * 13) * 60, -40], B: [30 - Math.sin(u * 13) * 60, -40], fist: 1, fistB: 1 }, t, 1);
      return { I: .8, x: 760, y: 520, milk: 1 };
  } },
  { a: K.linga, b: K.indra, fn(t) { const u = t - K.linga, tap = seg(u, 1.65, 2.05); // clay, then the long tapas
      setCam([540, key(u, [0, 1090], [1.6, 1060], [2.4, 930], [5.2, 960]), key(u, [0, 1.5], [1.6, 1.42], [2.4, 1.0], [5.2, 1.1])]);
      const ngt = tap > 0 ? ss(seg(Math.sin((u - 1.8) * TAU / 1.7 - .6), -.25, .25)) : 0;    // day and night wheel over him
      if (ngt > 0) put(A.sky, -200, -260, 1.36, { a: ngt });
      put(A.mFar, -300, 1390, 1.3); put(A.mNear, -100, 1396, 1.05);
      if (tap > 0) { const w = (u - 1.8) * TAU / 1.7; for (const [p, ph, s] of [[A.sun, 0, 1.05], [A.moon, PI, 1.1]]) { const an = w + ph - PI * .75, x = 540 + Math.cos(an) * 470, y = 900 + Math.sin(an) * 640; if (y < 960) { put(p, x, y, s, { rot: p === A.sun ? t * .4 : 0 }); if (p === A.moon) glow(x - 20, y, 210, .5); } } }
      ground();
      const lx = 790, gw = ss(seg(u, .35, 1.45)); if (gw < 1) put(A.lump, lx, GY + 4, 1.05, { sy: 1 - gw * .9 }); if (gw > .02) put(A.clay, lx, GY + 4, 1.12, { dark: 1, sy: gw * (1 + Math.sin(u * 16) * .02 * (gw < 1 ? 1 : 0)) });
      if (tap > 0) glow(lx, GY - 230, 330, .28 + .1 * Math.sin(t * 3));
      const pat = Math.sin(u * 14) * 18 * (1 - tap); figure(g, D.boy, { x: 370, y: GY - 88, s: 1.42, lower: 'sit', mode: tap > .5 ? 'closed' : 'open', head: key(u, [0, .16], [1.6, .12], [2.2, .02]), lean: key(u, [0, .16], [1.6, .12], [2.2, 0]), F: tap > 0 ? keyV(u, [1.6, [130, -100]], [2.2, [54, -84]]) : [132 + pat * .3, -70 - gw * 60 + pat], B: tap > 0 ? keyV(u, [1.6, [140, -80]], [2.2, [62, -88]]) : [150, -60 - gw * 70 - pat], trem: tap > .5 ? .3 : 1.4 }, t, 1);
      if (u > 1.7) syll(330, 560, 760, 0, .92, seg(u, 1.65, 2.9));
      return { I: lerp(.8, lerp(.85, .42, ngt), tap), x: 560, y: 640, milk: 1.5 };
  } },
  { a: K.indra, b: K.offer, fn(t) { const u = t - K.indra, w = Math.min(u, 2.5) * 3.6, x = key(u, [0, 1560], [2.5, 760], [3.5, 740]); setCam([key(u, [0, 700], [2.6, 560], [3.4, 560]), key(u, [0, 1010], [2.6, 940]), key(u, [0, 1.3], [2.6, 1.0], [3.4, 1.03]), key(u, [0, -1.6], [2, 0])]);
      put(A.mFar, -420, GY, 1.25, { a: .8 }); put(A.cloud, 860 - u * 16, 300, 1.2, { mul: 1 }); put(A.cloud, 180 + u * 14, 430, .9, { mul: 1 }); ground();
      put(A.clay, 320, GY + 4, .72); figure(g, D.boy, { x: 140, y: GY - 56, s: .92, lower: 'sit', mode: u < 2 ? 'closed' : 'open', head: u < 2 ? 0 : -.25, F: [54, -84], B: [62, -88], trem: .4 }, t, 1);
      const bob = Math.abs(Math.sin(w)) * 8; figure(g, D.indra, { x: x + 30, y: GY - 508 - bob, s: 1.28, dir: -1, lower: 'sit', F: [84, -66], B: [96, -40], head: .08 }, t, 3);
      drawElephant(g, D.elephant, { x, y: GY + 6, s: 1.12, dir: -1, walk: w }, t);
      return { I: .86, x: 700, y: 560, milk: 1 };
  } },
  { a: K.offer, b: K.anger, fn(t) { const u = t - K.offer, o = ss(seg(u, 1.2, 1.8)); setCam([540, key(u, [0, 760], [3, 800]), key(u, [0, 1.16], [3, 1.06])]);
      put(A.mFar, -420, GY + 60, 1.25, { a: .8 }); ground(GY + 60);
      figure(g, D.indra, { x: 850, y: 850, s: 1.75, dir: -1, lower: 'sit', head: .14 + Math.sin(t * 3) * .03, lean: .06, F: keyV(u, [0, [96, -120]], [.9, [104, -190]], [1.3, [98, -90]], [1.9, [146, -78]]), B: [70, -20], hold: o > .05 ? q => { q.save(); q.translate(6, -8); q.scale(o * .72, o * .72); q.rotate(0); drawPiece(q, A.jewel); q.restore(); } : null }, t, 3);
      drawElephant(g, D.elephant, { x: 850, y: 1560, s: 1.5, dir: -1, head: 0 }, t);
      figure(g, D.boy, { x: 215, y: GY + 60 - 207 * 1.2, s: 1.2, mode: u < 1.6 ? 'open' : 'sad', head: -.32, F: [54, -84], B: [62, -88] }, t, 1);
      return { I: .86, x: 640, y: 560, milk: 1 };
  } },
  { a: K.anger, b: 41.35, fn(t) { const u = t - K.anger, c = eo(seg(u, .15, .4)); setCam([lerp(480, 575, c) + Math.sin(u * 47) * 5 * (1 - seg(u, .3, .9)), lerp(860, 735, c), lerp(1.1, 2.0, c) + u * .05]); ground(GY + 200);
      figure(g, D.boy, { x: 450, y: 1230, s: 2.3, mode: u < .15 ? 'open' : 'angry', head: key(u, [0, -.2], [.35, .06]), lean: .06, F: [84, -130], B: [90, -90], fist: 1, fistB: 1, trem: 2.4 }, t, 1);
      return { I: lerp(.6, .92, c), x: 600, y: 700, milk: 1, red: c };
  } },
  { a: 41.35, b: 45.9, fn(t) { // the ash: whispered over, thrown, and stopped in the air by Nandi
      const u = t - 41.35, th = seg(u, 1.45, 1.68), fl = seg(u, 1.62, 3.12), hit = 44.75 - 41.35, nd = seg(u, 2.45, 3.3), tt = Math.min(t, 41.35 + hit + .12);
      const ax = lerp(560, 1392, eo(fl)), ay = lerp(830, 925, fl) - Math.sin(fl * PI) * 130; const fol = ss(seg(u, 1.6, 2.5));
      setCam([lerp(470, 1400, fol), key(u, [0, 900], [1.4, 880], [2.6, 860], [4.5, 880]), key(u, [0, 1.35], [1.4, 1.5], [2.0, 1.1], [3.3, .92], [3.5, .97], [4.5, .98]) + (u > hit ? Math.exp(-(u - hit) * 9) * Math.sin(u * 60) * .02 : 0)]);
      put(A.mFar, -420, GY, 1.25, { a: .8 }); put(A.mFar, 1454, GY, 1.25, { a: .8 }); ground(GY);
      const rec = ss(seg(u, 2.4, 3.2)) * 60; figure(g, D.indra, { x: 1815 + rec, y: 800, s: 1.42, dir: -1, lower: 'sit', head: -.2, lean: -.12, F: [96, -210], B: [70, -170], bF: 1 }, tt, 3); drawElephant(g, D.elephant, { x: 1835 + rec, y: GY + 6, s: 1.25, dir: -1, head: -.12 }, tt);
      const wind = ss(seg(u, .95, 1.4)); figure(g, D.boy, { x: 330, y: 1075, s: 1.57, mode: u < 1.1 ? 'closed' : 'angry', head: key(u, [0, .16], [1, .16], [1.4, -.12], [1.7, .14]), lean: key(u, [0, .06], [1.4, -.2], [1.7, .26]), stance: .24, F: keyV(u, [0, [92, -150]], [.95, [92, -156]], [1.42, [-70, -190]], [1.6, [60, -250]], [1.75, [144, -140]]), bF: 1, B: keyV(u, [0, [88, -136]], [1, [90, -130]], [1.4, [110, -140]], [1.8, [30, -20]]), hold: u < 1.6 ? q => { q.save(); q.translate(4, -12); q.scale(.17, .15); drawPiece(q, A.ash); q.restore(); } : null, trem: 1.4 }, t, 1);
      if (u < 1.2) { const q = seg(u, .1, 1); glow(530, 850, 180, .5 * q); }
      if (nd > 0) { const e = eo(nd); press(seg(nd, 0, .7), () => drawBull(g, D.bull, { x: 1000, y: lerp(960, 1270, e), s: 1.16, dir: 1, rot: lerp(-.45, -.2, e), legs: [.35, .55, -.9, -.6], head: key(u, [2.6, .3], [3.3, -.1]) }, tt), 1050, 900); }
      if (fl > 0) { const c = u < hit ? 1 : 1 - .3 * eo(seg(u, hit, hit + .2)); put(A.ash, ax + (nd > .5 ? 0 : 0), ay + lerp(0, 0, nd), lerp(.35, .8, eo(fl)) * c, { rot: fl * 5 + Math.sin(tt * 40) * .02 }); for (let k = 0; k < 9; k++) { const z = fl - .05 - k * .035; if (z > 0 && fl < 1) { g.fillStyle = '#a8977c'; g.beginPath(); g.arc(lerp(560, 1392, eo(z)), 830 - Math.sin(z * PI) * 130 + (hash(k) - .5) * 70, 9 - k * .7, 0, TAU); g.fill(); } } }
      return { I: u > hit && u < hit + .1 ? 1.5 : .82, x: lerp(500, 1300, fol), y: 620, milk: 1.3 };
  } },
  { a: 45.9, b: K.shiva, fn(t) { // locked: Indra is lifted off the cloth and there is nothing behind him
      const u = t - 45.9, off = seg(u, 1.0, 2.6), e = ei(off) * .4 + off * .6; setCam([540, 900, 1]); ground();
      figure(g, D.boy, { x: 200, y: stand(1), s: 1, mode: u > 1.2 ? 'open' : 'angry', head: key(u, [.9, 0], [1.8, -.34]), F: keyV(u, [0, [90, -90]], [1.6, [60, -60]]), B: [50, -20] }, t, 1);
      if (off < 1) { g.save(); g.globalAlpha = 1 - ss(off); if (off > 0) g.filter = `blur(${e * 46}px)`; const k = 1 + e * .9; g.translate(720, 700); g.scale(k, k); g.translate(-720, -700 - e * 120);
        figure(g, D.indra, { x: 740, y: GY - 508, s: 1.26, dir: -1, lower: 'sit', head: .02, F: [80, -80], B: [60, -40], trem: 1.5 }, t, 3); drawElephant(g, D.elephant, { x: 720, y: GY + 6, s: 1.1, dir: -1 }, t); g.restore(); }
      return { I: key(u, [0, .82], [.9, .8], [2.4, .16], [3.7, .1]), x: 640, y: 640, milk: 1, gut: off > 0 ? 2.5 : 0 };
  } },
  { a: K.shiva, b: K.ocean, fn(t) { const u = t - K.shiva; setCam([540, key(u, [0, 1300], [.25, 1290], [1.7, 720], [2.8, 760]), key(u, [0, 1.55], [.3, 1.5], [1.7, 1.16], [2.8, 1.06])]);
      ground(GY + 130); const fl = eo(seg(u, 0, .7));
      glow(540, 760, 700, .3 * fl); drawShivaFront(g, D.front, { x: 540, y: GY + 20, s: 1.22, raise: ss(seg(u, 1.0, 1.9)), halo: .6 + .42 * back(seg(u, .1, 1.1), 1.2) }, t);
      return { I: key(u, [0, .1], [.12, 1.35], [.8, .84], [2.8, .8]), x: 540, y: 560, milk: 1.1 };
  } },
  { a: K.ocean, b: K.kiss, fn(t) { const u = t - K.ocean, r = k => eo(seg(u, .05 + k * .33, 1.5 + k * .33)); // the signature: oceans of light
      setCam([540, key(u, [0, 1180], [1.2, 1120], [3.2, 900]), key(u, [0, 1.75], [1.2, 1.5], [3.0, 1.0], [3.6, 1.0])]);
      ground(1452); drawShivaFront(g, D.front, { x: 540, y: 990, s: .9, raise: 1 }, t);
      for (let k = 0; k < 3; k++) sea(lerp(1750, 1010 + k * 120, r(k)), k, t * (34 + k * 16) * (k % 2 ? -1 : 1), 1.3, .72 + k * .1);
      const by = lerp(0, -1, ss(seg(u, .4, 1.4))); figure(g, D.boy, { x: 520, y: 1246 + Math.sin(t * 2) * 5, s: .98, mode: 'open', head: -.34, lean: -.06, F: keyV(u, [0, [60, -40]], [1.3, [92, -236]]), B: keyV(u, [0, [70, -40]], [1.3, [-20, -250]]), bB: -1 }, t, 1);
      for (let k = 3; k < 6; k++) sea(lerp(2000, 1392 + (k - 3) * 120, r(k * .7)), k, t * (34 + k * 12) * (k % 2 ? -1 : 1), 1.3, 1);
      for (let k = 0; k < 14; k++) { const v = (t * .55 + hash(k)) % 1; if (u > 1) drop(80 + hash(k + 9) * 920, 1330 - Math.sin(v * PI) * (120 + hash(k + 3) * 260), 7 + hash(k) * 6, .8); }
      return { I: .72, x: 540, y: 500, milk: lerp(1, 1.5, ss(seg(u, 0, 2))) };
  } },
  { a: K.kiss, b: K.mother, fn(t) { const u = t - K.kiss, k = ss(seg(u, .5, 1.5)), em = ss(seg(u, 1.7, 2.6)); setCam([540, key(u, [0, 850], [4, 880]), key(u, [0, 1.0], [1.6, 1.16], [4, 1.24])]);
      for (let q = 0; q < 3; q++) sea(930 + q * 130, q, t * (22 + q * 10) * (q % 2 ? -1 : 1), 1, .5); ground(GY + 120);
      const b = figure(g, D.boy, { x: lerp(320, 412, k), y: GY + 120 - 207 * .98, s: .98, mode: k > .8 ? 'closed' : 'open', head: lerp(-.22, .02, k), lean: em * .1, F: keyV(u, [0, [60, -70]], [1.4, [50, -80]], [2.6, [140, -70]]), B: keyV(u, [0, [70, -60]], [2.6, [136, -30]]), trem: .6 }, t, 1);
      figure(g, D.shiva, { x: 812, y: 1375, s: 2.3, dir: -1, lower: 'sit', mode: k > .7 ? 'closed' : 'open', lean: lerp(.03, .27, k), head: lerp(0, .22, k), F: keyV(u, [0, [90, -60]], [1.5, [140, -70]], [2.6, [150, -40]]), B: keyV(u, [0, [70, -20]], [1.5, [120, -30]], [2.6, [146, -8]]), trem: .5 }, t, 6);
      glow(480, 820, 520, .35 * k); return { I: .8, x: 560, y: 640, milk: 1.3 };
  } },
  { a: K.mother, b: K.end, fn(t) { const u = t - K.mother, gv = ss(seg(u, .1, .8)); setCam([540, 930, key(u, [0, 1.06], [2.3, 1.18])]);
      put(A.hut, 900, GY + 4, 1.15); put(A.tree, 90, GY + 4, .9); ground();
      const h = figure(g, D.boy, { x: 330, y: stand(1.16), s: 1.16, mode: 'open', head: -.24, F: [lerp(90, 128, gv), lerp(-90, -176, gv)], B: [lerp(80, 118, gv), lerp(-70, -150, gv)], hold: cupIn(0, 1) }, t, 1);
      figure(g, D.mother, { x: 770, y: stand(1.72), s: 1.72, dir: -1, lower: 'skirt', mode: u > 1.3 ? 'closed' : 'open', head: key(u, [0, .2], [1, .26]), F: keyV(u, [0, [60, -40]], [.9, [138, -56]]), B: keyV(u, [0, [50, 0]], [1, [122, -40]]) }, t, 2);
      milkCup(h.F, 1.16, 1, 1); glow(h.F[0], h.F[1], 420, .35); return { I: .74, x: 540, y: 700, milk: 1.6 };
  } },
  { a: K.end, b: DUR + 1, fn(t) { const u = t - K.end; setCam([540, 940, key(u, [0, 1.08], [5.3, 1])]);
      for (let q = 0; q < 2; q++) sea(1150 + q * 130, q, t * (20 + q * 10) * (q % 2 ? -1 : 1), 1, .75); ground();
      glow(540, 1050, 520, .4 + .08 * Math.sin(t * 2.4)); put(A.linga, 540, GY + 4, 1.45, { dark: 1 });
      figure(g, D.boy, { x: 190, y: GY - 74, s: 1.12, lower: 'sit', mode: 'closed', head: .06, F: [58, -100], B: [64, -104], trem: .4 }, t, 1);
      drawBull(g, D.bull, { x: 930, y: GY + 4, s: .8, dir: -1, head: .05 }, t);
      press(seg(u, 0, .45), () => { for (const x of [240, 840]) { g.save(); g.globalAlpha = .4; ink(g, 5, q => { q.moveTo(x, 640); q.lineTo(x + (x - 540) * .3, -200); }, '#4a3018'); g.restore(); } put(A.om, 540, 520 + Math.sin(t * 1.6) * 3, .95, { rot: Math.sin(t * 1.1) * .008 }); }, 540, 520);
      return { I: key(u, [0, .78], [3.6, .74], [5.0, .36], [5.35, .2]), x: 540, y: 620, milk: key(u, [0, 1.4], [4, 1.4], [5.3, .7]) };
  } },
  ];
  const HARD = new Set([K.vow, 41.35, 45.9, K.shiva, K.kiss]);    // these cuts play without the lamp dip
  // subtitle placard
  const subs = t => { const l = LINES.find(l => t >= l.a && t < l.b); if (!l) return null; const rows = l.text.split('\n'), size = 58, lh = 80; f.font = `700 ${size}px TeSerif`; const w = Math.max(...rows.map(r => f.measureText(r).width)) + 92, h = rows.length * lh + 40; return { l, rows, size, lh, w: Math.min(w, 1030), h, x: 540 - Math.min(w, 1030) / 2, y: 1590 - h / 2 }; };
  function drawSubs(t) { f.clearRect(0, 0, W, H); const s = subs(t); if (!s) return; const a = clamp((t - s.l.a) / .16) * clamp((s.l.b - t) / .1), dy = (1 - eo((t - s.l.a) / .22)) * 18; f.save(); f.globalAlpha = a; f.translate(0, dy); const rr = (x, y, w, h, r) => { f.beginPath(); f.roundRect(x, y, w, h, r); };
    f.shadowColor = 'rgba(0,0,0,.5)'; f.shadowBlur = 20; f.fillStyle = 'rgba(30,13,8,.95)'; rr(s.x, s.y, s.w, s.h, 12); f.fill(); f.shadowColor = 'transparent'; f.strokeStyle = 'rgba(206,158,72,.9)'; f.lineWidth = 2; rr(s.x + 8, s.y + 8, s.w - 16, s.h - 16, 7); f.stroke();
    f.font = `700 ${s.size}px TeSerif`; f.textAlign = 'center'; f.textBaseline = 'alphabetic'; f.fillStyle = '#fbeccb'; s.rows.forEach((r, i) => f.fillText(r, 540, s.y + 20 + s.lh * (i + .68))); f.restore(); }
  function render(tt) {
    t = tt; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
    const s = scenes.find(s => t >= s.a && t < s.b) || scenes[scenes.length - 1], L = s.fn(t);
    let dip = 1; if (s.a > 0 && !HARD.has(s.a)) dip *= lerp(.12, 1, clamp((t - s.a) / .16)); if (!HARD.has(s.b) && s.b < DUR) dip *= lerp(.12, 1, clamp((s.b - t) / .1));
    if (s.b > DUR) dip *= clamp((DUR - t) / .35 + .12);
    const flick = 1 + (vnoise(t * 7) - .5) * .09 * (1 + (L.gut || 0) * 1.6) + Math.sin(t * 144) * .008, I = L.I * dip * flick;
    drawSubs(t);
    gl.render(T, F, { cam: [540 , 960, 1], rect: [-9e4, -9e4, 9e4, 9e4], lamps: [[540 + (L.x - cam[0]) * cam[2] * .6, 960 + (L.y - cam[1]) * cam[2] * .6, I, .3]], sigB: 780, sigC: 210, amb: .2, expo: 1.75, time: t, lcol: L.red ? [1, lerp(.72, .55, L.red), lerp(.44, .3, L.red)] : [1, .72, .44], milk: L.milk * dip, bloom: .42, vign: .5, sat: 1.1 }, M);
  }
  window.DUR = DUR; window.render = render;
  window.TEXTS = t => { const s = subs(t), o = []; if (s) o.push({ id: 'sub', text: s.l.text.replace('\n', ' '), x0: s.x, y0: s.y, x1: s.x + s.w, y1: s.y + s.h, pass: true }); return o; };
  // sound cues, read by mix.py
  const EV = [], ev = (t, type, v = 1, pan = 0) => EV.push({ t, type, v, pan });
  ev(.42, 'cup'); ev(.62, 'cup', .5); ev(.8, 'cup', .3); ev(.05, 'lamp'); [K.name, K.end].forEach(x => ev(x + .3, 'press')); ev(K.ashram + .1, 'moo', .5, .4); ev(K.ashram + 1.1, 'sip'); ev(K.ashram + 2.05, 'whip');
  for (let k = 0; k < 6; k++) ev(K.ashram + 2.2 + k * .22, 'step', .4); for (const [a, v] of [[.1, .8], [.5, .5]]) ev(K.poor + a, 'pot', v);
  ev(K.grind, 'grind', 1); ev(K.grind + 1.5, 'pour'); ev(K.grind + 2.9, 'cup', .5); ev(K.refuse + .7, 'cloth'); ev(K.tears + 1.6, 'tear'); ev(K.vow + .12, 'hit', 1.2);
  for (let k = 0; k < 5; k++) ev(K.road + .1 + k * .242, 'step', .9); for (let k = 0; k < 6; k++) ev(K.linga + .1 + k * .224, 'clay', .8); for (let k = 0; k < 5; k++) ev(K.linga + 1.78 + k * .25, 'press', .45); ev(K.linga + 1.7, 'bell', .8); ev(K.linga + 3.4, 'bell', .6);
  for (let k = 0; k < 4; k++) ev(K.indra + .2 + k * .87 * .75, 'stomp', 1, .3); ev(K.indra + .5, 'trumpet', .8, .3); ev(K.offer + 1.6, 'jewel'); ev(K.anger + .17, 'hit', 1.1);
  ev(41.7, 'whisper'); ev(42.95, 'throw'); ev(44.0, 'leap'); ev(44.75, 'catch', 1.4); ev(46.95, 'lift'); ev(K.shiva + .06, 'gong', 1.4); ev(K.shiva + .35, 'conch'); ev(K.ocean, 'surf'); ev(K.kiss, 'seabed'); ev(K.kiss + 1.5, 'bell', .5); ev(K.mother + .85, 'cup', .4); ev(K.end + .1, 'bell', 1); ev(K.end + 2.0, 'gong', .5);
  window.EV = EV; render(0); window.READY = true;
}
