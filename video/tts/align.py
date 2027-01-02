"""Word timing for a voice recording.

A synthetic "guide" voice reads the same script and reports when each word
starts. Dynamic time warping then maps the guide onto the recording by sound,
so the guide's word times become times in the recording.
"""
import subprocess
import numpy as np
from scipy.fftpack import dct

SR, HOP = 16000, 160  # 10 ms steps


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, "f4").astype("f8")


def features(x):
    """Cepstra, their slope, and a strong speech/silence term. Returns (features, loudness in dB)."""
    n = 512
    x = np.pad(np.append(x[:1], x[1:] - .97 * x[:-1]), n // 2)
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::HOP] * np.hanning(n)
    power = abs(np.fft.rfft(frames, n)) ** 2
    mel = lambda f: 2595 * np.log10(1 + f / 700)
    edges = 700 * (10 ** (np.linspace(mel(80), mel(7600), 42) / 2595) - 1)
    bins = np.fft.rfftfreq(n, 1 / SR)
    bank = np.maximum(0, np.minimum((bins - edges[:-2, None]) / (edges[1:-1] - edges[:-2])[:, None], (edges[2:, None] - bins) / (edges[2:] - edges[1:-1])[:, None]))
    db = 10 * np.log10(power.sum(1) + 1e-9)
    db -= np.percentile(db, 95)
    c = dct(np.log(power @ bank.T + 1e-8), axis=1, norm="ortho")[:, 1:14]
    talk = db > -35
    c = (c - c[talk].mean(0)) / (c[talk].std(0) + 1e-6)
    c[~talk] = 0
    slope = np.gradient(np.apply_along_axis(lambda v: np.convolve(v, np.ones(5) / 5, "same"), 0, c), axis=0) * 3
    return np.c_[c, slope, np.where(talk, 2.5, -2.5)], db


def warp(a, b):
    """For every frame of a, the matching frame of b. Steps allow half to double speed."""
    n, m = len(a), len(b)
    cost = np.full((n, m), np.inf, "f4"); came = np.zeros((n, m), "i1")
    b2 = (b ** 2).sum(1)
    row = lambda i: np.sqrt(np.maximum(0, (a[i] ** 2).sum() + b2 - 2 * b @ a[i])).astype("f4")
    shift = lambda v, k: np.r_[np.full(k, np.inf, "f4"), v[:-k]]
    prev = row(0); cost[0, :30] = prev[:30]  # the recording may start up to 0.3 s in
    for i in range(1, n):
        d = row(i); db = shift(d, 1)
        opts = [shift(cost[i - 1], 1) + 2 * d, shift(cost[i - 1], 2) + 2 * db + d,
                shift(cost[i - 2], 1) + 2 * prev + d if i > 1 else np.full(m, np.inf, "f4")]
        came[i] = np.argmin(opts, 0); cost[i] = np.min(opts, 0); prev = d
    i, j = n - 1, m - 40 + int(np.argmin(cost[n - 1, -40:]))
    if not np.isfinite(cost[i, j]):
        raise SystemExit("the recording and the script do not match in length; check the text")
    out = np.zeros(n)
    while i > 0:
        out[i] = j
        step = came[i, j]
        if step == 2:
            out[i - 1] = j - .5; i -= 2
        else:
            i -= 1
        j -= 2 if step == 1 else 1
    out[0] = max(j, 0)
    return out


def align(recording, guides):
    """guides: [(audio, [(start, end) of each word])], the same script read by one or more voices.
    Returns [(start, end)] in the recording. Two voices are averaged, which cancels their quirks."""
    fx, db = features(load(recording))
    looks = []
    for audio, words in guides:
        path = warp(features(load(audio))[0], fx)
        looks.append(np.interp(np.array(words) * SR / HOP, np.arange(len(path)), path) * HOP / SR)
    spans = np.mean(looks, 0)
    for i in np.flatnonzero(np.ptp([l[:, 0] for l in looks], 0) > .2):
        print(f"note: guide voices disagree by over 0.2 s on word {i + 1}, near {spans[i, 0]:.1f} s")
    # Pauses are heard exactly: words next to one start and stop at its edges.
    talk = np.flatnonzero(db > -35) * HOP / SR
    spans[0, 0], spans[-1, 1] = talk[0], talk[-1]
    edges = np.flatnonzero(np.diff(np.r_[False, db < -35, False].astype(int))).reshape(-1, 2) * HOP / SR
    used = set()
    for a, b in sorted((e for e in edges if e[1] - e[0] >= .14), key=lambda e: e[0] - e[1]):
        i = 1 + int(np.argmin(abs(spans[1:, 0] - b) + abs(spans[:-1, 1] - a)))
        if i not in used and abs(spans[i, 0] - b) < .35:
            used.add(i); spans[i, 0], spans[i - 1, 1] = b, a
    spans[:-1, 1] = np.minimum(spans[:-1, 1], spans[1:, 0])
    return [(float(a), float(b)) for a, b in spans]
