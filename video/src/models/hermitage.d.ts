import type { Group } from 'three';
import type { Doll } from './doll.js';
export const makeHermitage: () => { group: Group; sage: Doll; students: Doll[]; ring: Record<'b' | 'k', { value: number }>; flames: number[][] };
