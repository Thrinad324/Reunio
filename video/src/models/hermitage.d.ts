import type { Group } from 'three';
import type { Human } from '../people/human.js';
export const makeHermitage: (sage: Human, students: Human[]) => { group: Group; ring: Record<'b' | 'k', { value: number }>; flames: number[][] };
