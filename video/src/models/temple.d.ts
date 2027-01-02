import type { Group, Plane } from 'three';
import type { Bag } from './sculpt.js';
export const C: Record<string, string>, MATS: Record<string, import('three').MeshStandardMaterial>, CUT: Plane, INSIDE: import('three').Material;
export const makeTemple: () => { group: Group; tower: Group; top: number };
export const makeLinga: () => Group, makeChannel: () => Group, makeNandi: () => Group;
export const diya: () => Bag, deepam: (h?: number) => Bag;
