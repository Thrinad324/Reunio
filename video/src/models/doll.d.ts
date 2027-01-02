export class Doll {
  constructor(o?: Record<string, unknown>);
  g: import('three').Group; body: import('three').Group; head: import('three').Group;
  stand(): void; reach(hand: 0 | 1, x: number, y: number, z: number, pole?: number[], twist?: number[]): void; step(k: number, h?: number, z?: number, rx?: number): void; walk(phase: number, amount?: number): void;
  pose(p: 'down' | 'namaste' | 'stop' | 'up', k?: number): void; expr(e: Record<string, number>): void;
}
