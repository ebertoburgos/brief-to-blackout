import { describe, expect, test } from 'vitest';
import { remove } from '../src/engine/design';
import type { Examples } from '../src/engine/examples';
import type { Level } from '../src/engine/level';
import { FIRST_RUN } from '../src/engine/plan';
import { scenarios } from '../src/scenarios';

const examples = import.meta.glob<Examples>('../src/scenarios/*/levels/*/examples.ts', { eager: true, import: 'default' });
const ready = scenarios.flatMap((scenario) => scenario.levels.filter((info) => info.load).map((info) => ({ scenario, info })));

describe.each(ready)('$scenario.id/$info.id', async ({ scenario, info }) => {
  const level: Level = (await info.load!()).default;
  const { design } = examples[`../src/scenarios/${scenario.id}/levels/${info.id}/examples.ts`].wins[0];

  test('goes on when the player removes a part during a run', () => {
    for (const [id, { kind }] of Object.entries(design.parts)) {
      if (level.kit.components[kind].fixed) continue;
      const run = level.createRun(design, level.plan(FIRST_RUN));
      while (run.time < 5) run.step();
      run.request(remove(level.kit, design, id));
      while (!run.finished) {
        run.step();
        // The board and the problem cards read all of this many times a second.
        for (const { fixes } of run.problems) expect(fixes).toBeDefined();
        level.hint(run.target, run);
      }
    }
  });
});
