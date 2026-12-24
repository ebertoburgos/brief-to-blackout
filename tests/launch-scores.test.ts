import { expect, test } from 'vitest';
import type { DatabaseType } from '../src/components/catalog';
import { configure, connect, emptyDesign, place, type Design } from '../src/design/design';
import { levelOne } from '../src/scenarios/video-streaming/levels/launch';
import { scoreRun } from '../src/scoring/score';
import { FIRST_RUN, levelOneScenario } from '../src/simulation/scenario';
import { Simulation } from '../src/simulation/simulation';

/**
 * The exact results of level 1. They only change on purpose, when the level itself is rebalanced.
 * Changing the structure of the code must leave every number as it is.
 */
const at = { x: 0, y: 0 };
const server = connect(place(emptyDesign, 'app', at), 'viewers', 'app');
const files = (design: Design) => connect(place(design, 'storage', at), 'app', 'storage');
const database = (design: Design, type: DatabaseType) =>
  connect(configure(place(design, 'database', at), 'database', { type }), 'app', 'database');
const watching = (design: Design) =>
  configure(place(design, 'monitoring', at), 'monitoring', { signals: ['memory', 'network', 'space', 'speed'] });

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
function repair(simulation: Simulation) {
  const { target, time } = simulation;
  if (time === 60 && !target.positions.storage) simulation.request(files(target));
  if (time === 100) simulation.act('limitQuality');
  if (time === 120) simulation.request(configure(target, 'app', { size: 'M' }));
  if (time === 165 && target.positions.database) simulation.request(configure(target, 'database', { space: 20 }));
  if (time === 190) simulation.act('archiveHistory');
}

test('level 1 gives exactly the same results as before', () => {
  const results = Object.entries(designs).flatMap(([name, design]) =>
    [FIRST_RUN, 'K3M7P', 'QWERT'].flatMap((code) =>
      [false, true].map((repaired) => {
        const simulation = new Simulation(design, levelOneScenario(code));
        while (!simulation.finished) {
          simulation.step();
          if (repaired) repair(simulation);
        }
        const score = scoreRun(simulation, design, levelOne.budget, 0);
        const moments = simulation.moments.map(({ kind, outcome, at: second }) => `${kind} ${outcome} ${second.toFixed(1)}`);
        const complaints = simulation.complaints.map(({ kind, at: from, solvedAt }) => `${kind} ${from}-${solvedAt ?? ''}`);
        const slowest = Math.max(...simulation.seconds.map((second) => second.metrics.speedMs)).toFixed(3);
        return [
          `${name}, ${code}${repaired ? ', repaired' : ''}: ${score.total} points`,
          `${score.brokenSeconds} s broken, $${simulation.averageCost.toFixed(4)}, ${slowest} ms`,
          [...moments, ...complaints].join(', '),
        ].join(' | ');
      }),
    ),
  );
  expect(results).toMatchSnapshot();
});
