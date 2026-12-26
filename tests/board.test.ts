import { describe, expect, test } from 'vitest';
import { openingDesign } from '../src/engine/carry';
import { freeSpot, place, type Position } from '../src/engine/design';
import { scenarios } from '../src/scenarios';
import { uprightBoard } from '../src/ui/canvas/board';

/** The size of a card on a phone, as in canvas.css. */
const CARD = { width: 128, height: 88 };
const overlap = (a: Position, b: Position) => Math.abs(a.x - b.x) < CARD.width && Math.abs(a.y - b.y) < CARD.height;

test('a design keeps its positions when it is shown on a phone and back', () => {
  for (const x of [-40, 0, 20, 220, 980]) for (const y of [0, 60, 100, 480]) expect(uprightBoard.toDesign(uprightBoard.toScreen({ x, y }))).toEqual({ x, y });
});

test('a card that is dropped on the phone grid lands on the grid of the design', () => {
  const [across, down] = uprightBoard.grid;
  expect(uprightBoard.toDesign({ x: 7 * across, y: 11 * down })).toEqual({ x: 220, y: 140 });
});

describe('no two components end up on top of each other when a phone adds them all', () => {
  for (const { id: scenario, levels } of scenarios)
    for (const { id, load } of levels)
      if (load)
        test(`${scenario}, ${id}`, async () => {
          const { default: level } = await load();
          let design = openingDesign(level, undefined);
          for (const [kind, { spot }] of Object.entries(level.kit.components)) design = place(level.kit, design, kind, freeSpot(design, spot));
          const cards = Object.entries(design.parts).map(([id, { position }]) => ({ id, at: uprightBoard.toScreen(position) }));
          for (const a of cards) for (const b of cards) if (a.id < b.id) expect(overlap(a.at, b.at), `${a.id} and ${b.id}`).toBe(false);
        });
});
