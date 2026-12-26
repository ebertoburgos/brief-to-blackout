import { flood, preparedAnswer } from '../../../../components/attacks';
import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import { configure, has, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND, type Fix } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { get, hasLimit, isFrozen, keepsPayments, kit, limits, MIDNIGHT, nightServers, paysLater, PEAKS, shedsExtras, survives, type NightMetrics } from './kit';

const BEFORE = 6000;
const AFTER = 15_000;
const MIDNIGHT_WARNING = 20;
const MIDNIGHT_SECONDS = 50;
/** What is left without maps before a ride, old receipts and ratings. */
const ONLY_RIDES = 0.58;
/** A server that is asked for now starts to help after this long. */
const START_SECONDS = 45;
/** Of all requests, the share that starts or ends a ride, and how much work one is. */
const RIDES = 0.0055;
const WORK = { reads: 3, writes: 3 };

/** Everything from the levels before, in four minutes. */
export class NightRun extends IncidentRun<NightMetrics> {
  /** Servers that automatic scaling has added so far. */
  private added = 0;
  private busySince: number | null = null;

  protected readonly complaintTexts = {
    speed: '“It has been looking for a driver since last year.”',
    errors: '“It is minus five degrees, and your app says: try again later.”',
    price: '“Nine times the normal price? I will tell everybody about this.”',
    rides: '“The app has forgotten my ride, and I am sitting in the taxi.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    midnight: {
      on: 'riders',
      title: 'It is almost midnight',
      detail: 'In a few seconds, two million people will kiss each other, and then take out their phones. That is 40,000 requests per second.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: MIDNIGHT_WARNING,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.databaseLoad >= 0.95,
      detour: { name: 'Restart the servers, so that they are fresh', seconds: 20, result: 'While they start, the others get even more.' },
      answers: [{ action: 'extrasOff', name: 'Switch off maps before a ride, receipts and ratings', seconds: 8, price: 'and the app is plain for a while' }],
      changes: () => this.moreServers(),
    },
    ghosts: {
      on: 'riders',
      title: 'Thousands of taxis are sent to riders who do not exist',
      detail: 'Somebody made 5,000 accounts, and orders taxis to empty streets. A driver waits ten minutes for nobody, and real riders get none.',
      seenBy: ['errors', 'traffic'],
      warning: 17,
      detour: { name: 'Ask more drivers to come out', seconds: 14, result: 'They came, and now they wait in empty streets as well.' },
      stopgap: { name: 'Close these 5,000 accounts', seconds: 3, holds: 25, result: 'Your drivers are free again. New accounts appear every second.' },
      answers: [{ action: 'proveRider', name: 'Ask new accounts for a payment card before the first ride', seconds: 10 }],
    },
    fireworks: {
      on: 'app',
      title: 'Somebody released fireworks on the map',
      detail: 'A surprise for the riders, made this afternoon with an AI assistant. Your servers never throw a picture away, and their memory is filling up.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 14,
      exposed: () => !isFrozen(this.live),
      detour: { name: 'Restart the servers every few minutes', seconds: 22, result: 'Their memory was empty for a moment. The fireworks have filled it again.' },
      answers: [
        preparedAnswer('fireworksOff', () => has(this.live, 'releases'), ['Go back to the version of this morning', 6], ['Find the new code on every server, and remove it', 40]),
      ],
    },
    centre: {
      on: 'app',
      title: 'A rocket has set a data centre on fire',
      detail: () => (survives(this.live) ? 'Nobody is hurt. The rides are safe in the other city, and its servers are waiting for them.' : 'Nobody is hurt. Everything you have is in there, also the rides that are under way.'),
      seenBy: ['errors', 'serverLoad'],
      warning: () => (survives(this.live) ? 14 : 0),
      detour: { name: 'Wait for the fire brigade', seconds: 25, result: 'The fire is out. The servers are wet.' },
      answers: [preparedAnswer('otherCentre', () => survives(this.live), ['Send everybody to the other data centre', 6], ['Start again from nothing in another city', 40])],
    },
    bankDown: {
      on: 'bank',
      title: 'The payment company does not answer',
      detail: () =>
        paysLater(this.live)
          ? 'Your queue gives up after three tries. In a moment, rides will count as not paid, and the app will stop them.'
          : 'Each ride waits for a payment that does not come, and then it is cancelled.',
      seenBy: ['errors', 'speed'],
      warning: () => (paysLater(this.live) ? 15 : 0),
      exposed: () => !keepsPayments(this.live),
      detour: { name: 'Call the payment company', seconds: 18, result: 'You are number 212 in the line. Happy New Year!' },
      answers: [{ action: 'trustRiders', name: 'Let everybody ride, and ask for the money tomorrow', seconds: 12, price: 'a few will not pay' }],
      changes: () => (paysLater(this.live) ? setting(this.target, 'payments', { tries: 'forever' }, 'Keep payments until the company is back') : []),
    },
    network: {
      on: 'riders',
      title: 'A mobile network is back, and so is everybody on it',
      detail: 'It broke down at midnight. Half a million phones have saved up their questions, and will all ask again in the same second.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 14,
      hurts: () => this.metrics.serverLoad >= 0.95,
      detour: { name: 'Call the mobile network', seconds: 18, result: 'They are very proud that it works again.' },
      answers: [{ action: 'spread', name: 'Tell phones to wait for a random moment before they ask again', seconds: 6 }],
    },
    robots: flood({
      on: 'app',
      title: 'Robots flood you, on the one night that counts',
      detail: 'Hundreds of thousands of hacked cameras ask for a taxi. The letter that came with it says how much it costs to make it stop.',
      seenBy: ['traffic', 'serverLoad', 'errors'],
      warning: 14,
      answers: [{ action: 'cleanTraffic', name: 'Send all traffic through a company that filters it', seconds: 12 }],
    }),
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private moreServers(): Fix[] {
    if (!has(this.target, 'app')) return [];
    const { scale, peak } = this.target.parts.app.settings;
    const next = scale === 'ahead' ? PEAKS.find((value) => value > (peak as number)) : (peak as number);
    if (this.pending.some(({ key }) => key === 'app.peak' || key === 'app.scale')) return [{ name: 'More servers for tonight', cost: '', used: true }];
    if (!next) return [];
    return [
      {
        name: `Start servers now, up to ${next}`,
        cost: '15 s, $1.20 per hour for each',
        used: false,
        change: (design) => configure(design, 'app', { scale: 'ahead', peak: next }),
      },
    ];
  }

