import { describe, expect, test } from 'vitest';
import type { DatabaseType } from '../src/components/catalog';
import { configure, connect, emptyDesign, hourlyCost, place, type Design } from '../src/design/design';
import { levelOne } from '../src/scenarios/video-streaming/levels/launch';
import { scoreRun } from '../src/scoring/score';
import { FIRST_RUN, levelOneScenario } from '../src/simulation/scenario';
import { Simulation } from '../src/simulation/simulation';

const at = { x: 0, y: 0 };
const server = connect(place(emptyDesign, 'app', at), 'viewers', 'app');
const withFiles = (design: Design) => connect(place(design, 'storage', at), 'app', 'storage');
const withDatabase = (design: Design, type: DatabaseType) =>
  connect(configure(place(design, 'database', at), 'database', { type }), 'app', 'database');
const watching = (design: Design) =>
  configure(place(design, 'monitoring', at), 'monitoring', { signals: ['memory', 'network', 'space', 'speed'] });
const good = (type: DatabaseType) => watching(withDatabase(withFiles(server), type));

type Play = (simulation: Simulation) => void;
function run(design: Design, play: Play = () => {}, code = FIRST_RUN) {
  const simulation = new Simulation(design, levelOneScenario(code));
  while (!simulation.finished) {
    simulation.step();
    play(simulation);
  }
  return { simulation, score: scoreRun(simulation, design, levelOne.budget, 0) };
}
/** Reacts to a visible warning a few seconds after it appears, the way a player would. */
const addSpaceWhenWarned = (): Play => {
  let seen: number | null = null;
  return (simulation) => {
    if (simulation.problems.some((problem) => problem.kind === 'fullDatabase')) seen ??= simulation.time;
    if (seen !== null && simulation.time > seen + 5 && simulation.target.settings.database.space === 10)
      simulation.request(configure(simulation.target, 'database', { space: 20 }));
  };
};
const codes = ['ABCDE', 'QWERT', 'ZZZ99', 'K3M7P', 'H2H2H', 'TR4FF'];

describe('good designs', () => {
  for (const type of ['relational', 'document'] as const) {
    test(`${type} with file storage earns three stars when warnings are answered`, () => {
      const { score } = run(good(type), addSpaceWhenWarned());
      expect(score.total).toBe(800);
      expect(score.stars).toBe(3);
    });
    test(`${type} also wins on replays`, () => {
      for (const code of codes) expect(run(good(type), addSpaceWhenWarned(), code).score.total).toBeGreaterThanOrEqual(700);
    });
  }

  test('fit the budget', () => {
    expect(hourlyCost(configure(good('relational'), 'database', { space: 20 }))).toBeLessThanOrEqual(levelOne.budget);
  });

  test('archiving in time also keeps the database from filling', () => {
    const { score } = run(good('relational'), (simulation) => {
      if (simulation.problems.some((problem) => problem.kind === 'fullDatabase') && simulation.canAct('archiveHistory'))
        simulation.act('archiveHistory');
    });
    expect(score.total).toBe(800);
  });
});

describe('weak designs lose for the right reason', () => {
  test('a good design that is never touched fails when the database fills up', () => {
    for (const code of [FIRST_RUN, ...codes]) {
      const { score, simulation } = run(good('relational'), undefined, code);
      expect(score.total).toBeLessThan(400);
      expect(simulation.moments.find((moment) => moment.kind === 'fullDatabase')?.outcome).toBe('missed');
    }
  });
  test('everything on one server loses data and fails', () => {
    const { score, simulation } = run(watching(server));
    expect(simulation.dataLost).toBe(true);
    expect(score.requirements).toMatchObject({ kept: false, search: false });
    expect(score.total).toBeLessThan(0);
  });
  test('a key-value database cannot serve support searches', () => {
    const { score } = run(good('keyValue'), addSpaceWhenWarned());
    expect(score.requirements).toEqual({ errors: true, speed: true, kept: true, search: false });
    expect(score.total).toBeLessThan(400);
  });
  test('videos in the database overload it', () => {
    const design = configure(withDatabase(server, 'relational'), 'app', { videos: 'database' });
    const { score } = run(design);
    expect(score.requirements.errors).toBe(false);
    expect(score.total).toBeLessThan(400);
  });
  test('videos on the server saturate its network when a film gets popular', () => {
    const { simulation } = run(withDatabase(server, 'relational'));
    expect(simulation.moments.find((moment) => moment.kind === 'popularVideo')?.outcome).toBe('missed');
  });
});

describe('the run', () => {
  test('is identical for the same design, actions and code', () => {
    const [first, second] = [1, 2].map(() => run(good('relational'), addSpaceWhenWarned(), 'SAME1').simulation.seconds);
    expect(first).toEqual(second);
  });
  test('shows no problems without monitoring, only late complaints', () => {
    const blind = withDatabase(withFiles(server), 'relational');
    let shown = 0;
    let firstBroken = 0;
    const { simulation } = run(blind, (current) => {
      shown += current.problems.length;
      if (!firstBroken && current.seconds.at(-1)?.breaches.length) firstBroken = current.time;
    });
    expect(shown).toBe(0);
    expect(simulation.complaints[0].at).toBeGreaterThanOrEqual(firstBroken + 14);
  });
  test('a complaint stays open while viewers suffer, and is solved after the fix', () => {
    const { simulation } = run(good('relational'), (running) => {
      if (running.time > 215 && running.target.settings.database.space === 10)
        running.request(configure(running.target, 'database', { space: 20 }));
    });
    const complaint = simulation.complaints.find(({ kind }) => kind === 'save')!;
    const recovered = simulation.seconds.findLastIndex((second) => second.breaches.includes('errors')) + 1;
    expect(complaint.at).toBeLessThan(recovered);
    expect(complaint.solvedAt).toBeGreaterThanOrEqual(recovered + 14);
  });

  test('a restart does not mark an unsolved complaint as solved', () => {
    const { simulation } = run(watching(server));
    const search = simulation.complaints.filter(({ kind }) => kind === 'search');
    expect(search).toHaveLength(1);
    expect(search[0].solvedAt).toBeNull();
  });

  test('the first hint is free, and the next ones cost points', () => {
    const { simulation } = run(good('relational'), addSpaceWhenWarned());
    const total = (hints: number) => scoreRun(simulation, good('relational'), levelOne.budget, hints).total;
    expect([total(0), total(1), total(3)]).toEqual([800, 800, 750]);
  });

  test('changes take time to come online', () => {
    const simulation = new Simulation(server, levelOneScenario(FIRST_RUN));
    const advance = (seconds: number) => {
      for (let tick = 0; tick < seconds * 10; tick++) simulation.step();
    };
    simulation.request(withFiles(server));
    advance(9);
    expect(simulation.live.settings.app.videos).toBe('disk');
    advance(2);
    expect(simulation.live.settings.app.videos).toBe('storage');
    expect(simulation.pending).toEqual([]);
  });
  test('moving data off the server after a restart counts as a late fix', () => {
    let done = false;
    const { simulation } = run(withFiles(server), (current) => {
      if (done || !current.dataLost) return;
      done = true;
      current.request(withDatabase(current.target, 'relational'));
    });
    expect(simulation.moments.find((moment) => moment.kind === 'restart')?.outcome).toBe('late');
  });
});
