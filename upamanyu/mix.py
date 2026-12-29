"""Score, foley and mix. Drums, bells, conch, drone and foley are synthesized here; flute, gong and cymbals are CC0 samples (VSCO 2 CE)."""
import os, sys, json, numpy as np, soundfile as sf, soxr
LIB = os.environ['LIB']; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, LIB); os.chdir(LIB)
from core.audio import sampler as S
from core.audio.sfx import SR, add, limit, compress, noise, bp, lp, hp, t_, env_exp, clack, whoosh, thump, step, norm
E = json.load(open(HERE + '/events.json')); DUR = E['dur']; N = int(DUR * SR) + SR
new = lambda: np.zeros((N, 2)); mus, fol, amb = new(), new(), new(); rng = np.random.default_rng(4)
def ramp(x, a=.01, r=.05): x = np.array(x, float); n, k = int(a * SR), int(r * SR); x[:n] *= np.linspace(0, 1, n); x[-k:] *= np.linspace(1, 0, k); return x
# --- drums: a two-headed barrel drum. Low head glides down, high head rings on near-harmonic modes
def dha(v=1., f=62): t = t_(.9); ph = 2 * np.pi * np.cumsum(f * (1 + .55 * np.exp(-t / .035))) / SR; return v * (np.sin(ph) * np.exp(-t / .24) + .35 * np.sin(2 * ph) * np.exp(-t / .12) + .14 * lp(noise(.9), 900) * np.exp(-t / .012))
def tin(v=1., f=294): t = t_(.5); return v * .5 * (sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / d) for k, a, d in ((1, .5, .16), (2.01, .9, .12), (3.02, .5, .08), (4.05, .25, .05))) + .5 * hp(noise(.5), 2200) * np.exp(-t / .006))
def ta(v=1.): t = t_(.12); return v * .5 * bp(noise(.12), 900, 3600) * np.exp(-t / .014) * 2
def bell(v=1., f=880): t = t_(3.6); return v * .3 * sum(a * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / d) for k, a, d in ((.5, .5, 1.6), (1, 1, 1.3), (1.19, .5, .9), (1.51, .35, .7), (2.0, .6, .6), (2.74, .35, .35), (3.76, .2, .2)))
def conch(d, f=233, v=1.): t = t_(d); p = f * (1 - .07 * np.exp(-t / .16)) * (1 + .004 * np.sin(2 * np.pi * 4.6 * t) * np.clip(t - .6, 0, 1)); ph = 2 * np.pi * np.cumsum(p) / SR; x = sum(np.sin(k * ph) * a for k, a in ((1, 1), (2, .55), (3, .42), (4, .2), (5, .12), (6, .06))) + .05 * bp(noise(d), 400, 2500); return v * .3 * ramp(x * np.clip(.55 + t, 0, 1), .12, .45)
def string(f, d, v=1.):   # drone string with a buzzing bridge
    t = t_(d); return v * sum(np.sin(2 * np.pi * f * k * t + k * k) * (1 / k ** .7) * np.exp(-t / (2.4 / (1 + .06 * k))) * (.55 + .45 * np.cos(2 * np.pi * (.35 + .05 * k) * t + k)) for k in range(1, 16)) * .09
def drone(a, b, g):
    t = a; k = 0; seq = (147.0, 196.0, 196.0, 98.0)
    while t < b: x = string(seq[k % 4], min(4., b + .9 - t)); add(mus, ramp(x, .004, .3), t, g, (-.35, .1, .3, -.05)[k % 4]); t += .62; k += 1
def flute(notes, g=.5, pan=.15):   # (t, midi, dur, vel); a small slide into each note
    for t, m, d, v in notes: x = S.note('flute', m, d, vel=v, attack=.05, release=.25); add(mus, x, t, g, pan)
def roll(a, b, f, v0, v1, r0, r1):
    t = a
    while t < b: u = (t - a) / (b - a); add(mus, f(v0 + (v1 - v0) * u), t, 1, rng.uniform(-.2, .2)); t += 1 / (r0 + (r1 - r0) * u)
