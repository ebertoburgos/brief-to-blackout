import { expect, test } from 'vitest';
import examples from '../src/scenarios/video-streaming/levels/launch/examples';
import level from '../src/scenarios/video-streaming/levels/launch/level';
import { visibleEffects } from '../src/screens/play/readings';

test('a restart is named as the cause of its errors, and nothing else is blamed', () => {
  const run = level.createRun(examples.wins[0].design, level.plan('FIRST'));
  let failing = 0;
  while (run.time < 70) {
    run.step();
    if (run.time >= 40 && run.problems.some(({ kind }) => kind === 'restart')) run.act('restartNow');
    if (run.metrics.errorRate <= 0.01) continue;
    failing++;
    expect(run.notices.map(({ title }) => title).join()).toMatch(/restart/);
    expect(visibleEffects(level, run)).toEqual([]);
  }
  expect(failing).toBeGreaterThan(0);
});
test('every step that names a component names one of its level', async () => {
  const levels = import.meta.glob<{ default: typeof level }>('../src/scenarios/*/levels/*/level.ts', { eager: true });
  for (const { default: other } of Object.values(levels)) {
    for (const { on } of [...other.guide, ...other.toDo]) if (on) expect(Object.keys(other.kit.components)).toContain(on);
  }
});
