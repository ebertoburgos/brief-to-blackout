import { describe, expect, test } from 'vitest';
import { configure, connect, hourlyCost, place, remove, type Design } from '../src/engine/design';
import type { Level } from '../src/engine/level';
import { FIRST_RUN } from '../src/engine/plan';
import { TICKS_PER_SECOND, type Run } from '../src/engine/run';
import taxi from '../src/scenarios/taxi-dispatch/levels/first-rides/level';
import rides from '../src/scenarios/taxi-dispatch/levels/first-rides/examples';
import launch from '../src/scenarios/video-streaming/levels/launch/level';
import videos from '../src/scenarios/video-streaming/levels/launch/examples';
import badDay from '../src/scenarios/video-streaming/levels/bad-day/level';

const wait = (run: Run, seconds: number) => {
  for (let tick = 0; tick < seconds * TICKS_PER_SECOND; tick++) run.step();
};

describe('a server that is replaced during a run', () => {
  const cases: [string, Level, Design][] = [
    ['video level 1', launch, videos.wins[0].design],
    ['taxi level 1', taxi, rides.wins[0].design],
  ];
  test.each(cases)('ends up with the settings that the player sees, in %s', (_, level, first) => {
    const run = level.createRun(first, level.plan(FIRST_RUN));
    let design = remove(level.kit, first, 'app');
    run.request(design);
    wait(run, 5);
    design = place(level.kit, design, 'app', { x: 0, y: 0 });
    for (const { from, to } of first.connections) design = connect(level.kit, design, from, to);
    run.request(design);
    wait(run, 25);
    expect(run.pending).toEqual([]);
    expect(run.live.parts.app.settings).toEqual(design.parts.app.settings);
  });
});

test('a third machine costs nothing without a second database', () => {
  const { kit, start } = badDay;
  const guarded = configure(start, 'database', { copy: 'other', failover: 'majority' });
  expect(hourlyCost(kit, guarded)).toBeGreaterThan(hourlyCost(kit, start));
  expect(hourlyCost(kit, configure(guarded, 'database', { copy: 'none' }))).toBe(hourlyCost(kit, start));
});
