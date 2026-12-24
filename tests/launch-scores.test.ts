import { expect, test } from 'vitest';
import type { DatabaseType } from '../src/components/database';
import { configure, connect, place, startDesign, type Design } from '../src/engine/design';
import { FIRST_RUN } from '../src/engine/plan';
import type { Run } from '../src/engine/run';
import { scoreRun } from '../src/engine/score';
import launch from '../src/scenarios/video-streaming/levels/launch/level';

const { kit } = launch;

/**
 * The exact results of level 1. They only change on purpose, when the level itself is rebalanced.
 * Changing the structure of the code must leave every number as it is.
 */
const at = { x: 0, y: 0 };
const server = connect(kit, place(kit, startDesign(kit), 'app', at), 'viewers', 'app');
const files = (design: Design) => connect(kit, place(kit, design, 'storage', at), 'app', 'storage');
const database = (design: Design, type: DatabaseType) =>
  connect(kit, configure(place(kit, design, 'database', at), 'database', { type }), 'app', 'database');
const watching = (design: Design) =>
  configure(place(kit, design, 'monitoring', at), 'monitoring', { signals: ['memory', 'network', 'space', 'speed'] });

const designs: Record<string, Design> = {
  'server only': server,
  'files only': files(server),
  relational: watching(database(files(server), 'relational')),
  document: watching(database(files(server), 'document')),
  'key-value': watching(database(files(server), 'keyValue')),
  'videos in the database': watching(configure(database(server, 'relational'), 'app', { videos: 'database' })),
  'videos on the server': watching(database(server, 'relational')),
};

/** Repairs the design at fixed times, so that changes during a run are covered too. */
function repair(run: Run) {
  const { target, time } = run;
  if (time === 60 && !target.parts.storage) run.request(files(target));
  if (time === 100) run.act('limitQuality');
  if (time === 120) run.request(configure(target, 'app', { size: 'M' }));
  if (time === 165 && target.parts.database) run.request(configure(target, 'database', { space: 20 }));
  if (time === 190) run.act('archiveHistory');
}

test('level 1 gives exactly the same results as before', () => {
  const results = Object.entries(designs).flatMap(([name, design]) =>
    [FIRST_RUN, 'K3M7P', 'QWERT'].flatMap((code) =>
      [false, true].map((repaired) => {
        const run = launch.createRun(design, launch.plan(code));
        while (!run.finished) {
          run.step();
          if (repaired) repair(run);
        }
        const score = scoreRun(launch, run, design, 0);
        const moments = run.moments.map(({ kind, outcome, at: second }) => `${kind} ${outcome} ${second.toFixed(1)}`);
        const complaints = run.complaints.map(({ kind, at: from, solvedAt }) => `${kind} ${from}-${solvedAt ?? ''}`);
        const slowest = Math.max(...run.seconds.map((second) => second.metrics.speedMs)).toFixed(3);
        return [
          `${name}, ${code}${repaired ? ', repaired' : ''}: ${score.total} points`,
          `${score.brokenSeconds} s broken, $${run.averageCost.toFixed(4)}, ${slowest} ms`,
          [...moments, ...complaints].join(', '),
        ].join(' | ');
      }),
    ),
  );
  expect(results).toMatchSnapshot();
});
