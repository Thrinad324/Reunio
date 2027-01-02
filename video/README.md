# Explainer videos

Narrated 3D explainers, rendered to MP4 with Remotion and Three.js. Separate from the Reunio app: it has its own dependencies and is never deployed.

```bash
npm ci && npm run setup:voice     # needs Node 22, Python 3.10+ and ffmpeg
npm run narrate -- lock           # voice and word timing
npm run qa -- lock                # storyboard check
npm run render -- lock            # out/lock/lock.mp4
npm run studio                    # preview in the browser
```

`lock` is the sample. The rules for making a video are in `.claude/skills/human-explainer-director/SKILL.md`.
