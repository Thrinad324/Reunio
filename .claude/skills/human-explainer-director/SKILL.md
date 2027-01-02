---
name: human-explainer-director
description: Directs every narrated, voice-synced 3D explainer video made in this repository, from script to MP4, with Remotion and Three.js in video/. Use whenever someone asks for an explainer, an explanation video, a narrated 3D animation or an educational short here, and when changing or re-rendering an existing one.
---

# Human explainer director

Videos live in `video/`, a separate project from the Reunio app. Nothing here may import from or write to `api/`, `lib/`, `public/` or `src/` at the repository root.

The four rules below are mandatory for every video. When another skill disagrees, this one wins. In particular:

- `explainer-video` is a reference for hooks, pacing and style only. Do not run its engine bootstrap, and do not use its fallback audio, which can be silent.
- `remotion-best-practices` says to open Studio and wait before rendering. Here, go through the storyboard check and deliver the MP4.
- `3d-motion` is for the website, not for video.

## Rule 1. Voice first

Write the script, make the audio, read the timings, and only then build the picture.

1. Write `video/src/videos/<slug>/script.json`. One beat is one idea, usually one or two short sentences. Open on the surprising fact, never on "welcome" or "in this video". Put `[name]` directly before the word where something must happen on screen:
   `"Slide in the right key, and [lift]every cut rises to the same height."`
2. Run `npm run narrate -- <slug>`. It writes the audio and `timing.json`, which gives the second each word and cue is spoken.
3. Use cue names everywhere: shots, callouts, `ramp(timing, t, 'lift')`. Never type a time in seconds into a film. `"lift+0.4"` is allowed for a small offset. Unknown names fail the build.

Zero dead air: no gap between words over 0.8 s, voice in the first 0.6 s, at most 2 s after the last word. Something visible changes on every beat, and at least every 5 s. Changing the script means narrating again, then checking every shot again.

Show the script to the user before building only if they asked to approve it or the facts are uncertain. Check facts first; a fluent wrong explanation is the worst result.

## Rule 2. The camera never stops

Describe shots in the `Shot[]` list and let `cameraAt()` move the camera. Do not animate a camera by hand.

- **Orbital drift** is always on. `drift` can be lowered for a precise diagram, and has a floor so it cannot be zero.
- **Dolly zoom** (`dollyZoom`) is for the one moment the subject's meaning changes. Once per video, twice at most.
- **Rack focus** (`rack`) moves attention between the foreground subject and a diagram behind it. Start it on the word that names the new subject, and make sure both are in frame.
- `glide` travels from the last shot; `glide: 0` is a hard cut. Travel when the viewer needs to keep their bearings, cut when the place or scale changes.
- Every video has at least one background element worth racking to. No flat slides, no full-screen text cards, no bullet lists.

## Rule 3. Metaphor, cutaway, callout

- Give each abstract idea one physical thing that behaves the way the idea does, and keep it for the whole video.
- Model real behaviour, so a viewer can trust what they see. In `lock`, pin height comes from the key's actual edge.
- Explain insides with a true cross-section: build the part open. Give each part one colour and never reuse it for something else.
- Reveal one thing at a time, on its word. Nothing is labelled before the narrator reaches it, and labels leave when the talk moves on.
- Use `<Callout>`: pinned to a 3D point, drawn flat so it stays sharp at any focus. Titles of 1 to 3 words, detail of 5 words at most, no more than 3 on screen. Callouts never repeat the narration; for viewers with the sound off, add `<Captions />`, which lights up each word as it is spoken. Keep callouts clear of it (it sits 15% up from the bottom).

## Rule 4. Look at the frames before exporting

Run `npm run qa -- <slug>`. It renders a frame after each cue and before the next one, and fails on labels that overlap, leave the safe area, are too small or too low in contrast, on a still camera, and on dead air.

Passing is not enough. Open `out/<slug>/storyboard.jpg` **and** single full-size frames from `out/<slug>/storyboard/`, and check what no script can measure:

