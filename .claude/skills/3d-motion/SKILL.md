---
name: 3d-motion
description: Rules and building blocks for 3D scenes, WebGL, shaders, scroll-driven camera work, smooth scroll and page motion in this repository. Use whenever a task adds or changes anything in src/, public/3d/, three.js, GSAP, ScrollTrigger, Lenis, .glb/.gltf models, or asks for 3D, animated, interactive or scroll effects.
---

# 3D motion

Stack: vanilla JS (type-checked with JSDoc), three.js, GSAP + ScrollTrigger, Lenis, bundled by esbuild.
There is no React here. If React is ever added, use the equivalents in brackets.

## Where things go

| File | Job |
| --- | --- |
| `src/main.js` | Tiny entry. Decides whether to load 3D, then lazy-imports it. Keep it under 4 KB built |
| `src/scene.js` | Renderer, camera fit, damping, render-on-demand loop, disposal |
| `src/scene/choreography.js` | All motion. Tweens a plain `shot` object and never touches three.js |
| `src/scene/studio.js` | Softbox environment, key light, contact shadow |
| `src/scene/assets.js` | `loadModel(url)` (GLTF + Draco) and `disposeTree(root)` |
| `src/scene/desk.js` | The subject: geometry, materials, tag physics |
| `public/3d/` | Generated. Never edit by hand |

Both hosts serve `public/` with no build step, so run `npm run build:3d` and commit `public/3d` with every source change. CI fails if they differ. The 3D packages are devDependencies because they are bundled.

## Camera and scroll choreography

- One clock: Lenis runs with `autoRaf: false` from `gsap.ticker`, calls `ScrollTrigger.update` on scroll, and `lagSmoothing(0)` is set. Never add a second `requestAnimationFrame` loop or a second Lenis.
- Scroll drives the `shot` object (`azimuth`, `elevation`, `distance`, `x`, `y`, `z`) through a scrubbed timeline. The camera eases towards it with frame-rate independent damping: `1 - exp(-rate * dt)`.
- Each scroll beat needs a reason: establish, move, then land on a focal detail. Frame that detail in the part of the panel still visible below the 76px sticky header.
- Use `clamp()` in ScrollTrigger starts for anything already in view on load. Create tweens inside `gsap.context()` and revert it on dispose.
- Never break native behaviour: anchors honour `scroll-padding-top` and move focus, the skip link works, and dialogs scroll. A page lock (`body { overflow: hidden }`) must stop Lenis, and a dialog must be listed in Lenis `prevent`.

## Assets and lighting

- Load models with `loadModel()`. It handles Draco (decoder served from `/3d/draco/`), scale, grounding and shadows, in its own chunk. [React: `useGLTF`]
- Compress first: `npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp`. Aim for under 2 MB.
- Light with an environment map plus one shadow-casting key light. [React: `<Environment>`] Do not use a bare ambient light.
- Ground every object with a contact shadow. Call `ContactShadow.update()` only when objects move. [React: `<ContactShadows>`]
- No flat primitives as the subject. Code-built geometry needs rounded edges, seams, believable materials (sheen, clearcoat, bump) and real proportions.

## Performance and mobile guardrails

- Cap the pixel ratio to `[1, 2]` and drop to 1 when frames stay slow.
- Render on demand: when nothing moves, draw nothing. Pause when the host is off screen.
- Fit the camera to the shorter side of the host (its `vmin`), and check 390px wide as well as desktop. Use `ResizeObserver` on the host, not `window.resize`.
- Everything created is released in `dispose()`: geometries, materials, textures, render targets, listeners, observers, tweens. Handle `webglcontextlost`.
- Load lazily, after the page is usable. Budget: about 220 KB gzipped for the whole 3D stack, excluding models.

## Fallbacks and accessibility

- The page must be complete without 3D. Static content stays in the HTML until the first frame is drawn, and returns on any failure.
- `prefers-reduced-motion`: one still frame, no Lenis, no scroll or pointer motion. Save-Data: do not load 3D.
- The canvas is `aria-hidden`; its host carries the text alternative. Text is HTML, never baked into the scene as the only copy.

## Anti-slop rule

- Never default to floating neon cubes, wireframe spheres, particle fields, glowing blobs, or underwater and space scenes unless the user asks for them by name.
- Start from the product: what object, place or moment belongs to this page? Stage it like a product photograph or a piece of architecture.
- Take colours from `public/theme.css`. Each scene needs at least one bespoke element: a modelled object, a custom material or shader, or a physical behaviour that means something.
- Motion must explain or reveal something. Remove it if it only decorates.

## Before you finish

1. `npm run typecheck`, `npm run build:3d`, `npm test`.
2. Look at screenshots: desktop on load, each scroll beat, and 390px wide.
3. Check the report dialog, the nav links, reduced motion, and WebGL disabled.
