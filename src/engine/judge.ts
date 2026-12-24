import type { Design } from './design';
import type { LevelRules } from './level';
import { TICKS_PER_SECOND } from './run';

/** Runs the first design on its own. This decides which targets it met, whatever the player changed later. */
export function judgeTargets(level: LevelRules, design: Design): Record<string, boolean> {
  const run = level.createRun(design, level.trial);
  const broken: Record<string, number> = {};
  while (!run.finished) {
    run.step();
    // Losing something for good breaks its own target. Whatever follows from it is not counted again.
    if (run.tick % TICKS_PER_SECOND === 0 && run.failed.size === 0)
      for (const target of run.seconds.at(-1)!.breaches) broken[target] = (broken[target] ?? 0) + 1;
  }
  return Object.fromEntries(level.targets.map(({ id }) => [id, !run.failed.has(id) && (broken[id] ?? 0) <= 2]));
}
