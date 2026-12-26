import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import type { Size } from '../../../../components/server';
import { PROCESSOR_PRICE } from '../../../../components/stream';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { EVENTS, get, kit, limits, MACHINES, PRICES, pricesIn, readers, REQUESTS, type PriceMetrics } from './kit';

/** What one machine can do at most. The number the player gets leaves some room. */
const FULL_SPEED = 7000;
const LARGEST_CITY = 0.3;
const LOOKS = 600;
/** How old the numbers are on average, for each time that is counted. */
const WINDOW_AGE = { ten: 10, two: 60, quarter: 450 };
const NOISE = { ten: 1.2, two: 0.5, quarter: 0.4 };
const RAIN_TIMES = 2;
const NO_PRICES = 1200;

/** A price decides where drivers go, and where drivers go decides the price. */
export class PriceRun extends IncidentRun<PriceMetrics> {
  /** Seconds of work that the busiest machine still has waiting. */
  private behind = 0;

  protected readonly complaintTexts = {
    fresh: '“It is pouring, and drivers go home, because the app says that nobody needs them.”',
    calm: '“It said $12. I looked away for a moment, and now it says $31.”',
    seen: '“I said yes to $14, and you took $26.”',
    speed: '“It does not even tell me what the ride costs.”',
    shame: '“There was a fire at the station, and they asked for five times the price.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    burst: {
      on: 'processor',
      title: 'It starts to rain, and events double',
      detail: 'Everybody opens the app to look at the price. Your price calculator gets twice as many events as a minute ago.',
      seenBy: ['delay', 'processorLoad'],
      warning: 16,
      exposed: () => pricesIn(this.live) !== undefined,
      hurts: () => this.metrics.processorLoad >= 1 || this.metrics.delay > limits.delay,
      detour: { name: 'Restart the price calculator', seconds: 15, result: 'It is back, and has even more to catch up with.' },
      answers: [{ action: 'sample', name: 'Use every second position only', seconds: 6, price: 'and prices are a little less exact' }],
      changes: () => addMachines(this.target, this.pending, 'processor', MACHINES, 'machines', PROCESSOR_PRICE),
    },
    disaster: {
      on: 'riders',
      title: 'A fire at the central station',
      detail: 'Thousands of people run out and want a taxi. Your formula only sees a lot of demand, and the price there is going up to five times normal.',
      seenBy: ['highest', 'jump', 'delay'],
      warning: 14,
      exposed: () => pricesIn(this.live) !== undefined,
      detour: { name: 'Explain in the app how prices are made', seconds: 12, result: 'The explanation is now in the news as well.' },
      answers: [{ action: 'normalPrice', name: 'Set the normal price around the station, by hand', seconds: 5 }],
    },
    stopped: {
      on: 'processor',
      title: 'The price calculator has stopped',
      detail: () =>
        `A phone sent a position in the middle of the sea, and every machine stops when it reads that.${
          this.forgets ? ' Your price store will soon go back to normal prices.' : ' The last prices stay as they are, and in some areas that is 2.4 times normal.'
        }`,
      seenBy: ['delay', 'processorLoad'],
      warning: () => (this.forgets ? 16 : 6),
      exposed: () => pricesIn(this.live) !== undefined,
      detour: { name: 'Start it again', seconds: 12, result: 'It reads the same position, and stops again.' },
      answers: [{ action: 'skipEvent', name: 'Set that position aside, and continue', seconds: 6 }],
    },
    release: {
      on: 'app',
      title: 'A ride costs ten times too much',
      detail: 'An AI assistant changed how prices are written. It dropped the point, so 1.2 became 12. Nobody tried it with a real price.',
      seenBy: ['highest', 'jump'],
      warning: 14,
      detour: { name: 'Give everybody a discount', seconds: 12, result: '12 times the price, minus ten percent.' },
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 7 }],
    },
    swing: {
      on: 'drivers',
      title: 'Drivers race from one side of town to the other',
      detail: 'A high price calls every driver. When they arrive, the price has dropped, and it is high where they came from.',
      seenBy: ['jump', 'highest'],
      exposed: () => pricesIn(this.live) !== undefined && get(this.live, 'processor', 'change') === 'jump',
      detour: { name: 'Work out the prices more often', seconds: 12, result: 'Now they race back and forth even faster.' },
      answers: [],
      changes: () => setting(this.target, 'processor', { change: 'step' }, 'Let prices move in small steps'),
    },
    trick: {
      on: 'drivers',
      title: 'Drivers switch off their phones, all at once',
      detail: 'They agreed on it in a chat. For your formula, all taxis at the airport are gone. The price goes up, and then they all come back.',
      seenBy: ['highest', 'jump'],
      warning: 16,
      exposed: () => pricesIn(this.live) !== undefined,
      detour: { name: 'Send all drivers a friendly reminder', seconds: 12, result: 'They have read it. Their phones are off again.' },
      answers: [{ action: 'countGone', name: 'Keep counting drivers who disappeared a moment ago', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get forgets() {
    return pricesIn(this.live) === 'prices' && get(this.live, 'prices', 'old') === 'normal';
  }

  private get arriving() {
    const rain = this.event('burst');
    const raining = rain && this.time >= rain.at + 16 && this.time < rain.at + 75;
    return EVENTS * Math.min(1, 0.5 + this.time / 60) * (raining ? RAIN_TIMES : 1) * (this.solved('burst') ? 0.55 : 1);
  }
  /** The load of the busiest machine. */
  private busiest() {
    const share = Math.max(1 / readers(this.live), get(this.live, 'stream', 'key') === 'city' ? LARGEST_CITY : 0);
    return (this.arriving * share) / FULL_SPEED;
  }

  protected advance() {
    if (!pricesIn(this.live)) return;
    const change = this.striking('stopped') ? 0.6 : this.busiest() - 1;
    // One second of the run stands for more than a second in the street.
    this.behind = Math.min(NO_PRICES, Math.max(0, this.behind + (change * (change < 0 ? 25 : 8)) / TICKS_PER_SECOND));
  }

  protected measure(): PriceMetrics {
    const { live } = this;
    const place = pricesIn(live);
    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const writes = 150 + (place === 'database' ? PRICES : 0);
    const reads = 100 + (place === 'database' ? LOOKS : 0);
    const databaseLoad = (writes * type.writeCost + reads * type.readCost + 3 * type.searchCost) / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];
    const serverLoad = REQUESTS / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const busy = place === 'database' ? databaseLoad : 0.2;

    const window = get<keyof typeof WINDOW_AGE>(live, 'processor', 'window');
    let jump = place ? NOISE[window] * (get(live, 'processor', 'change') === 'step' ? 0.3 : 1) : 0;
    if (this.striking('swing')) jump += 0.6;
    let highest = place ? 2.4 : 1;
    if (this.striking('disaster')) highest = 5;
    if (this.striking('trick')) highest = 3.6;
    if (this.striking('release')) highest = place ? 24 : 10;

    return {
      requests: REQUESTS,
      speedMs: busy >= 1 ? TIMEOUT_MS : Math.min(TIMEOUT_MS, 40 * slowdown(serverLoad) + 30 * slowdown(busy)),
      errorRate: 0,
      delay: !place || busy >= 1 ? NO_PRICES : WINDOW_AGE[window] + this.behind + (this.striking('stopped') ? 80 : 0),
      highest,
      jump,
      serverLoad,
      processorLoad: place ? (this.striking('stopped') ? 0 : this.busiest()) : 0,
      databaseLoad,
    };
  }

  protected breaches() {
    const { speedMs, delay, highest, jump } = this.metrics;
    return [
      delay > limits.delay && 'fresh',
      (highest > limits.highest || jump > limits.jump) && 'calm',
      speedMs > limits.speedMs && 'speed',
      // Rides end all the time, and by then the price has changed.
      this.time > 12 && this.time < 22 && get(this.live, 'app', 'quote') === 'end' && 'seen',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches.map((breach) => (breach === 'calm' && this.striking('disaster') ? 'shame' : breach));
  }
}
