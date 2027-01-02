import sys, tempfile, unittest, wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from align import SR, align


def speech(lengths, gap_after, pitch):
    """Words made of different vowel-like sounds, with one real pause. Returns (samples, word spans)."""
    out, spans, at = [], [], 0.1
    out.append(np.zeros(int(at * SR)))
    for i, seconds in enumerate(lengths):
        t = np.arange(int(seconds * SR)) / SR
        glide = 400 + 350 * ((i * 5) % 7) + 300 * t / seconds
        voiced = sum(np.sin(2 * np.pi * pitch * k * t) * np.exp(-((pitch * k - glide) / 250) ** 2) for k in range(1, 30))
        out.append(voiced * 0.2); spans.append((at, at + seconds)); at += seconds
        if i == gap_after: out.append(np.zeros(int(.4 * SR))); at += .4
    out.append(np.zeros(int(.1 * SR)))
    return np.concatenate(out), spans


def save(path, x):
    with wave.open(str(path), "wb") as f:
        f.setparams((1, 2, SR, 0, "NONE", "")); f.writeframes((np.clip(x, -1, 1) * 32000).astype("<i2").tobytes())


class Align(unittest.TestCase):
    def test_finds_words_in_a_slower_recording(self):
        guide, known = speech([.3, .4, .35, .3, .45, .3], 2, 150)
        voice, truth = speech([.4, .45, .5, .4, .5, .35], 2, 150)
        with tempfile.TemporaryDirectory() as d:
            save(f"{d}/g.wav", guide); save(f"{d}/v.wav", voice)
            found = align(f"{d}/v.wav", [(f"{d}/g.wav", known)])
        for (a, _), (b, _) in zip(found, truth):
            self.assertAlmostEqual(a, b, delta=.08)
        self.assertAlmostEqual(found[2][1], truth[2][1], delta=.03)  # the pause is exact
        self.assertAlmostEqual(found[3][0], truth[3][0], delta=.03)


if __name__ == "__main__":
    unittest.main()