  /** How far into the minutes after midnight it is, from 0 to 1. */
  private get rush() {
    const event = this.event('midnight');
    if (!event) return 0;
    const since = this.time - event.at - MIDNIGHT_WARNING;
    return since < 0 || since >= MIDNIGHT_SECONDS ? 0 : Math.min(1, since / 8);
  }
  private get arriving() {
    const event = this.event('midnight');
    const early = event ? this.time < event.at + MIDNIGHT_WARNING : this.time < 40;
    let requests = early ? BEFORE : AFTER + (MIDNIGHT - AFTER) * this.rush;
    if (this.striking('ghosts')) requests += 1500;
    if (this.striking('network') && this.strikingFor('network') < 50) requests += 35_000;
    if (this.striking('robots')) requests += 90_000;
    return requests;
  }

  private get servers() {
    const count = get<number>(this.live, 'app', 'count');
    return get(this.live, 'app', 'scale') === 'auto' ? count + this.added : nightServers(this.live);
  }

  protected advance() {
    if (get(this.live, 'app', 'scale') !== 'auto') return;
    const most = Math.max(0, get<number>(this.live, 'app', 'peak') - get<number>(this.live, 'app', 'count'));
    if (this.metrics.serverLoad > 0.7) this.busySince ??= this.time;
    if (this.busySince !== null && this.time > this.busySince + START_SECONDS) this.added = Math.min(most, this.added + 1 / TICKS_PER_SECOND);
  }

  protected measure(): NightMetrics {
    const { live, servers } = this;
    const requests = this.arriving;
    const memory = this.striking('fireworks') ? Math.max(0.1, 1 - this.strikingFor('fireworks') / 20) : 1;
    const capacity = servers * SERVER_REQUESTS * memory;
    const plain = this.solved('midnight') || (shedsExtras(live) && requests > 0.8 * capacity);
    const serverLoad = (requests * (plain ? ONLY_RIDES : 1)) / capacity;

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const rides = Math.min(requests, MIDNIGHT) * RIDES;
    const work = rides * (WORK.reads * type.readCost + WORK.writes * type.writeCost) + 4 * type.searchCost;
    const databaseLoad = work / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    let works = served(serverLoad) * served(databaseLoad);
    if (this.striking('ghosts')) works *= 0.93;
    if (this.striking('bankDown')) works *= 0.3;
    if (this.striking('centre')) works *= survives(live) ? 0.5 : 0.02;

    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, 500 * slowdown(serverLoad) + 150 * slowdown(databaseLoad)),
      errorRate: 1 - works,
      highest: Math.min(hasLimit(live) ? limits.highest : Infinity, 1.4 + 7.6 * this.rush),
      servers,
      serverLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, highest } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      highest > limits.highest && 'price',
      // Before the rush, the client switches one data centre off, to see what happens.
      this.time > 8 && this.time < 18 && !survives(this.live) && 'rides',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
