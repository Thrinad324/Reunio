import type { Group } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
export type People = Record<string, GLTF>;
export interface Look { lower?: string; border?: string; upper?: string; drape?: 'shawl' | 'saree'; blouse?: string; mark?: 'tripundra' | 'bindi'; beads?: boolean; chain?: boolean; thread?: boolean; flowers?: boolean; bun?: string; seated?: boolean; scale?: number }
export interface Pose {
  walk?: { cycle: number; amp: number; stride: number; over?: (ahead: number) => number; rise?: number };
  step?: number; turn?: number; turnBy?: number; bow?: number; look?: [number, number, number];
  arms?: 'namaste' | 'down' | 'teach' | 'rest'; gesture?: number;
  face?: { smile?: number; blink?: number; worry?: number; talk?: number; down?: number; side?: number }; t?: number;
}
export const loadPeople: (base: string, names: string[]) => Promise<People>;
export class Human { constructor(gltf: GLTF, look?: Look); g: Group; set(pose: Pose): void; /** Lets the cloth follow the pose, one film frame at a time. */ dress(fresh: boolean, swing?: number): void; }
