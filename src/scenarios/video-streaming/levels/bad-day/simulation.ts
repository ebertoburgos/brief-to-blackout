import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { serverSizes, type Size } from '../../../../components/server';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { addMachines, SERVER_REQUESTS, setting } from '../../site';
import {
  canGoBack,
  get,
  hasBackups,
  kit,
  limits,
  PEAK_REQUESTS,
  queuesPayments,
  releases,
  SERVERS,
  usesCache,
  type BadDayMetrics,
} from './kit';

const CACHE_HITS = 0.95;
const PAGE_SHARE = 0.7;
const ORDERS_PER_MINUTE = 600;
const RESTORE_SECONDS = 40;
/** Without a second zone at full strength, the next failure is only a matter of time. */
const NEXT_FAILURE = 45;
/** A release that starts with a few users stays small for this long. */
const FEW_SECONDS = 25;

/** Machines fail, messages repeat, and people release mistakes. The traffic itself is the same all day. */
export class BadDayRun extends IncidentRun<BadDayMetrics> {
  private zoneFixedAt: number | null = null;

  protected readonly complaintTexts = {
    errors: '“Is the whole site down, or is it only me?”',
    speed: '“Pages take forever today.”',
    payments: '“I paid twice for one month, and my friend paid and got nothing.”',
    restore: '“Your support team says my account from yesterday is gone for good.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    zone: {
      on: 'app',
      title: 'A whole zone lost its power',
      detail: () =>
        this.exposedDatabase()
          ? 'Every machine in that zone is gone, and your database was there.'
          : 'Every machine in that zone is gone. What is left has no spare anymore.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      // Switching over takes a moment, even when everything is prepared.
      hurts: () => this.strikingFor('zone') > 3 && (this.metrics.errorRate > limits.errorRate || this.metrics.speedMs > limits.speedMs),
      detour: { name: 'Wait for the power to come back', seconds: 15, result: 'The power company says that it takes until tonight.' },
      answers: [this.replaceZone()],
      changes: () => addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
    },
    twice: {
      on: 'worker',
      title: 'Customers are charged twice',
      detail: 'A worker charged a customer, and stopped before it could say so. The message was sent again.',
      seenBy: ['payments'],
      exposed: () => !queuesPayments(this.live) || get(this.live, 'worker', 'repeats') === 'charge',
      detour: { name: 'Ask customers to pay back what they got twice', seconds: 12, result: 'New payments still go out twice.' },
      answers: [],
      changes: () => setting(this.target, 'worker', { repeats: 'skip' }, 'Notice the order number, and skip repeats'),
    },
    flood: {
      on: 'database',
      title: 'A new release floods the database',
      detail: () =>
        `A developer released code that an AI assistant wrote, without reading it closely. It asks the database about every video one by one.${
          releases(this.live, 'rollout') === 'few' ? ' So far, only 5% of users have it.' : ''
        }`,
      seenBy: ['databaseLoad', 'speed', 'errors'],
      warning: 15,
      exposed: () => releases(this.live, 'checks') !== 'tests',
      hurts: () => this.metrics.databaseLoad >= 0.95,
      detour: { name: 'Move to a faster database', seconds: 15, result: 'The new code asks for even more, and fills that one too.' },
      answers: [this.goBack('oldRelease')],
    },
    lostMessage: {
      on: 'app',
      title: 'Orders are saved, but nobody is charged',
      warning: 15,
      detail: 'Some servers stopped between saving an order and sending its payment message. Nothing remembers that a message is missing.',
      seenBy: ['payments'],
      exposed: () => get(this.live, 'app', 'orders') === 'after',
      detour: { name: 'Restart the payment workers', seconds: 12, result: 'They are fine. They never got these messages.' },
      answers: [{ action: 'sendMissing', name: 'Find orders without a payment, and send them again', seconds: 8 }],
      changes: () => setting(this.target, 'app', { orders: 'together' }, 'Save order and message together, and send from there'),
    },
    slowServer: {
      on: 'app',
      title: 'One server is slow, but not dead',
      detail: 'It is switched on, so it still gets its share of the requests. Hardly any of them get an answer.',
      seenBy: ['errors', 'speed'],
      exposed: () => get(this.live, 'app', 'check') === 'on',
      detour: { name: 'Add more servers', seconds: 12, result: 'The slow one still gets its share of the requests.' },
      answers: [{ action: 'removeServer', name: 'Replace the slow server', seconds: 6 }],
      changes: () => setting(this.target, 'app', { check: 'answers' }, 'Skip servers that do not answer within a second'),
    },
    twoLeaders: {
      on: 'database',
      title: 'Two databases both think they are in charge',
      detail: 'The line between the zones was cut for a moment. The second database heard nothing and took over, while the first one kept going.',
      seenBy: ['payments'],
      exposed: () => get(this.live, 'database', 'copy') !== 'none' && get(this.live, 'database', 'failover') === 'auto',
      detour: { name: 'Restart both databases', seconds: 14, result: 'They come back, and both still think they are in charge.' },
      answers: [{ action: 'stopOne', name: 'Stop one of them, and copy its orders by hand', seconds: 10 }],
      changes: () => setting(this.target, 'database', { failover: 'majority' }, 'Let a third machine decide who is in charge', '$0.60 more per hour'),
    },
    deleted: {
      on: 'database',
      title: 'A new release deletes accounts',
      detail: 'A developer released a clean-up script from an AI assistant. It removes every account without a photo, and copies of the database follow at once.',
      seenBy: ['errors'],
      exposed: () => (releases(this.live, 'checks') ?? 'none') === 'none',
      detour: { name: 'Switch to the second database', seconds: 12, result: 'The accounts are gone there as well. It copies everything.' },
      answers: [this.restoreData()],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** With no servers left anywhere, everything has to be set up again first. */
  private replaceZone() {
    const run = this;
    return {
      action: 'replace',
      name: 'Start replacements in the healthy zones',
      get seconds() {
        return get<number>(run.live, 'app', 'zones') === 1 ? 35 : 12;
      },
    };
  }
  /** Going back takes seconds if the old version was kept, and much longer if somebody has to repair the code. */
  private goBack(action: string) {
    const run = this;
    return {
      action,
      get name() {
        return releases(run.live, 'rollout') ? 'Go back to the version before the release' : 'Repair the code by hand';
      },
      get seconds() {
        return releases(run.live, 'rollout') ? 6 : 35;
      },
    };
  }
  private restoreData() {
    const run = this;
    return {
      action: 'restoreData',
      get name() {
        return hasBackups(run.live) ? 'Stop the script, and restore the accounts from a backup' : 'Stop the script, and rebuild accounts from old emails';
      },
      get seconds() {
        return hasBackups(run.live) ? 10 : 90;
      },
    };
  }

  private exposedDatabase() {
    return get(this.live, 'database', 'copy') !== 'other';
  }

  protected advance() {
    if (this.zoneFixedAt === null && this.solved('zone')) this.zoneFixedAt = this.time;
  }

  private databaseStopped() {
    const down = this.strikingFor('zone');
    if (this.striking('zone') && down > NEXT_FAILURE) return true;
    if (this.exposedDatabase()) {
      if (this.striking('zone')) return true;
      return this.zoneFixedAt !== null && this.active('zone') !== undefined && this.time < this.zoneFixedAt + (hasBackups(this.live) ? RESTORE_SECONDS : 999);
    }
    return this.striking('zone') && (get(this.live, 'database', 'failover') === 'person' || down < 2);
  }

  protected measure(): BadDayMetrics {
    const { live } = this;
    const requests = PEAK_REQUESTS;
    const count = get<number>(live, 'app', 'count');
    const zones = get<number>(live, 'app', 'zones');
    const left = this.striking('zone') ? (zones === 1 ? 0.01 : 1 - 1 / zones) : 1;
    const serverLoad = requests / (count * SERVER_REQUESTS * left);

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const reads = requests * PAGE_SHARE * (usesCache(live) ? 1 - CACHE_HITS : 1);
    let work = reads * type.readCost + 100 * type.writeCost + 20 * type.searchCost;
    if (this.striking('flood')) work += 2600 * (releases(live, 'rollout') === 'few' && this.strikingFor('flood') < FEW_SECONDS ? 0.06 : 1);
    const databaseLoad = work / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    const stopped = this.databaseStopped();
    let failing = 1 - served(serverLoad) * (1 - 0.4 * (1 - served(databaseLoad)));
    if (stopped) failing = Math.max(failing, 0.6);
    if (this.striking('slowServer')) failing = Math.max(failing, 1 / count);
    if (this.striking('deleted')) failing = Math.max(failing, 0.2);
    const waitsForBank = queuesPayments(live) ? 0 : 60;
    const speed = (25 * slowdown(serverLoad) + 10 * slowdown(databaseLoad) + waitsForBank) * 1.4;

    let wrongPayments = 0;
    if (this.striking('twice')) wrongPayments += ORDERS_PER_MINUTE * 0.05;
    if (this.striking('lostMessage')) wrongPayments += ORDERS_PER_MINUTE * 0.02;
    if (this.striking('twoLeaders')) wrongPayments += ORDERS_PER_MINUTE * 0.2;
    // A zone that fails takes payments with it that nobody had finished. Those are lost, or sent again.
    if (this.active('zone') && this.time < this.event('zone')!.at + 20 && !this.survivesFailure()) wrongPayments += ORDERS_PER_MINUTE * 0.05;

    return { requests, speedMs: stopped ? TIMEOUT_MS : Math.min(TIMEOUT_MS, speed), errorRate: failing, serverLoad, databaseLoad, wrongPayments };
  }
  private survivesFailure() {
    return queuesPayments(this.live) && get(this.live, 'queue', 'remove') === 'finished' && get(this.live, 'worker', 'repeats') === 'skip';
  }

  protected breaches() {
    const { speedMs, errorRate, wrongPayments } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      wrongPayments > 0 && 'payments',
      // Once a day, somebody asks for data from yesterday.
      this.time > 15 && this.time < 30 && !canGoBack(this.live) && 'restore',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
