/** The canonical runes as figures: they are chosen, and appear cut into the finished golem. y points down. */
import type { RuneType } from '../../types';
export type Point = readonly [number, number];
const round = Array.from({ length: 29 }, (_, i) => [Math.cos((i / 28) * Math.PI * 2 - Math.PI / 2), Math.sin((i / 28) * Math.PI * 2 - Math.PI / 2)] as const);
export const FIGURE: Record<RuneType, readonly Point[]> = {
  attack: [[0, -1], [0.92, 0.72], [-0.92, 0.72], [0, -1]],
  defense: round,
  speed: [[0.55, -1], [-0.6, 0.05], [0.5, 0], [-0.55, 1]],
  regen: [[-0.82, -0.82], [0.82, -0.82], [0.82, 0.82], [-0.82, 0.82], [-0.82, -0.82]],
};
