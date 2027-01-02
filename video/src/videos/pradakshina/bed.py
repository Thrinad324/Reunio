"""Tanpura, veena, bells, water and footsteps for the film, placed on the spoken cues.
Run from video/:  .venv/bin/python src/videos/pradakshina/bed.py"""
import json, subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = Path(__file__).parent
timing = json.loads((HERE / 'timing.json').read_text())
OUT = HERE.parents[2] / 'public' / 'pradakshina' / 'bed.flac'
cue, SR, D = timing['cues'], 48000, timing['duration']
N, rng = int(SR * D), np.random.default_rng(4)
dry, send = np.zeros((N, 2)), np.zeros((N, 2))
T = lambda d: np.arange(int(d * SR)) / SR
band = lambda x, a, b: sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
low = lambda x, a: sosfilt(butter(2, a, 'low', fs=SR, output='sos'), x)

def add(x, t, gain=1.0, pan=0.0, wet=.3):
    i = int(t * SR)
    if not 0 <= i < N: return
    x = x[:N - i] * gain
    s = np.stack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)], 1)
    dry[i:i + len(x)] += s; send[i:i + len(x)] += s * wet

def pluck(f, d=3.2, bright=.5, buzz=0.0):
    t, o = T(d), 0
    for k in range(1, 26):
        if f * k > 9000: break
        a = abs(np.sin(np.pi * k * .13)) / k ** (1.1 - .35 * buzz)
        o = o + a * np.sin(2 * np.pi * f * k * (1 + .00012 * k * k) * t + k) * np.exp(-t * (.7 + k * (.32 - .2 * buzz) * (1.3 - bright))) * (1 + buzz * .5 * np.sin(2 * np.pi * (.5 + k * .11) * t))
    return o * np.minimum(1, t / .004) * np.minimum(1, (d - t) / .1)

def bell(f=440, d=5):
    t = T(d)
    return sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * q) for r, a, q in [(.5, .35, .6), (1, 1, .8), (1.19, .5, 1.1), (1.56, .35, 1.5), (2, .6, 1.6), (2.66, .3, 2.4), (3.01, .25, 3), (4.1, .16, 4.5)]) * np.minimum(1, t / .002)

def step():
    t = T(.16)
    return low(rng.normal(size=len(t)), 900) * np.exp(-t * 45) + .9 * np.sin(2 * np.pi * (95 - 120 * t) * t) * np.exp(-t * 32)

SA, scale = 146.83, [1, 9/8, 5/4, 3/2, 5/3, 2, 9/4, 5/2]
for i, t in enumerate(np.arange(0, D, .82)):
    add(pluck([SA * .75, SA, SA, SA / 2][i % 4], 4.5, .6, 1), t, .055, [-.25, .1, .25, -.05][i % 4], .5)
phrases = [('hook', .1, [0, 2, 3, 4]), ('why', .2, [2, 3, 4, 5]), ('peetham', 0, [5, 4, 3, 2]), ('name', 0, [3, 4, 5, 7]), ('nocross', .2, [4, 3, 2]), ('start', 0, [0, 2, 3]),
           ('walk', .3, [2, 3, 4, 3, 2]), ('halt', .1, [3, 2, 0]), ('back', .2, [5, 4, 3, 2, 0]), ('second', .2, [3, 4, 5, 4]), ('home', .2, [2, 3, 4, 5]), ('done', .2, [4, 5]), ('moon', .5, [0, 1, 2, 3, 4, 5, 6, 7]), ('end', .3, [5, 4, 3, 2]), ('last', 1.6, [3, 2, 1, 0])]
for name, off, notes in phrases:
    for j, k in enumerate(notes): add(pluck(SA * 2 * scale[k], 2.4, .75), cue[name] + off + j * .27, .08, .15 * (-1) ** j, .6)
for name, off, g in [('hook', 0, .07), ('name', -.05, .06), ('start', .1, .07), ('done', .2, .07), ('moon', 2.3, .05)]: add(bell(392, 5), cue[name] + off, g, .2, .8)

noise = rng.normal(size=N)
bubble = band(noise, 500, 2600) * (1 + .5 * np.sin(2 * np.pi * np.cumsum(5 + 3 * low(rng.normal(size=N), 2) * 30) / SR))
grid = np.arange(N) / SR
water = np.interp(grid, [0, cue['stop'], cue['why'], cue['pour'], cue['pour'] + .4, cue['wall'], cue['drain'], cue['sacred'] + .6, cue['how'], cue['how'] + .8, cue['halt'] - .5, cue['halt'], cue['back'], cue['back'] + .8, cue['last'], cue['last'] + .6, D],
                  [.2, .8, .1, .1, .7, .9, .8, 1, .7, .15, .15, .7, .7, .1, .1, .7, .5])
for c in (0, 1): dry[:, c] += np.roll(bubble, c * 900) * water * .022
crickets = band(rng.normal(size=N), 4200, 5200) * np.clip(np.sin(2 * np.pi * 17 * grid), 0, 1) * np.clip(np.sin(2 * np.pi * .45 * grid), 0, 1)
dry += np.stack([crickets, np.roll(crickets, 7000)], 1) * .006
for a, b in [('hook', 'stop'), ('walk', 'halt'), ('back', 'home'), ('home', 'done')]:
    for i, t in enumerate(np.arange(cue[a] + .4, cue[b] - .2, .36)): add(step(), t, .09, .1 * (-1) ** i, .15)

t = T(2.6)
room = rng.normal(size=(len(t), 2)) * np.exp(-t * 2.6)[:, None]
room /= np.sqrt((room ** 2).sum(0))
mix = dry + .55 * np.stack([fftconvolve(send[:, c], low(room[:, c], 5000))[:N] for c in (0, 1)], 1)
# duck gently under the voice, breathe between sentences
talk = np.zeros(N)
for w in timing['words']: talk[int(w['start'] * SR):int(w['end'] * SR)] = 1
talk = np.clip(low(talk, 1.5), 0, 1)
mix *= (1 - .38 * talk)[:, None]
mix *= np.minimum(1, np.minimum(grid / .3 + .3, (D - grid) / 1.0))[:, None]
mix *= 10 ** (-32 / 20) / np.sqrt((mix ** 2).mean())
pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', str(OUT)], input=pcm, check=True)
print(f'{OUT} {D:.1f}s peak {abs(mix).max():.2f}')
