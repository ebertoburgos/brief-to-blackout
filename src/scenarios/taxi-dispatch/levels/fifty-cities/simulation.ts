import { preparedAnswer } from '../../../../components/attacks';
import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { serverSizes, type Size } from '../../../../components/server';
import { setting } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { cityFirst, get, isNear, kit, limits, PER_INDEX, POSITIONS, SERVERS, standsApart, type CitiesMetrics } from './kit';

const RIDES = 200;
const WORK = { ride: 20, position: 0.25 };
/** What one search asks from a machine of the index. */
const SEARCH = 50;
/** The largest city has this share of all taxis. */
const LARGEST = 0.3;
/** Finding a driver takes five messages between the phone and the server. */
const TRAVEL_MS = { far: 900, near: 100 };
const AIRPORT_WORK = 11_000;

/** The same service in fifty cities. The total has room, and one place can still be full. */
export class CitiesRun extends IncidentRun<CitiesMetrics> {
  protected readonly complaintTexts = {
    speed: '“It takes longer to find a taxi than to walk home.”',
    errors: '“No taxis, it says. I am looking at six of them.”',
    near: '“There was a taxi across the street. You sent me one from the other side of town.”',
    apart: '“There is a storm in Madrid. Why can I not get a taxi in Osaka?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    airport: {
      on: 'index',
      title: 'One small area gets thousands of taxis',
      detail: 'A storm has closed an airport. Everybody there wants a taxi, every driver in town goes there, and one machine has all of them.',
      seenBy: ['indexLoad', 'speed', 'errors'],
      warning: 16,
      exposed: () => get(this.live, 'index', 'split') !== 'driver',
      hurts: () => this.metrics.indexLoad >= 0.95,
      detour: { name: 'Add machines to the location index', seconds: 18, result: 'They took over other areas. This one is as full as before.' },
      answers: [{ action: 'splitArea', name: 'Divide this area into much smaller ones', seconds: 8 }],
    },
    indexStop: {
      on: 'index',
      title: 'A machine of the location index is failing',
      detail: 'It keeps its positions in memory, so they go with it. In a part of your cities, it will look as if there are no taxis at all.',
      seenBy: ['errors', 'indexLoad'],
      warning: 10,
      exposed: () => get(this.live, 'index', 'copy') === 'none',
      detour: { name: 'Bring positions back from a backup', seconds: 15, result: 'They are an hour old. None of these taxis is still there.' },
      answers: [{ action: 'askAgain', name: 'Start an empty machine, and let the phones fill it', seconds: 8 }],
    },
    release: {
      on: 'app',
      title: 'Taxis seem to be much closer than they are',
      detail: () =>
        `An AI assistant rewrote how distance is worked out, and nobody checked it. It mixes up miles and kilometres.${cityFirst(this.live) ? ' So far, only one small city has it.' : ''}`,
      seenBy: ['errors', 'speed'],
      warning: () => (cityFirst(this.live) ? 22 : 6),
      answers: [preparedAnswer('goBack', () => has(this.live, 'releases'), ['Go back to the version before the release', 6], ['Find the mistake, and repair it by hand', 32])],
    },
    border: {
      on: 'index',
      title: 'Riders near a border find nobody',
      detail: 'Half of the riders by the river see no taxi, although five are waiting on the other side of the street. That street is where two parts of your index meet.',
      seenBy: ['errors', 'speed'],
      exposed: () => get(this.live, 'index', 'split') !== 'driver' && get(this.live, 'index', 'edges') === 'own',
      answers: [],
      changes: () => setting(this.target, 'index', { edges: 'near' }, 'Also look in the parts next to it'),
    },
    carnival: {
      on: 'riders',
      title: 'Carnival has started',
      detail: 'Three cities are dancing in the streets. In 18 seconds, you will get three times as many requests as usual.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 18,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.indexLoad >= 0.95,
      answers: [{ action: 'fewerUpdates', name: 'Ask phones for a position every 8 seconds instead of 4', seconds: 5, price: 'and taxis move less smoothly' }],
      changes: () => addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
    },
    centre: {
      on: 'app',
      title: 'A data centre is losing its power',
      detail: () =>
        isNear(this.live) ? 'The one in Asia runs on batteries now. They last for a few seconds more.' : 'It is the only one you have. It runs on batteries now, for a few seconds more.',
      seenBy: ['errors', 'serverLoad', 'speed'],
      warning: 16,
      answers: [preparedAnswer('moveCities', () => isNear(this.live), ['Send its cities to the other two data centres', 7], ['Rent servers somewhere else, and set up everything again', 45])],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): CitiesMetrics {
    const { live } = this;
    const busyness = Math.min(1, 0.5 + this.time / 60);
    const positions = (POSITIONS * busyness) / (this.solved('carnival') ? 2 : 1);
    const carnival = this.event('carnival');
    const crowded = carnival && this.time >= carnival.at + 18 && this.time < carnival.at + 80;
    const rides = RIDES * busyness * (crowded ? 3 : 1);
    const serverLoad = (positions * WORK.position + rides * WORK.ride) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);

    const machines = get<number>(live, 'index', 'count');
    const split = get<'driver' | 'city' | 'area'>(live, 'index', 'split');
    const near = get(live, 'index', 'edges') === 'near' && split !== 'driver';
    const searches = rides * SEARCH * (near ? 1.3 : 1);
    // Taxis that are divided by driver can be anywhere, so every search has to ask every machine.
    let busiest = split === 'driver' ? positions / machines + searches : (positions + searches) * Math.max(1 / machines, split === 'city' ? LARGEST : 0);
    if (this.striking('airport')) busiest += AIRPORT_WORK;
    const indexLoad = busiest / PER_INDEX;

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const databaseLoad = (rides * 3 * type.writeCost + rides * type.readCost + 5 * type.searchCost) / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    let lost = 0;
    if (this.striking('indexStop')) lost = split === 'driver' ? 0.15 : 1 / machines;
    if (this.striking('release')) lost = Math.max(lost, 0.25);
    if (this.striking('border')) lost = Math.max(lost, 0.06);
    if (this.striking('centre')) lost = isNear(live) ? 0.33 : 1;
    const travel = isNear(live) ? TRAVEL_MS.near : TRAVEL_MS.far;
    return {
      requests: positions + rides,
      speedMs: Math.min(TIMEOUT_MS, travel + 100 * slowdown(serverLoad) + 80 * slowdown(indexLoad) + 60 * slowdown(databaseLoad)),
      errorRate: 1 - (1 - lost) * served(serverLoad) * served(indexLoad) * served(databaseLoad),
      serverLoad,
      indexLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate } = this.metrics;
    // Every minute, somebody stands at a border, and something goes wrong in one of fifty cities.
    const looksAround = get(this.live, 'index', 'split') === 'driver' || get(this.live, 'index', 'edges') === 'near';
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      this.time > 15 && this.time < 25 && !looksAround && 'near',
      this.time > 15 && this.time < 25 && !standsApart(this.live) && 'apart',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
