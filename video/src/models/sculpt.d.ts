/* Plain-JavaScript geometry helpers; typed loosely on purpose. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export const THREE: typeof import('three');
export const clamp: (x: number, a?: number, b?: number) => number, lerp: (a: number, b: number, t: number) => number;
export const rng: (seed: number) => () => number;
export const M: (x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number, sx?: number, sy?: number, sz?: number) => import('three').Matrix4;
type Geo = import('three').BufferGeometry; type V = number[];
export const box: (w: number, h: number, d: number) => Geo, cyl: (a: number, b: number, h: number, n?: number) => Geo, sph: (r: number, a?: number, b?: number) => Geo;
export const tor: (r: number, t: number, a?: number, n?: number, m?: number) => Geo, lathe: (p: V[], n?: number) => Geo, mould: (x: number, z: number, p: V[]) => Geo;
export const tube: (p: V[], r: number | ((u: number) => number), n?: number, m?: number) => Geo;
export const pleat: (p: V[], n: number, f: (a: number, y: number, r: number) => number[]) => Geo;
export const mat: (kind: string, o?: Record<string, unknown>) => import('three').MeshStandardMaterial;
export const NOISE: import('three').DataTexture;
export class Bag { add(g: Geo, c: string | null, m?: string, x?: import('three').Matrix4): this; addBag(b: Bag, x: import('three').Matrix4): this; build(m: Record<string, unknown>, o?: { shadow?: boolean }): import('three').Group }
export class Post { constructor(r: import('three').WebGLRenderer, w: number, h: number); render(s: import('three').Scene, c: import('three').PerspectiveCamera, o: Record<string, unknown>): void }
