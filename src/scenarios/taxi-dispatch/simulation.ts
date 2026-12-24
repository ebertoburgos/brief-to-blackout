import { databaseSizes } from '../../components/database';
import { largerSize, RESIZE_SERVER_SECONDS, serverSizes } from '../../components/server';
import { configure, connected, has, type Design } from '../../engine/design';
import { Recent, served, slowdown } from '../../engine/flow';
import type { RunPlan } from '../../engine/plan';
import { Run, TICKS_PER_SECOND, type Fix, type Notice, type Problem } from '../../engine/run';
import { TIMEOUT_MS } from '../../engine/signal';
import { dispatch, kit, limits, rides, type TaxiMetrics } from './kit';

export const DRIVERS = 2000;
export const UPDATE_SECONDS = 4;
const SAVING_UPDATE_SECONDS = 8;
const RIDES = 5;
/** Work for the server: one position update is 1. */
const WORK = { ride: 20 };
/** Work for the database. Finding who is nearby means looking at many positions. */
const DATABASE_WORK = { ride: 4, nearby: 50 };

const CONCERT = { warning: 15, seconds: 40 };
const TUNNEL = { seconds: 75, share: 0.08 };
const RAIN = { rampSeconds: 20, seconds: 60, times: 6 };
/** Phones often miss one update. A server that forgets this fast loses drivers who are still there. */
const IMPATIENT_ERRORS = 0.03;

/** A taxi service in one city: positions pour in, and riders want the nearest free driver. */
export class TaxiRun extends Run<TaxiMetrics> {
  protected readonly complaintTexts = {
    twice: '“Someone else got into my taxi!”',
    ghost: '“The map says my driver is here. Nobody is here.”',
    errors: '“It cannot find any driver at all.”',
    slow: '“It has been searching for ages, and I am getting wet.”',
  };

  private savesUpdates = false;
  private recentErrors = new Recent(3 * TICKS_PER_SECOND);

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  act(action: string) {
    if (action === 'fewerUpdates') this.savesUpdates = true;
  }

  private during(kind: string, lasts: number) {
    const event = this.active(kind);
    return event && this.time < event.at + lasts ? this.time - event.at : null;
  }

  /** Two riders get the same driver when a busy place meets a server that checks first and saves later. */
  private get doubleBooks() {
    const since = this.during('concert', CONCERT.warning + CONCERT.seconds);
    return since !== null && since >= CONCERT.warning && dispatch(this.live).booking === 'check';
  }

  get notices(): Notice[] {
    if (!this.doubleBooks) return [];
    return [{ title: 'Two riders got the same driver', text: 'It keeps happening outside the concert hall. Two requests check the driver at the same moment, and both see that they are free.', status: 'bad' }];
  }

  get problems(): Problem[] {
    const found: Problem[] = [];
    const { booking, forgetAfter } = dispatch(this.live);
    const concert = this.during('concert', CONCERT.warning + CONCERT.seconds);
    if (concert !== null && booking === 'check' && this.watching('ridersPerDriver')) {
      found.push({
        kind: 'concert',
        on: 'app',
        title: 'Many riders want the same drivers',
        detail: 'A concert has ended, and everyone asks for a taxi at the same door.',
        failing: this.doubleBooks,
        secondsLeft: this.doubleBooks ? null : Math.ceil(CONCERT.warning - concert),
        fixes: [this.setting('booking', 'lock', 'Check and book at once')],
      });
    }
    const tunnel = this.during('tunnel', TUNNEL.seconds);
    if (tunnel !== null && forgetAfter === 0 && this.metrics.positionAge > 10 && this.watching('positionAge')) {
      const failing = this.metrics.positionAge > limits.positionAge;
      found.push({
        kind: 'tunnel',
        on: 'app',
        title: failing ? 'Riders are sent to drivers who are not there' : 'Some drivers have gone silent',
        detail: 'Phones have no connection in the river tunnel, so the last known positions are getting old.',
        failing,
        secondsLeft: failing ? null : Math.ceil(limits.positionAge - this.metrics.positionAge),
        fixes: [this.setting('forgetAfter', 30, 'Forget drivers after 30 silent seconds')],
      });
    }
    const { serverLoad } = this.metrics;
    if (this.during('rain', RAIN.seconds) !== null && serverLoad > 0.75 && this.watching('serverLoad')) {
      found.push({
        kind: 'rain',
        on: 'app',
        title: serverLoad >= 1 ? 'The server cannot keep up' : 'The server is getting busy',
        detail: 'It started to rain, and six times as many people want a taxi.',
        failing: serverLoad >= 1,
        secondsLeft: null,
        fixes: [
          { name: `Ask phones for a position every ${SAVING_UPDATE_SECONDS} seconds`, cost: 'Instant, free. The map moves less smoothly', used: this.savesUpdates, action: 'fewerUpdates' },
          ...this.resizeServer(),
        ],
      });
    }
    return found;
  }

