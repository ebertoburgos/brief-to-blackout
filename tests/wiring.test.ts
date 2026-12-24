import { beforeAll, describe, expect, test } from 'vitest';
import { carryOver } from '../src/engine/carry';
import { configure, connect, disconnect, orient, place, startDesign, type Design } from '../src/engine/design';
import type { Examples } from '../src/engine/examples';
import type { Level } from '../src/engine/level';
import { checkDesign, fits, gaps, hasEnd, refusal, unusedLines } from '../src/engine/wiring';
import { scenarios } from '../src/scenarios';
import template from '../src/scenarios/_template';
import { kit as truth } from '../src/scenarios/video-streaming/levels/numbers-disagree/kit';
import { kit as crowd } from '../src/scenarios/video-streaming/levels/first-crowd/kit';
import { kit as delivery } from '../src/scenarios/video-streaming/levels/back-to-the-app/kit';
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

  test('can all be seen, because both ends have a dot', () => {
    for (const { from, to } of kit.ways!) {
      const design: Design = {
        parts: Object.fromEntries([from, to].map((kind) => [kind, { kind, position: { x: 0, y: 0 }, settings: kit.components[kind].defaults }])),
        connections: [],
      };
      expect(hasEnd(kit, design, from, 'from'), `${from} to ${to}`).toBe(true);
      expect(hasEnd(kit, design, to, 'to'), `${from} to ${to}`).toBe(true);
    }
  });

  test('lead to “Everything is connected” in every good design', () => {
    for (const { design } of wins) expect(checkDesign(kit, design)).toEqual({ blocking: false, fine: true, text: 'Everything is connected' });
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

describe('“Everything is connected” does not appear', () => {
  const textOf = (level: string, change: (design: Design) => Design, win = 0) => {
    const { kit, design } = { kit: kits[level], design: examplesOf('video-streaming', level).wins[win].design };
    const check = checkDesign(kit, change(design));
    expect(check.fine).toBe(false);
    return check.text;
  };
  const without = (from: string, to: string) => (design: Design): Design => ({ ...design, connections: design.connections.filter((link) => link.from !== from || link.to !== to) });
  const extra = (from: string, to: string) => (design: Design): Design => ({ ...design, connections: [...design.connections, { from, to }] });
  const kits: Record<string, Level['kit']> = {};
  beforeAll(async () => {
    for (const { info } of ready) kits[info.id] ??= ((await info.load!()).default as Level).kit;
  });

  test('when a level opens with its main job still to do', async () => {
    for (const id of ['every-play-counts', 'morning-report', 'back-to-the-app', 'what-to-watch-next']) {
      const { kit, start } = (await ready.find(({ info }) => info.id === id)!.info.load!()).default as Level;
      expect(checkDesign(kit, start!).fine, id).toBe(false);
    }
  });
  test('when only some servers use the cache', () => {
    for (const level of ['first-crowd', 'uploads-open', 'going-global']) expect(textOf(level, without('app-2', 'cache'))).toBe('A server is not connected to your cache');
  });
  test('when finance cannot open the report', () => {
    expect(textOf('morning-report', without('viewers', 'warehouse'))).toBe('The finance team cannot open the report where the job writes it');
  });
  test('when something goes around a component', () => {
    expect(textOf('uploads-open', extra('viewers', 'app'), 1)).toBe('Some requests go around your API gateway');
    expect(textOf('numbers-disagree', extra('job', 'warehouse'))).toBe('Results can go around your data quality checks');
    expect(textOf('what-to-watch-next', extra('training', 'model'))).toBe('New models go around your model registry');
    expect(textOf('what-to-watch-next', without('features', 'model'))).toBe('Training and the model server do not both use your feature store');
  });
  test('when pages do not read what is copied', () => {
    expect(textOf('back-to-the-app', (design) => connect(delivery, disconnect(delivery, design, 'viewers', 'results'), 'viewers', 'warehouse'))).toBe(
      'Creator pages do not read what your publishing job copies',
    );
  });
});

describe('servers in level 2', () => {
  const spot = { x: 0, y: 0 };
  const servers = ['app', 'app', 'database', 'storage', 'cache'].reduce((next, kind) => place(crowd, next, kind, spot), startDesign(crowd));
  const draw = (lines: [string, string][]) => lines.reduce((next, [from, to]) => connect(crowd, next, from, to), configure(servers, 'database', { type: 'relational' }));

  test('without a balancer do not share requests, and the game says what is missing', () => {
    const stores: [string, string][] = ['app', 'app-2'].flatMap((id): [string, string][] => [[id, 'database'], [id, 'storage']]);
    expect(crowd.check(draw([['viewers', 'app'], ['viewers', 'app-2'], ...stores])).text).toContain('needs a load balancer');
  });
  test('all use a cache as soon as one of them does', () => {
    const design = draw([['viewers', 'balancer'], ['app', 'database']]);
    const balanced = [['viewers', 'balancer'], ['balancer', 'app'], ['balancer', 'app-2'], ['app', 'cache']].reduce((next, [from, to]) => connect(crowd, next, from, to), place(crowd, design, 'balancer', spot));
    expect(balanced.connections).toContainEqual({ from: 'app-2', to: 'cache' });
  });
});
