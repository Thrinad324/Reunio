#!/usr/bin/env python3
"""Turn a video's script.json into narration audio plus word-level timing.

    npm run narrate -- <slug> [--engine edge|elevenlabs|draft]

Reads   src/videos/<slug>/script.json
Writes  public/<slug>/narration.flac  and  src/videos/<slug>/timing.json

In the script, [name] directly before a word marks a cue. The marker is never
spoken; timing.json records the second at which that word starts.

With "engine": "recording" and "recording": "<file next to script.json>", a
person's own voice is used untouched; "guideVoices" lists Edge voices in the
same language that are only used to find the words (see align.py).

There is no silent fallback: if the chosen engine fails, so does the command.
The "draft" engine (eSpeak, offline, robotic) is only for blocking out timing.
"""
import argparse, asyncio, base64, ctypes, json, os, re, subprocess, sys, tempfile, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RATE = 48000
MARK = re.compile(r"\[([A-Za-z][\w-]*)\]\s*")


def parse_beat(raw):
    """Strip [cue] markers. Returns (spoken text, {cue: character offset})."""
    text, cues, last = "", {}, 0
    for m in MARK.finditer(raw):
        text += raw[last:m.start()]
        if m.group(1) in cues:
            raise SystemExit(f"cue [{m.group(1)}] is used twice")
        cues[m.group(1)] = len(text)
        last = m.end()
    return text + raw[last:], cues


def tokens(text):
    return [(m.group(), m.start(), m.end()) for m in re.finditer(r"\S+", text)]


def words_from_offsets(text, events):
    """events: [(char offset, start, end)] -> one entry per written word.

    Engines split "don't" or "3D" their own way, so events are folded into
    the whitespace-separated word they fall in. Voices also run small words
    together ("in the") and report one event for the group: that time is shared
    out by length and every word in the group is marked "estimated".
    """
    groups = []
    for word, a, b in tokens(text):
        hits = [e for e in events if a <= e[0] < b]
        if hits:
            groups.append(([(word, a)], min(h[1] for h in hits), max(h[2] for h in hits)))
        elif re.search(r"\w", word):
            if not groups:
                raise SystemExit(f'the voice returned no timing for "{word}"; rephrase it or spell it out')
            groups[-1][0].append((word, a))
    out = []
    for members, start, end in groups:
        total, done = sum(len(w) for w, _ in members), 0
        for word, a in members:
            item = {"text": word, "char": a, "start": start + (end - start) * done / total}
            done += len(word)
            item["end"] = start + (end - start) * done / total
            if len(members) > 1:
                item["estimated"] = True
            out.append(item)
    return out


def locate(text, pieces):
    """Find each spoken piece in order. pieces: [(string, start, end)]"""
    events, cursor = [], 0
    for piece, start, end in pieces:
        at = text.find(piece, cursor)
        if at < 0:
            raise SystemExit(f'cannot match spoken word "{piece}" to the script')
        events.append((at, start, end))
        cursor = at + len(piece)
    return events


# --- engines: each returns (path to audio, [(char offset, start, end)]) -------

def edge(text, cfg, tmp):
    import edge_tts
    from edge_tts import communicate as mod
    ca = os.environ.get("SSL_CERT_FILE")
    ctx = getattr(mod, "_SSL_CTX", None) or getattr(mod, "SSL_CTX", None)
    if ca and ctx:
        ctx.load_verify_locations(ca)
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")

    async def run():
        pieces = []
        speech = edge_tts.Communicate(text, cfg["voice"], rate=cfg.get("rate", "+0%"), boundary="WordBoundary", proxy=proxy)
        with open(tmp + ".mp3", "wb") as f:
            async for c in speech.stream():
                if c["type"] == "audio":
                    f.write(c["data"])
                elif c["type"] == "WordBoundary":
                    s = c["offset"] / 1e7
                    pieces.append((c["text"], s, s + c["duration"] / 1e7))
        return pieces
    return tmp + ".mp3", locate(text, asyncio.run(run()))


def elevenlabs_events(alignment):
    starts, ends = alignment["character_start_times_seconds"], alignment["character_end_times_seconds"]
    return [(i, starts[i], ends[i]) for i, ch in enumerate(alignment["characters"]) if re.match(r"\w", ch)]


