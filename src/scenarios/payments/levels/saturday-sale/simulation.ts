import { addMachines } from '../../../../components/server-group';
import { serverSizes } from '../../../../components/server';
import { WORKER_PRICE } from '../../../../components/workers';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { databaseLoad, GIVE_UP_MS, HOLDS } from '../../company';
import { get, JOBS, keepsFailed, kit, later, limits, PAYMENTS, PER_WORKER, queues, SERVERS, WORKERS, type SaleMetrics } from './kit';

const APPROVAL_MS = 2000;
/** Collecting the money and sending a receipt, if the shopper waits for them. */
const REST_MS = 1900;
/** What it takes when the card company is slow, and when new code does more than it should. */
const SLOW_MS = 6000;
const RELEASE_MS = 2500;
const OLD_APPROVALS = 250;
const OFFERS = 400;
const LONGEST = 1200;

/** Nothing here needs much power. The servers are full of payments that only wait. */
export class SaleRun extends IncidentRun<SaleMetrics> {
  /** Jobs that wait for a worker. */
  private waiting = 0;

  protected readonly complaintTexts = {
    speed: '“I pressed Pay a while ago. Are the shoes mine now?”',
    errors: '“Payment failed. And now they are sold out!”',
    collected: '“We sent 300 pairs of shoes, and nobody paid us for them.”',
    receipt: '“No email. I had better buy them again.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    slowCards: {
      on: 'cards',
      title: 'The card company needs 8 seconds for each answer',
      detail: 'Everybody shops today, everywhere. Your servers wait with every payment, and soon there is no room for a new one.',
      seenBy: ['speed', 'openLoad', 'errors'],
      warning: 12,
      exposed: () => get(this.live, 'app', 'limit') === 'wait',
      detour: { name: 'Get a larger database', seconds: 12, result: 'The database had nothing to do before, and now it has even less.' },
      answers: [{ action: 'promiseEmail', name: 'Let shoppers go after 2 seconds, and confirm by email', seconds: 9 }],
      changes: () => setting(this.target, 'app', { limit: 'short' }, 'Wait 2.5 seconds at most, and ask again later'),
    },
    release: {
      on: 'app',
      title: 'Each payment suddenly takes 3 seconds longer',
      detail: 'An AI assistant added a picture of the shoes to the receipt. Its code draws the picture while the shopper waits, although nobody looks at it before the email arrives.',
      seenBy: ['speed', 'openLoad', 'errors'],
      warning: 15,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 6 }],
    },
    poison: {
      on: 'workers',
      title: 'One payment stops every worker that takes it',
      detail: 'A shopper has an emoji in their name, and your code cannot handle it. The job goes back to the queue each time, and the next worker takes it.',
      seenBy: ['delay', 'workerLoad'],
      warning: 8,
      exposed: () => queues(this.live) && get(this.live, 'queue', 'tries') === 'forever',
      detour: { name: 'Restart the workers', seconds: 10, result: 'They are back, and the first one has just taken that payment again.' },
      answers: [{ action: 'takeOut', name: 'Find that payment, and take it out of the queue', seconds: 14 }],
      changes: () => setting(this.target, 'queue', { tries: 'three' }, 'Give up on a job after 3 tries'),
    },
    serverDown: {
      on: 'app',
      title: 'One of your servers has failed',
      detail: 'The load balancer skips it, so the others have to hold its payments as well.',
      seenBy: ['openLoad', 'speed', 'errors'],
      hurts: () => this.metrics.openLoad >= 0.95,
      answers: [{ action: 'replaceServer', name: 'Start another server in its place', seconds: 15 }],
      changes: () => addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
    },
    workerStops: {
      on: 'queue',
      title: 'Workers stop, and their payments are gone',
      detail: 'Half of your workers were replaced overnight. What they were doing had already left the queue, so nobody collects that money.',
      seenBy: ['lost', 'workerLoad'],
      warning: 10,
      exposed: () => queues(this.live) && get(this.live, 'queue', 'remove') === 'taken',
      answers: [{ action: 'findOpen', name: 'Look for approved payments that were not collected, and queue them again', seconds: 13 }],
      changes: () => setting(this.target, 'queue', { remove: 'finished' }, 'Remove a job only when it is finished'),
    },
    offers: {
      on: 'queue',
      title: 'Half a million offers wait in front of the receipts',
      detail: 'Marketing used your queue to send everybody a coupon. Receipts and payments stand in line behind them.',
      seenBy: ['delay', 'workerLoad'],
      warning: 8,
      exposed: () => queues(this.live) && get(this.live, 'queue', 'order') === 'arrival',
      answers: [{ action: 'pauseOffers', name: 'Take the offers out, and send them tonight', seconds: 10 }],
      changes: () => setting(this.target, 'queue', { order: 'fair' }, 'Let collecting, receipts and offers take turns'),
    },
    expiring: {
      on: 'workers',
      title: 'Thousands of approvals expire tonight',
      detail: 'A shop forgot to say that its orders were sent. Now it wants to collect everything at once, before the card company lets go of the money.',
      seenBy: ['delay', 'workerLoad'],
      warning: 10,
      exposed: () => queues(this.live),
      hurts: () => this.metrics.delay > limits.delay,
      answers: [{ action: 'oldestFirst', name: 'Collect what expires first, and the rest during the night', seconds: 9 }],
      changes: () => addMachines(this.target, this.pending, 'workers', WORKERS, 'machines', WORKER_PRICE),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get busy() {
    return Math.min(0.92, 0.5 + this.time / 60);
  }
  private get jobs() {
    if (!queues(this.live)) return 0;
    return PAYMENTS * JOBS * this.busy + (this.striking('expiring') ? OLD_APPROVALS : 0) + (this.striking('offers') ? OFFERS : 0);
  }
  private get room() {
    return get<number>(this.live, 'workers', 'count') * PER_WORKER;
  }

  protected advance() {
    this.waiting = queues(this.live) ? Math.max(0, this.waiting + (this.jobs - (this.striking('poison') ? 0 : this.room)) / TICKS_PER_SECOND) : 0;
    // What is not urgent goes to another line, so it no longer holds up the rest.
    if (this.solved('offers') || this.solved('expiring')) this.waiting = Math.min(this.waiting, this.room * 20);
  }

  protected measure(): SaleMetrics {
    const { live } = this;
    const payMs = APPROVAL_MS + (later(live) ? 0 : REST_MS) + (this.striking('slowCards') ? SLOW_MS : 0) + (this.striking('release') ? RELEASE_MS : 0);
    const arriving = PAYMENTS * this.busy;
    const servers = get<number>(live, 'app', 'count') - (this.striking('serverDown') ? 1 : 0);
    const openLoad = (arriving * payMs) / 1000 / (Math.max(1, servers) * HOLDS);
    const full = databaseLoad(kit, live, 'database', { reads: 2.5 * arriving, writes: arriving, searches: 10 * this.busy });
    const { room } = this;
    return {
      requests: arriving,
      speedMs: Math.min(GIVE_UP_MS, payMs + 40 * slowdown(openLoad) + 60 * slowdown(full)),
      errorRate: 1 - served(openLoad) * served(full),
      openLoad,
      lost: later(live) && !queues(live) ? arriving * 60 : this.striking('workerStops') ? 40 : !later(live) || keepsFailed(live) ? 0 : 1,
      delay: Math.min(LONGEST, 3 + this.waiting / room + 3 * this.strikingFor('poison')),
      workerLoad: Math.max(this.waiting > 0 ? 1 : 0, this.jobs / room),
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, lost, delay } = this.metrics;
    // Without a place for failed jobs, one payment disappears at the start.
    const gone = lost > 1 || (lost > 0 && this.time > 20 && this.time < 30);
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      gone && 'collected',
      delay > limits.delay && 'receipt',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
