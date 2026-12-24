import { describe, expect, test } from 'vitest';
import { carryOver, openingDesign } from '../src/engine/carry';
import { configure, connect, connected, place, startDesign, type Design } from '../src/engine/design';
import { kit as launch } from '../src/scenarios/video-streaming/kit';
import { kit as crowd } from '../src/scenarios/video-streaming/levels/first-crowd/kit';
import examples from '../src/scenarios/video-streaming/levels/first-crowd/examples';

const spot = { x: 10, y: 20 };

function launched(): Design {
  let design = ['app', 'database', 'storage', 'monitoring'].reduce((next, kind) => place(launch, next, kind, spot), startDesign(launch));
  design = configure(design, 'app', { size: 'L' });
  design = configure(design, 'database', { type: 'document', size: 'M', space: 50 });
  design = configure(design, 'monitoring', { signals: ['speed', 'space', 'serverLoad'] });
  for (const [from, to] of [['viewers', 'app'], ['app', 'database'], ['app', 'storage']]) design = connect(launch, design, from, to);
  return design;
}

describe('a design from the level before', () => {
  test('keeps its parts, places, lines and choices', () => {
    const design = carryOver(crowd, launched());
    expect(Object.keys(design.parts).sort()).toEqual(['app', 'database', 'monitoring', 'storage', 'viewers']);
    expect(design.parts.app.position).toEqual(spot);
    expect(design.parts.database.settings).toEqual({ type: 'document', size: 'M', space: 50 });
    expect(connected(design, 'viewers', 'app') && connected(design, 'app', 'database') && connected(design, 'app', 'storage')).toBe(true);
    expect(crowd.check(design).blocking).toBe(false);
  });

  test('loses settings and signals that the new level does not have', () => {
    const design = carryOver(crowd, launched());
    expect(design.parts.app.settings).toEqual({ size: 'L' });
    expect(design.parts.monitoring.settings.signals).toEqual(['speed', 'serverLoad']);
  });

  test('keeps where data is stored when the store came along', () => {
    expect(carryOver(launch, launched())).toEqual(launched());
  });

  test('loses parts that the new level does not offer, and extra copies', () => {
    const design = carryOver(launch, examples.wins[1].design);
    expect(Object.keys(design.parts).sort()).toEqual(['app', 'database', 'monitoring', 'storage', 'viewers']);
    expect(design.connections.every(({ from, to }) => from in design.parts && to in design.parts)).toBe(true);
  });

  test('does not change the saved design', () => {
    const old = launched();
    const copy = structuredClone(old);
    carryOver(crowd, old).parts.app.settings.size = 'S';
    expect(old).toEqual(copy);
  });
});

describe('the design a level opens with', () => {
  const start = examples.wins[0].design;

  test('is empty when the level has no ready-made design', () => {
    expect(openingDesign({ kit: crowd }, launched())).toEqual(startDesign(crowd));
  });
  test('is the player’s own when it can run', () => {
    expect(openingDesign({ kit: crowd, start }, launched())).toEqual(carryOver(crowd, launched()));
  });
  test('is ready-made for a skipped level, or when the player’s own cannot run', () => {
    expect(openingDesign({ kit: crowd, start }, undefined)).toBe(start);
    expect(openingDesign({ kit: crowd, start }, startDesign(launch))).toBe(start);
  });
});