def beat(a, b, step_, pat, g=1.):
    t, k = a, 0
    while t < b - .02:
        c = pat[k % len(pat)]
        if c in 'DG': add(mus, dha(.9 if c == 'D' else .6), t, g, -.1)
        if c in 'DN': add(mus, tin(.6), t, g, .18)
        if c == 't': add(mus, ta(.45), t, g, .25)
        t += step_; k += 1
G = 67   # Sa = G; the scale leans on a flat 2nd for sorrow, opens to major for grace
hitT = 26.17
drone(.1, 15.6, .55); flute([(.35, G + 7, .9, .5), (1.2, G + 8, .35, .5), (1.55, G + 7, .8, .5), (2.5, G + 12, 1.9, .7), (4.95, G + 7, .4, .5), (5.35, G + 9, .4, .5), (5.75, G + 12, 1.2, .6)], .42)
add(mus, dha(.8), 2.55, 1); roll(3.3, 4.75, tin, .12, .5, 7, 14); add(mus, dha(1), 4.9, 1.1); add(mus, tin(.8), 4.9)
beat(7.4, 9.4, .25, 'D.tN.tDt', .42); flute([(7.5, G + 4, .45, .5), (7.95, G + 7, .45, .5), (8.4, G + 9, .9, .55)], .36)
flute([(9.9, G + 8, 1.2, .5), (11.1, G + 7, .5, .5), (11.6, G + 5, .5, .5), (12.1, G + 3, 1.2, .5), (13.6, G + 1, .8, .4), (14.4, G, 1.3, .4)], .36)
for t, f in ((16.1, 196), (17.6, 208), (19.3, 147), (20.7, 208), (21.7, 196)): add(mus, string(f, 3.5), t, .9, -.1)
flute([(21.9, G + 3, .7, .4), (22.6, G + 1, .9, .4), (23.7, G + 7, .6, .5), (24.3, G + 9, .5, .5), (24.8, G + 12, .75, .55)], .36); drone(23.4, 25.2, .4)
# vow -> road -> tapas
for d in (0, .012): add(mus, dha(1.2, 54), hitT + d, 1.25)
beat(26.85, 28.05, .15, 'DtNtDNtN', .75); beat(28.2, 29.7, .3, 'D.t.', .5); drone(28.3, 33.0, .6)
t, k = 29.9, 0
while t < 33.0: add(mus, dha(.5 + k * .03), t, .8); add(mus, dha(.35), t + .19, .7); t += .72 - k * .045; k += 1
flute([(30.1, G, .7, .45), (30.8, G + 1, .5, .45), (31.3, G + 4, .9, .5), (32.2, G + 5, .8, .5)], .34)
# Indra: pomp
beat(33.3, 36.4, .218, 'D.NtDtN.', .8); beat(36.7, 39.3, .29, 'D.t.G.t.', .45); drone(33.3, 39.3, .45)
for t in (33.4, 35.15): add(mus, S.hit('sus_cymbal', 0, .35, dur=1.6), t, .35, .3)
add(mus, dha(1.2, 54), 39.72, 1.2); roll(39.95, 41.3, dha, .2, .6, 5, 11); roll(41.6, 42.85, tin, .08, .55, 9, 20); beat(42.95, 44.7, .125, 'DtNtNtDN', .85)
add(mus, dha(1.4, 50), 44.75, 1.4); add(mus, tin(1.2), 44.75, 1.1)
# grace
drone(50.4, 66.4, .6); beat(52.45, 55.95, .19, 'DtN.DNtN', .7); roll(51.6, 52.4, tin, .1, .6, 10, 18)
flute([(50.9, G + 7, .8, .55), (51.6, G + 12, .9, .6), (52.5, G + 12, .5, .7), (53.0, G + 14, .4, .7), (53.4, G + 16, .9, .75), (54.3, G + 14, .4, .7), (54.7, G + 12, .4, .65), (55.1, G + 9, .8, .6)], .46)
flute([(56.3, G + 7, .9, .5), (57.2, G + 9, .5, .5), (57.7, G + 12, 1.6, .55), (60.0, G + 9, .5, .5), (60.5, G + 7, .5, .5), (61.0, G + 4, 1.0, .5), (63.6, G + 7, .6, .45), (64.2, G + 4, .6, .45), (64.8, G, 1.7, .45)], .38)
beat(62.4, 65.4, .5, 'D.t.', .4)
# --- foley from the page's events
def paper(d=.3, v=1.): return v * ramp(bp(noise(d), 500, 4200) * np.exp(-t_(d) / (d * .3)), .004, .03) * .5
gong = lambda v: S.hit('gong', None, min(1, .8 * v), dur=5)
for e in E['ev']:
    t, k, v, p = e['t'], e['type'], e['v'], e['pan']; A = lambda x, g=1., at=t: add(fol, np.asarray(x) * v, at, g, p)
    if k == 'cup': A(bell(.8, 1500)[:int(.25 * SR)] * np.linspace(1, 0, int(.25 * SR)), .5); A(clack(.8), .5)
    elif k == 'lamp': A(ramp(lp(noise(.5), 500) * np.exp(-t_(.5) / .15), .05), .5)
    elif k == 'press': A(paper(.25), .5); A(thump(.5), .4)
    elif k == 'moo': d = 1.1; tt = t_(d); ph = 2 * np.pi * np.cumsum(130 + 25 * np.sin(np.pi * tt / d)) / SR; A(ramp(bp(sum(np.sin(j * ph) / j for j in range(1, 14)), 200, 900), .15, .4), .22)
    elif k == 'sip': A(ramp(bp(noise(.35), 1500, 5000) * np.linspace(.2, 1, int(.35 * SR)), .05), .1)
    elif k in ('whip', 'throw'): A(whoosh(.4), .6 if k == 'whip' else 1.)
    elif k == 'step': A(step(.8), .45)
    elif k == 'pot': A(bell(.7, 310)[:int(.4 * SR)] * np.linspace(1, 0, int(.4 * SR)), .5)
    elif k == 'grind': d = 1.45; tt = t_(d); A(ramp(bp(noise(d), 300, 2400) * (.35 + .65 * np.abs(np.sin(tt * 3.75))) ** 2, .05, .15), .24)
    elif k == 'pour': d = 1.0; tt = t_(d); x = bp(noise(d), 700, 3200) * (.6 + .4 * np.sin(tt * 90 + 8 * np.sin(tt * 21))); A(ramp(x, .1, .25), .22)
    elif k == 'cloth': A(paper(.3), .3)
    elif k == 'tear': tt = t_(.3); A(np.sin(2 * np.pi * np.cumsum(900 + 900 * tt / .3) / SR) * np.exp(-tt / .06), .3)
    elif k == 'hit': A(clack(.6), .5)
    elif k == 'clay': A(lp(noise(.12), 700) * np.exp(-t_(.12) / .03), .9)
    elif k == 'bell': A(bell(1, 740), .5)
    elif k == 'stomp': A(thump(1., 48), .9); A(bell(.4, 1900), .12, t + .05)
    elif k == 'trumpet': d = 1.0; tt = t_(d); f = 420 + 260 * np.sin(np.pi * np.clip(tt / d * 1.2, 0, 1)) + 14 * np.sin(tt * 170); ph = 2 * np.pi * np.cumsum(f) / SR; A(ramp(np.tanh(2 * sum(np.sin(j * ph) / j for j in range(1, 8))), .08, .35), .13)
    elif k == 'jewel': [A(bell(.5, f)[:SR], .22, t + j * .07) for j, f in enumerate((1760, 2217, 2637, 3520))]
    elif k == 'whisper': d = 1.1; tt = t_(d); A(ramp(bp(noise(d), 1800, 6000) * np.abs(np.sin(tt * 13)) ** 2, .1, .2), .06)
    elif k == 'leap': A(whoosh(.7), .8); A(bell(.5, 1700), .15)
    elif k == 'catch': A(thump(1.2, 60), 1.); A(clack(.7), .8); A(paper(.2), .7)
    elif k == 'lift': A(ramp(paper(.9), .2, .3), .7)
    elif k == 'gong': A(gong(v), .95)
    elif k == 'conch': A(conch(2.4), .8)
    elif k == 'surf': d = 7.4; tt = t_(d); x = lp(noise(d), 1400) * (.45 + .55 * np.sin(np.pi * np.clip(tt / 2.2, 0, 1) * .5)) * (.75 + .25 * np.sin(tt * 1.9)); A(ramp(x, .3, 1.2), .2)
    elif k == 'seabed': pass