def elevenlabs(text, cfg, tmp):
    # In a cloud session the key is added by the network proxy, so a dummy is fine.
    key = os.environ.get("ELEVENLABS_API_KEY", "set-by-proxy")
    body = json.dumps({"text": text, "model_id": cfg.get("model", "eleven_multilingual_v2")}).encode()
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{cfg['voice']}/with-timestamps?output_format=mp3_44100_128",
        data=body, headers={"xi-api-key": key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.load(r)
    Path(tmp + ".mp3").write_bytes(base64.b64decode(data["audio_base64"]))
    if "".join(data["alignment"]["characters"]) != text:
        raise SystemExit("ElevenLabs aligned different text from the script")
    return tmp + ".mp3", elevenlabs_events(data["alignment"])


class _EspeakEvent(ctypes.Structure):
    _fields_ = [("type", ctypes.c_int), ("uid", ctypes.c_uint), ("text_position", ctypes.c_int),
                ("length", ctypes.c_int), ("audio_position", ctypes.c_int), ("sample", ctypes.c_int),
                ("user_data", ctypes.c_void_p), ("id", ctypes.c_char * 8)]


_espeak = None


def draft(text, cfg, tmp):
    global _espeak
    if _espeak is None:
        import espeakng_loader
        lib = ctypes.CDLL(espeakng_loader.get_library_path())
        rate = lib.espeak_Initialize(1, 200, espeakng_loader.get_data_path().encode(), 0)
        if rate <= 0:
            raise SystemExit("eSpeak did not start")
        _espeak = (lib, rate)
    lib, rate = _espeak
    if lib.espeak_SetVoiceByName(cfg.get("draftVoice", "en-us").encode()) != 0:
        raise SystemExit("unknown draftVoice")
    lib.espeak_SetParameter(1, 155, 0)
    pcm, marks, end = bytearray(), [], [0.0]
    proto = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.POINTER(_EspeakEvent))

    def on_audio(wav, n, ev):
        if wav and n > 0:
            pcm.extend(ctypes.string_at(wav, n * 2))
        i = 0
        while ev[i].type != 0:
            if ev[i].type == 1:
                marks.append((ev[i].text_position - 1, ev[i].audio_position / 1000))
            elif ev[i].type == 5:
                end[0] = ev[i].audio_position / 1000
            i += 1
        return 0
    cb = proto(on_audio)
    lib.espeak_SetSynthCallback(cb)
    raw = text.encode()
    lib.espeak_Synth(raw, ctypes.c_size_t(len(raw) + 1), 0, 1, 0, 1, None, None)
    lib.espeak_Synchronize()
    Path(tmp + ".raw").write_bytes(pcm)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", tmp + ".raw", tmp + ".wav"], check=True)
    total = len(pcm) / 2 / rate
    return tmp + ".wav", [(c, s, marks[i + 1][1] if i + 1 < len(marks) else min(total, end[0] or total)) for i, (c, s) in enumerate(marks)]


ENGINES = {"edge": edge, "elevenlabs": elevenlabs, "draft": draft, "recording": None}


