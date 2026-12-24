import type { Design } from './design';
import type { Run } from './run';

/** A design that the tests play, to check that the level is fair. */
export interface Example {
  name: string;
  design: Design;
  /** Makes a player for one run. The player is called after each step. */
  play?: () => (run: Run) => void;
}
/** Every level has an examples.ts next to it with these as its default export. */
export interface Examples {
  /** Good answers. At least two that differ, because a level with one solution is a riddle. */
  wins: Example[];
  /** Typical mistakes. */
  fails: Example[];
}

/** Applies every fix that is offered for these problems, a few seconds after each problem appears. */
export const answer = (...kinds: string[]) => (): ((run: Run) => void) => {
  const seen = new Map<string, number>();
  return (run) => {
    for (const { kind, fixes } of run.problems) {
      if (!kinds.includes(kind)) continue;
      const since = seen.get(kind) ?? run.time;
      seen.set(kind, since);
      const fix = fixes.find((item) => !item.wrong);
      if (!fix || fix.used || run.time < since + 5) continue;
      if (fix.action) run.act(fix.action);
      if (fix.change) run.request(fix.change(run.target));
    }
  };
};