d = DUR; tt = t_(d); wind = bp(noise(d), 180, 900) * (.6 + .4 * np.sin(tt * .7)); room = lp(noise(d), 380)
def lane(t0, t1, f=.4): return np.clip((tt - t0) / f, 0, 1) * np.clip((t1 - tt) / f, 0, 1)
bed = room * .018 + wind * .05 * (lane(26.85, 44.75, .3)) + lp(noise(d), 1000) * .035 * lane(58, 66.8, 1.5)
for i in range(16): # birds at the ashram and home
    q = rng.uniform(7.4, 13); u = t_(.13); add(amb, np.sin(2 * np.pi * np.cumsum(3000 + rng.uniform(-400, 900) + 900 * np.sin(u * 60)) / SR) * np.hanning(len(u)), q, .022, rng.uniform(-.7, .7))
amb[:len(bed)] += np.stack([bed, np.roll(bed, 700)], 1)
fol = np.asarray(S.room(fol, size=.35, mix=.14)); mus = np.asarray(S.room(mus, size=.5, mix=.2))
# hard stops: the vow, and the empty cloth before the reveal (tails included)
T = np.arange(N) / SR
def stop(a, b): return 1 - np.clip((T - a) / .03, 0, 1) * np.clip((b - T) / .005, 0, 1)
g1 = stop(25.75, hitT) * stop(45.95, 49.62); mus *= g1[:, None]; amb *= (.12 + .88 * g1)[:, None]
# voice: the user's recording, timing untouched
v, sr = sf.read(HERE + '/audio/narration.wav'); v = soxr.resample(v, sr, SR, quality='VHQ'); v = hp(v, 75); v = v / np.sqrt(np.mean(v[np.abs(v) > .02] ** 2)) * .16; v = compress(v, thr=.2, ratio=2.6)
V = np.zeros(N); a = int(.5 * SR); V[a:a + len(v)] = v[:N - a]; Vs = np.stack([V, V], 1); Vs = .94 * Vs + .5 * (np.asarray(S.room(Vs, size=.25, mix=.12)) - Vs)
e = np.sqrt(np.maximum(lp(V ** 2, 5, 1), 0)); act = np.clip(e / .045, 0, 1); k = int(.12 * SR); act = np.maximum(act, np.roll(act, -k))
rms = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
mus *= .115 / np.sqrt(np.mean(mus[np.abs(mus).max(1) > .01] ** 2)); duck = 1 - .8 * act; m2 = mus * duck[:, None]; f2 = fol * .62 * (1 - .45 * act)[:, None]
mix = Vs + m2 + f2 + amb; mix *= np.clip((DUR - T) / .8, 0, 1)[:, None]; mix = mix[:int(DUR * SR)]
on = act[:len(mix)] > .6; print('while speaking, voice minus music %.1f dB, voice minus foley %.1f dB' % (rms(Vs[:len(mix)][on]) - rms(m2[:len(mix)][on]), rms(Vs[:len(mix)][on]) - rms(f2[:len(mix)][on])))
print('silence 46.0-46.4: %.0f dB   grace 52.5-55: %.0f dB   nan %d' % (rms(mix[int(46 * SR):int(46.4 * SR)]), rms(mix[int(52.5 * SR):int(55 * SR)]), np.isnan(mix).sum()))
mix = np.stack([limit(mix[:, c] * 1.25, .9) for c in (0, 1)], 1); sf.write(HERE + '/out/mix.wav', mix, SR, subtype='PCM_24')
