import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import type { Size } from '../../../../components/server';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { coordinates, get, kit, limits, paysBy, remembers, STEPS, TRIPS, undoes, type TripMetrics } from './kit';

const POSITIONS = 2000;
/** Work for a server: one position update is 1. */
const STEP_WORK = 4;
/** Servers that wait for another company cannot do anything else meanwhile. */
const WAITING_WORK = 1500;
/** A coordinator saves several steps of a trip in one go. */
const TOGETHER = 0.5;

/** A trip is eight steps in a row. Between any two of them, something can stop. */
export class TripRun extends IncidentRun<TripMetrics> {
  protected readonly complaintTexts = {
    speed: '“I tap, and nothing happens. So I tap again.”',
    stuck: '“It says that a driver is on the way. It has said so for twenty minutes.”',
    paid: '“I took one taxi, and I paid for it twice.”',
    alive: '“I am sitting in the taxi, and the app asks where I want to go.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    bankDown: {
      on: 'bank',
      title: 'The payment company does not answer',
      detail: () =>
        paysBy(this.live) === 'queue'
          ? 'Your payments wait in the queue. But a trip only ends when it is paid, so riders and drivers will soon be stuck.'
          : 'Your servers call it for each trip, and wait. Soon, every server will only be waiting.',
      seenBy: ['stuck', 'payments', 'speed'],
      warning: () => (paysBy(this.live) === 'queue' ? 22 : 8),
      exposed: () => paysBy(this.live) !== undefined,
      detour: { name: 'Call them more often', seconds: 12, result: 'They are still down, and now they also block your calls.' },
      answers: [{ action: 'payLater', name: 'End the trips now, and collect the money later', seconds: 8 }],
    },
    silentDriver: {
      on: 'drivers',
      title: 'Drivers do not answer their offers',
      detail: 'It is dinner time. Drivers have left their phones in the car, and riders wait for an answer that will not come.',
      seenBy: ['stuck'],
      warning: 10,
      exposed: () => get(this.live, 'app', 'offer') === 'wait',
      answers: [],
      changes: () => setting(this.target, 'app', { offer: 'limit' }, 'Give them 15 seconds, then ask the next driver'),
    },
    release: {
      on: 'app',
      title: 'Riders pay again each time they open their receipt',
      detail: 'An AI assistant wrote a new page for receipts. It looks right, and nobody noticed that it also starts the payment again.',
      seenBy: ['payments'],
      warning: 15,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 7 }],
    },
    doubleTap: {
      on: 'riders',
      title: 'Two taxis come for one rider',
      detail: 'The connection is bad at the station. Riders tap, see nothing, and tap again. Your servers take each tap for a new trip.',
      seenBy: ['stuck', 'speed'],
      warning: 8,
      exposed: () => get(this.live, 'app', 'taps') === 'each',
      answers: [],
      changes: () => setting(this.target, 'app', { taps: 'once' }, 'Let the phone send one number for each trip'),
    },
    restart: {
      on: 'app',
      title: 'A server restarted, and forgot 300 trips',
      detail: 'People are sitting in taxis, and your system knows nothing about them. Nobody can end these trips, and nobody can pay for them.',
      seenBy: ['stuck', 'payments'],
      exposed: () => !remembers(this.live),
      answers: [{ action: 'askPhones', name: 'Put the trips together again from what the phones know', seconds: 18 }],
      changes: () => setting(this.target, 'app', { trip: 'database' }, 'Save each step in the database, from now on'),
    },
    halfway: {
      on: 'drivers',
      title: 'Drivers cancel, and riders have paid already',
      detail: 'The payment was made before the driver cancelled. The trip is over, and nothing brings the money back.',
      seenBy: ['payments'],
      warning: 16,
      exposed: () => !undoes(this.live),
      answers: [{ action: 'refund', name: 'Find cancelled trips that were paid, and return the money', seconds: 9 }],
      changes: () => setting(this.target, 'coordinator', { stuck: 'undo' }, 'Let the coordinator undo the steps of a trip that cannot finish'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): TripMetrics {
    const { live } = this;
    const busyness = Math.min(1, 0.5 + this.time / 60);
    const steps = TRIPS * STEPS * busyness * (this.striking('doubleTap') ? 1.3 : 1);
    const pays = paysBy(live);
    let work = POSITIONS * busyness + steps * STEP_WORK;
    if (pays === 'servers') work += WAITING_WORK * (this.striking('bankDown') ? 8 : 1);
    const serverLoad = work / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    // Without a place for each step, only the finished trip is saved.
    const saved = coordinates(live) ? steps * TOGETHER : get(live, 'app', 'trip') === 'database' ? steps : TRIPS;
    const databaseLoad =
      (saved * type.writeCost + TRIPS * type.readCost + 3 * type.searchCost) / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    let stuck = get(live, 'app', 'offer') === 'wait' ? 0.03 : 0;
    if (this.striking('silentDriver')) stuck += 0.15;
    if (this.striking('bankDown')) stuck += 0.2;
    if (this.striking('doubleTap')) stuck += 0.06;
    if (this.striking('restart')) stuck += 0.05;

    let wrongPayments = 0;
    if (!pays) wrongPayments = TRIPS * 60;
    if (pays === 'servers') wrongPayments += 6;
    if (pays === 'queue' && get(live, 'queue', 'remove') === 'taken') wrongPayments += 2;
    if (pays === 'queue' && get(live, 'partner', 'id') === 'none') wrongPayments += 4;
    if (this.striking('bankDown') && pays === 'queue' && get(live, 'partner', 'retry') === 'again') wrongPayments += 20;
    if (this.striking('release')) wrongPayments += 90;
    if (this.striking('halfway')) wrongPayments += 25;
    if (this.striking('restart')) wrongPayments += 30;

    return {
      requests: work,
      speedMs: Math.min(TIMEOUT_MS, 80 * slowdown(serverLoad) + 60 * slowdown(databaseLoad)),
      errorRate: 1 - (1 - stuck) * served(serverLoad) * served(databaseLoad),
      wrongPayments,
      serverLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, wrongPayments } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'stuck',
      wrongPayments > 1 && 'paid',
      // Servers restart for each update, so this happens on every normal day.
      this.time > 12 && this.time < 22 && !remembers(this.live) && 'alive',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
