import type { Position } from '../../engine/design';

/** How a design is laid out on the screen. A design always keeps its own positions, so it can move between a phone and a laptop. */
export interface Board {
  /** Traffic runs from top to bottom, and not from left to right. */
  upright: boolean;
  toScreen: (position: Position) => Position;
  toDesign: (position: Position) => Position;
  /** The grid that cards snap to, on the screen. */
  grid: [number, number];
}

const GRID = 20;
export const snap = (value: number) => Math.round(value / GRID) * GRID;

export const wideBoard: Board = { upright: false, toScreen: (position) => position, toDesign: (position) => position, grid: [GRID, GRID] };

/**
 * Cards are wider than they are high. Turning the board therefore stretches what was the height, and squeezes what was the width.
 * Two cards that do not touch on a wide board do not touch here either.
 */
const ACROSS = 1.6;
const DOWN = 0.62;

export const uprightBoard: Board = {
  upright: true,
  toScreen: ({ x, y }) => ({ x: y * ACROSS, y: x * DOWN }),
  toDesign: ({ x, y }) => ({ x: snap(y / DOWN), y: snap(x / ACROSS) }),
  grid: [GRID * ACROSS, GRID * DOWN],
};