- Text: readable at phone size, and its line ends on the thing it names, not on something in front of it.
- Lighting: the subject stands apart from the background, no crushed blacks or burnt highlights.
- Geometry: nothing cuts through anything else, flickers, or floats. Look midway through movements too; render one with `npx remotion still <slug> out/mid.jpg --frame=<n>`.
- Framing: the thing being talked about is the sharpest, clearest thing in the frame.

Fix, run it again, look again. After a fix that touches one or two moments, `npm run qa -- <slug> <cue> <cue>` re-checks only those. Export only from a clean pass.

## Workflow

```bash
cd video
npm ci && npm run setup:voice          # once per machine or session
npm run narrate -- <slug>              # voice and timing
npm run typecheck
npm run look -- <slug> lift+0.5 name    # quick: only the moments you name
npm run qa -- <slug>                   # everything; then look at the frames
npm run render -- <slug>               # out/<slug>/<slug>.mp4
```

New video: copy the shape of `src/videos/lock/` (`script.json`, `Film.tsx`, a file for the model), then add one line to `films` in `src/Root.tsx` (`size: [1080, 1920]` for a phone video, `fps: 24` to render faster). Scenes are pure functions of `t` from `useFilm()`: no `useFrame`, `Math.random()`, `Date.now()` or timers.

After rendering, run `ffprobe` on the MP4 to confirm picture, sound and length, watch a few frames taken from the MP4 itself, and send the file to the user. `out/` is not committed.

## Look and sound options

- `<Stage lens="cinema">` adds contact shadows, glow and film grading, for night scenes and lamps. The default `studio` lens suits bright product-style scenes.
- `<Stage bed="<slug>/bed.flac">` plays music and ambience under the voice. `src/videos/pradakshina/bed.py` shows how to generate one that follows the cues and dips under speech. Run it again after every new narration.
- **People** are real human figures, never doll shapes built from primitives. `src/people/human.js` dresses and moves a MakeHuman body: call `set({ t, walk, step, turn, bow, look, arms, face })` each frame. `cast.json` decides who they are, `looks.js` what they wear, and `public/people/CREDITS.md` explains how to add one. Tie `walk.cycle` to distance covered, and make `walk.stride` that distance divided by the figure's size, so feet stay planted. Lungis and sarees are simulated cloth (`cloth.js`): after `set()`, call `dress(fresh, swing)` exactly once per film frame, in order, with `fresh` on the first frame of a shot. Copy `settle`/`update` from `pradakshina/world.ts`, so any frame drawn alone gives the same folds. Keep walks calm (about 1 m per cycle): cloth cannot follow a very fast leg. Check walks and turns on frames 0.15 s apart, not only on single stills.
- `src/models/` holds reusable carved stone, water and temple. A clipping plane (`CUT`) slices the temple for cutaways.

## Voices

| Engine | Needs | Use |
|---|---|---|
| `edge` (default) | network access to `speech.platform.bing.com` | English and many others, including Telugu: `te-IN-ShrutiNeural`, `te-IN-MohanNeural` |
| `elevenlabs` | network access and a key for `api.elevenlabs.io` | Set `"engine"`, and the voice id as `"voice"` |
| `recording` | the person's own audio file, and the Edge voices | They supply a voiceover. Put the file next to `script.json`, set `"recording"`, and list two same-language `"guideVoices"` used only to find each word. The script must be exactly what is spoken. Each new beat should start at a real pause |
| `draft` | nothing | Robotic. Only for blocking out timing |

Set `engine` and `voice` in `script.json`. If a voice fails, say so and stop. Never deliver the draft voice as a finished video: `render` refuses it without `--draft`, which names the file `-draft`. A new voice changes every timing, so run the check again.

Edge-TTS is an unofficial client for Microsoft's service. Tell the user to check the terms before commercial use. Remotion is free for individuals and companies of up to 3 people; larger companies need a licence.