def recorded(slug, script, tmp):
    """Use a person's recording as it is, and work out when each word is spoken."""
    from align import align
    source, guides = ROOT / "src/videos" / slug / script["recording"], []
    for v, voice in enumerate(script["guideVoices"]):
        pcm, spoken = bytearray(bytes(int(.05 * RATE) * 2)), []
        for n, beat in enumerate(script["beats"]):
            text, _ = parse_beat(beat["text"])
            audio, events = edge(text, {"voice": voice}, f"{tmp}/g{v}-{n}")
            words = words_from_offsets(text, events)
            a, b = max(0, words[0]["start"] - .04), words[-1]["end"] + .1
            clock = len(pcm) / 2 / RATE
            pcm.extend(subprocess.run(["ffmpeg", "-v", "error", "-i", audio, "-af", f"atrim={a}:{b},asetpts=PTS-STARTPTS", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-"], check=True, capture_output=True).stdout)
            pcm.extend(bytes(int(.5 * RATE) * 2))
            spoken.append([{**w, "start": clock + w["start"] - a, "end": clock + w["end"] - a} for w in words])
        guide = f"{tmp}/guide{v}.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", guide], input=bytes(pcm), check=True)
        guides.append((guide, [(w["start"], w["end"]) for b in spoken for w in b]))
    spans = iter(align(source, guides))
    return source, [[{"text": w["text"], "char": w["char"], "start": s, "end": e} for w, (s, e) in zip(b, spans)] for b in spoken]


def build(slug, engine=None):
    folder = ROOT / "src/videos" / slug
    script = json.loads((folder / "script.json").read_text())
    engine = engine or script.get("engine", "edge")
    lead, gap, tail = script.get("lead", 0.3), script.get("gap", 0.35), script.get("tail", 1.2)
    words, beats, cues, pcm, clock = [], [], {}, bytearray(), lead
    with tempfile.TemporaryDirectory() as tmp:
        if engine == "recording":
            source, takes = recorded(slug, script, tmp)
            pcm.extend(subprocess.run(["ffmpeg", "-v", "error", "-i", str(source), "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-"], check=True, capture_output=True).stdout)
        else:
            pcm.extend(bytes(int(lead * RATE) * 2))
        for n, beat in enumerate(script["beats"]):
            text, marks = parse_beat(beat["text"])
            if engine == "recording":
                spoken, a, clip, clock = takes[n], 0, b"", 0
            else:
                audio, events = ENGINES[engine](text, script, f"{tmp}/{n}")
                spoken = words_from_offsets(text, events)
                # Trim the engine's own silence so the gap between beats is ours.
                a, b = max(0, spoken[0]["start"] - 0.04), spoken[-1]["end"] + 0.12
                clip = subprocess.run(["ffmpeg", "-v", "error", "-i", audio, "-af", f"atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.01",
                                   "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-"], check=True, capture_output=True).stdout
            here = [{"text": w["text"], "start": round(clock + w["start"] - a, 3), "end": round(clock + w["end"] - a, 3), "char": w["char"], **({"estimated": True} if w.get("estimated") else {})} for w in spoken]
            for name, at in {beat["id"]: 0, **marks}.items():
                hit = next((w for w in here if w["char"] >= at), None)
                if hit is None:
                    raise SystemExit(f"cue [{name}] has no word after it")
                if name in cues:
                    raise SystemExit(f"cue or beat name [{name}] is used twice")
                cues[name] = hit["start"]
                if hit.get("estimated"):
                    print(f'note: cue [{name}] sits on "{hit["text"]}", which the voice ran into its neighbour; its time is estimated', file=sys.stderr)
            beats.append({"id": beat["id"], "start": here[0]["start"], "end": here[-1]["end"], "text": text})
            words += [{**{k: v for k, v in w.items() if k != "char"}, "beat": beat["id"]} for w in here]
            if engine == "recording":
                continue
            pause = tail if n == len(script["beats"]) - 1 else beat.get("gap", gap)
            pcm.extend(clip)
            pcm.extend(bytes(int(pause * RATE) * 2))
            clock = len(pcm) / 2 / RATE
        if engine == "recording":
            pcm.extend(bytes(max(0, int((words[-1]["end"] + tail) * RATE) * 2 - len(pcm))))
            clock = len(pcm) / 2 / RATE
        raw = f"{tmp}/all.raw"
        Path(raw).write_bytes(pcm)
        src = ["-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", raw]
        stats = subprocess.run(["ffmpeg", "-hide_banner", *src, "-af", "loudnorm=I=-14:TP=-1.5:print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
        m = json.loads(stats[stats.rindex("{"):stats.rindex("}") + 1])
        # A fixed gain plus a limiter: unlike one-pass loudnorm this cannot move or pump words.
        norm = f"volume={-14 - float(m['input_i']):.2f}dB,alimiter=limit=0.84:level=false:latency=true"
        out = ROOT / "public" / slug / "narration.flac"
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", *src, "-af", norm, "-ar", str(RATE), "-sample_fmt", "s16", str(out)], check=True)
    timing = {"engine": engine, "voice": script.get("voice", "recording") if engine != "draft" else script.get("draftVoice", "en-us"),
              "duration": round(clock, 3), "audio": f"{slug}/narration.flac", "cues": cues, "beats": beats, "words": words}
    (folder / "timing.json").write_text(json.dumps(timing, indent=1, ensure_ascii=False) + "\n")
    return timing


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("slug")
    p.add_argument("--engine", choices=ENGINES)
    args = p.parse_args()
    t = build(args.slug, args.engine)
    print(f"{t['engine']} / {t['voice']}: {t['duration']} s, {len(t['words'])} words, cues {t['cues']}")
    if t["engine"] == "draft":
        print("DRAFT VOICE: for timing only, not for delivery.", file=sys.stderr)
