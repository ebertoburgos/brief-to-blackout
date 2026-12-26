import { CONNECTION_PRICE } from '../../../../components/connections';
import { databaseSizes } from '../../../../components/database';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { serverSizes, type Size } from '../../../../components/server';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { DRIVERS, get, kit, limits, LINES, PER_MACHINE, pushes, RIDERS, SERVERS, survivesLoss, type MapMetrics } from './kit';

const RIDES = 15;
/** Work for a server: one position update is 1. */
const RIDE_WORK = 20;
const ASK_SECONDS = { often: 2, seldom: 10 };
/** What a server does to put one position on a topic. */
const TOPIC_WORK = 0.3;
/** Thousands of phones that sign in again at the same moment. */
const RETURN_WORK = 25_000;
const ALL_TAXIS_WORK = 9000;
const STADIUM = { rides: 13, lines: 1.5 };
const MEETING = { rides: 5, lines: 1.15 };
const STANDING_STILL = 60;

/** Riders look at a map. Asking for news all the time is much more work than being told. */
export class MapRun extends IncidentRun<MapMetrics> {
  protected readonly complaintTexts = {
    map: '“My taxi has been standing at that corner for ten minutes.”',
    speed: '“It is still searching. I can see three taxis from here!”',
    errors: '“I press the button, and nothing happens.”',
    back: '“The map went white, and it never came back.”',
    private: '“I got out an hour ago, and I can still see where my driver is.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    lineServer: {
      on: 'connections',
      title: 'A connection server is about to stop',
      detail: () =>
        get(this.live, 'connections', 'back') === 'atOnce'
          ? 'Its memory is failing. Thousands of phones will lose their line, and all of them will call back in the same second.'
          : 'Its memory is failing. Thousands of phones will look for a line at the other machines, and there is not enough room.',
      seenBy: ['linesLoad', 'serverLoad', 'map'],
      warning: 16,
      exposed: () => !survivesLoss(this.live),
      answers: [{ action: 'letInSlowly', name: 'Let phones back in, a few hundred at a time', seconds: 8 }],
      changes: () => [
        ...setting(this.target, 'connections', { back: 'spread' }, 'Let each phone wait a different moment before it calls back'),
        ...addMachines(this.target, this.pending, 'connections', LINES, 'machines', CONNECTION_PRICE),
      ],
    },
    deadLines: {
      on: 'connections',
      title: 'Lines stay open to phones that are gone',
      detail: 'Riders went into the metro. Their phones never said goodbye, so your machines keep a line for each of them, and it gets full.',
      seenBy: ['linesLoad', 'map'],
      warning: 16,
      exposed: () => pushes(this.live) !== undefined && get(this.live, 'connections', 'silent') === 'never',
      answers: [{ action: 'closeSilent', name: 'Close every line that was silent for a minute', seconds: 6 }],
      changes: () => setting(this.target, 'connections', { silent: 'check' }, 'Keep asking phones if they are still there'),
    },
    stadium: {
      on: 'riders',
      title: 'The match is over, and 60,000 people want to go home',
      detail: 'All of them open the app at the stadium, look at the map and ask for a taxi.',
      seenBy: ['serverLoad', 'linesLoad', 'speed', 'errors'],
      warning: 18,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.linesLoad > 1,
      answers: [{ action: 'meetingPoints', name: 'Send riders to three meeting points, in groups', seconds: 8 }],
      changes: () => [
        ...addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
        ...addMachines(this.target, this.pending, 'connections', LINES, 'connection servers', CONNECTION_PRICE),
      ],
    },
    allTaxis: {
      on: 'app',
      title: 'Every phone now loads every taxi',
      detail: 'A developer released code that an AI assistant wrote. The map looks the same, but it asks for all 6,000 taxis in the city, and shows one.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 16,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 8 }],
    },
    jumps: {
      on: 'riders',
      title: 'Taxis jump back and forth on the map',
      detail: 'Positions reach the phone in the wrong order. An old one arrives last, and the taxi jumps back three streets.',
      seenBy: ['map'],
      warning: 14,
      answers: [{ action: 'numbered', name: 'Send the time with each position, and skip older ones', seconds: 6 }],
    },
    stalker: {
      on: 'riders',
      title: 'Riders can follow a driver after the ride',
      detail: 'Someone found out that the map keeps showing the taxi when the ride is over. They now know where that driver lives.',
      seenBy: ['map', 'linesLoad', 'errors', 'speed'],
      warning: 16,
      answers: [{ action: 'endsWithRide', name: 'Show a taxi only to its own rider, until the ride ends', seconds: 6 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): MapMetrics {
    const { live } = this;
    const busyness = Math.min(1, 0.5 + this.time / 60);
    const crowd = this.active('stadium') ? (this.striking('stadium') ? STADIUM : this.solved('stadium') ? MEETING : { rides: 1, lines: 1 }) : { rides: 1, lines: 1 };
    const riders = RIDERS * busyness * crowd.lines;
    const positions = DRIVERS / 4;
    const by = pushes(live);
    const machines = get<number>(live, 'connections', 'count');

    let work = positions + RIDES * busyness * crowd.rides * RIDE_WORK;
    if (by === 'topic') work += positions * TOPIC_WORK;
    // Without a topic, no server knows which machine has the rider, so it tells all of them.
    if (by === 'direct') work += positions * machines;
    if (!by) work += riders / ASK_SECONDS[get<'often' | 'seldom'>(live, 'app', 'ask')];
    if (this.striking('lineServer') && get(live, 'connections', 'back') === 'atOnce') work += RETURN_WORK;
    if (this.striking('allTaxis')) work += ALL_TAXIS_WORK;
    const serverLoad = work / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);

    let phones = by ? riders : 0;
    if (this.striking('deadLines')) phones += RIDERS * Math.min(2, this.strikingFor('deadLines') / 5 + 0.7);
    const lost = this.striking('lineServer') ? 1 : 0;
    const linesLoad = phones / ((machines - lost) * PER_MACHINE);
    const databaseLoad = (RIDES * busyness * crowd.rides * 2) / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    let mapDelay = by ? 1 : ASK_SECONDS[get<'often' | 'seldom'>(live, 'app', 'ask')];
    if (linesLoad > 1 || serverLoad >= 1) mapDelay = STANDING_STILL;
    else if (this.striking('jumps')) mapDelay += 14;

    return {
      requests: work,
      speedMs: Math.min(TIMEOUT_MS, 120 * slowdown(serverLoad) + 100 * slowdown(databaseLoad)),
      errorRate: 1 - served(serverLoad) * served(databaseLoad),
      mapDelay,
      serverLoad,
      linesLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, mapDelay } = this.metrics;
    return [
      mapDelay > limits.mapDelay && 'map',
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      this.striking('lineServer') && 'back',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return this.striking('stalker') ? [...breaches, 'private'] : breaches;
  }
}