  private setting(key: 'booking' | 'forgetAfter', value: string | number, name: string): Fix {
    const used = dispatch(this.target)[key] === value;
    return { name, cost: '2 s, free', used, change: (design) => configure(design, 'app', { [key]: value }) };
  }

  private resizeServer(): Fix[] {
    const { size } = dispatch(this.target);
    if (this.pending.some((item) => item.key === 'app.size')) return [{ name: `Resize the server to ${size}`, cost: '', used: true }];
    const bigger = largerSize[size];
    if (!bigger) return [];
    return [
      {
        name: `Resize the server to ${bigger}`,
        cost: `${RESIZE_SERVER_SECONDS} s, $${(serverSizes.price[bigger] - serverSizes.price[size]).toFixed(2)} more per hour`,
        used: false,
        change: (design) => configure(design, 'app', { size: bigger }),
      },
    ];
  }

  protected advance() {}

  protected measure(): TaxiMetrics {
    const { live } = this;
    const { size, positions, forgetAfter } = dispatch(live);
    const busyness = Math.min(1, 0.4 + (0.6 * this.time) / 45);
    const updates = (DRIVERS / (this.savesUpdates ? SAVING_UPDATE_SECONDS : UPDATE_SECONDS)) * busyness;
    const rain = this.during('rain', RAIN.seconds);
    const wanted = RIDES * busyness * (rain === null ? 1 : 1 + (RAIN.times - 1) * Math.min(1, rain / RAIN.rampSeconds));

    const serverLoad = (updates + wanted * WORK.ride) / serverSizes.requestsPerSecond[size];
    const inDatabase = positions === 'database';
    const work = wanted * (DATABASE_WORK.ride + (inDatabase ? DATABASE_WORK.nearby : 0)) + (inDatabase ? updates : 0);
    const databaseLoad = work / databaseSizes.operationsPerSecond[rides(live).size];

    const usual = this.savesUpdates ? SAVING_UPDATE_SECONDS : UPDATE_SECONDS;
    const silent = this.during('tunnel', TUNNEL.seconds) ?? 0;
    const positionAge = Math.max(usual, forgetAfter === 0 ? silent : Math.min(silent, forgetAfter));

    const works =
      has(live, 'app') && positions !== 'nowhere' && ['riders', 'drivers'].every((from) => connected(live, from, 'app')) &&
      [positions, 'database'].every((store) => connected(live, 'app', store));
    let failed = 0;
    if (positionAge > limits.positionAge) failed += TUNNEL.share;
    if (this.doubleBooks) failed += 0.1;
    if (forgetAfter === 10) failed += IMPATIENT_ERRORS;
    const errorRate = works ? 1 - (1 - failed) * served(serverLoad) * served(databaseLoad) : 1;

    return {
      requests: updates + wanted,
      rides: wanted,
      speedMs: works ? Math.min(TIMEOUT_MS, 200 * slowdown(serverLoad) + 150 * slowdown(databaseLoad)) : TIMEOUT_MS,
      errorRate: this.recentErrors.add(errorRate),
      serverLoad,
      databaseLoad,
      positionAge,
      ridersPerDriver: this.during('concert', CONCERT.warning + CONCERT.seconds) !== null && dispatch(live).booking === 'check' ? 2 : 1,
    };
  }

  protected judge() {
    const concert = this.event('concert');
    if (concert?.outcome === 'waiting' && concert.hurtAt === null && this.time >= concert.at + CONCERT.warning) {
      if (this.doubleBooks) {
        concert.hurtAt = this.time;
        this.failed.add('once');
      } else concert.outcome = 'handled';
    }
    this.followDamage('concert', dispatch(this.live).booking === 'lock');
    this.follow('tunnel', this.metrics.positionAge > limits.positionAge, TUNNEL.seconds);
    this.follow('rain', this.metrics.serverLoad >= 1 || this.metrics.databaseLoad >= 1, RAIN.seconds);
  }

  protected breaches() {
    const { speedMs, errorRate, positionAge } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      positionAge > limits.positionAge && 'fresh',
    ].filter((breach) => breach !== false);
  }

  protected feelings(breaches: string[]) {
    const feeling: string[] = [];
    if (this.doubleBooks) feeling.push('twice');
    if (breaches.includes('fresh')) feeling.push('ghost');
    if (breaches.includes('errors') && feeling.length === 0) feeling.push('errors');
    if (breaches.includes('speed')) feeling.push('slow');
    return feeling;
  }
}
