import type { Group, MeshStandardMaterial } from 'three';
export const makeManuscript: (titles: [string, number][]) => { group: Group; leaves: { g: Group; m: MeshStandardMaterial }[] & { cover: Group; cord: Group }; flames: number[][] };
