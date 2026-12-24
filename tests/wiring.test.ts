import { describe, expect, test } from 'vitest';
import { carryOver } from '../src/engine/carry';
import { configure, connect, disconnect, orient, place, startDesign, type Design } from '../src/engine/design';
import type { Examples } from '../src/engine/examples';
import type { Level } from '../src/engine/level';
import { checkDesign, fits, gaps, refusal, unusedLines } from '../src/engine/wiring';
import { scenarios } from '../src/scenarios';
import template from '../src/scenarios/_template';
import { kit as truth } from '../src/scenarios/video-streaming/levels/numbers-disagree/kit';
import { kit as report } from '../src/scenarios/video-streaming/levels/morning-report/kit';

const examples = import.meta.glob<Examples>('../src/scenarios/*/levels/*/examples.ts', { eager: true, import: 'default' });
const ready = [...scenarios, template].flatMap((scenario) =>
  scenario.levels.flatMap((info, index) => (info.load ? [{ scenario: scenario.id, info, before: scenario.levels[index - 1] }] : [])),
);
const examplesOf = (scenario: string, level: string) => examples[`../src/scenarios/${scenario}/levels/${level}/examples.ts`];

describe.each(ready)('the lines of $scenario/$info.id', async ({ scenario, info, before }) => {
  const { kit, start }: Level = (await info.load!()).default;
  const { wins, fails } = examplesOf(scenario, info.id);

  test('can all be drawn', () => {
    expect(kit.ways?.length).toBeGreaterThan(0);
    for (const { from, to } of kit.ways!) {
      expect(kit.components, from).toHaveProperty(from);
      expect(kit.components, to).toHaveProperty(to);
      const both: Design = {
        parts: Object.fromEntries([from, to].map((kind) => [kind, { kind, position: { x: 0, y: 0 }, settings: kit.components[kind].defaults }])),
        connections: [],
      };
      expect(orient(kit, both, to, from), `${from} to ${to}`).toEqual({ from, to });
    }
  });

  test.each([...wins, ...(start ? [{ name: 'the ready-made design', design: start }] : [])])('are complete in: $name', ({ design }) => {
    expect(gaps(kit, design)).toEqual([]);
    expect(unusedLines(kit, design)).toEqual([]);
  });

  test('all have a use in the typical mistakes', () => {
    for (const { design } of fails) expect(unusedLines(kit, design)).toEqual([]);
  });

  test.runIf(before?.load && start)('are fine in a design from the level before', () => {
    for (const { design } of examplesOf(scenario, before.id).wins) {
      const carried = carryOver(kit, design);
      // Then the player gets the ready-made design.
      if (kit.check(carried).blocking) continue;
      expect(unusedLines(kit, carried)).toEqual([]);
      expect(gaps(kit, carried).map(({ text }) => text)).toEqual([]);
    }
  });
});

describe('a player who connects the batch job of level 8 to the wrong things', () => {
  const spot = { x: 0, y: 0 };
  const parts = ['database', 'lake', 'scheduler', 'job', 'warehouse'].reduce((next, kind) => place(report, next, kind, spot), startDesign(report));
  const board = configure(configure(parts, 'database', { type: 'relational' }), 'warehouse', { type: 'columnar' });
  const draw = (lines: [string, string][]) => lines.reduce((next, [from, to]) => connect(report, next, from, to), board);

  test('hears what the job needs, one thing at a time', () => {
    const needs = (lines: [string, string][]) => gaps(report, draw(lines)).filter(({ on }) => on === 'job').map(({ text }) => text);
    expect(needs([['stream', 'job']])).toEqual([
      'Distributed batch job needs a line from Data lake, for the events to add up.',
      'Distributed batch job needs a line to Report database.',
    ]);
    expect(needs([['stream', 'lake'], ['lake', 'job'], ['job', 'warehouse']])).toEqual(['Distributed batch job needs a line from Scheduler, for the signal to start.']);
  });

  test('hears that a line does nothing', () => {
    const complete = draw([['stream', 'lake'], ['lake', 'job'], ['scheduler', 'job'], ['job', 'warehouse']]);
    expect(checkDesign(report, complete)).toEqual({ blocking: false, fine: true, text: 'Everything is connected' });
    const extra = connect(report, complete, 'stream', 'job');
    expect(checkDesign(report, extra).text).toBe('The line from Event stream to Distributed batch job does nothing in this level.');
    expect(checkDesign(report, disconnect(report, extra, 'stream', 'job')).fine).toBe(true);
  });
});

describe('a player who draws a line that is refused', () => {
  const design = ['lake', 'scheduler', 'job', 'quality'].reduce((next, kind) => place(truth, next, kind, { x: 0, y: 0 }), startDesign(truth));

  test('hears that the live counts need no lines', () => {
    expect(refusal(truth, design, 'job', 'live')).toBe('Live counts needs no lines. It follows the event stream by itself.');
    expect(fits(truth, design, 'job', 'live')).toBe(false);
  });
  test('sees where the line can go', () => {
    expect(refusal(truth, design, 'job', 'quality')).toBeNull();
    expect(Object.keys(design.parts).filter((id) => fits(truth, design, 'job', id)).sort()).toEqual(['lake', 'quality', 'scheduler']);
  });
  test('can add more lines to a component that has some', () => {
    const lines = [['lake', 'job'], ['scheduler', 'job'], ['job', 'quality']] as const;
    const drawn = lines.reduce<Design>((next, [from, to]) => connect(truth, next, from, to), design);
    expect(drawn.connections).toHaveLength(3);
  });
});
