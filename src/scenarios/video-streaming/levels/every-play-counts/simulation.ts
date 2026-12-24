import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import { PROCESSOR_PRICE } from '../../../../components/stream';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { addMachines, SERVER_REQUESTS, setting } from '../../site';
import { countsIn, EVENTS, get, keepsEvents, kit, limits, MACHINES, readers, REQUESTS, type CountingMetrics } from './kit';

/** What one machine can do at most. The number the player gets leaves some room. */
const FULL_SPEED = 7000;
const HOT_SHARE = 0.3;
/** Counting per minute turns many events into few writes: about this many per second. */
const COUNT_WRITES = 2000;
/** How fast each type of database shows one video's plays, minute by minute. */
const CHART_MS: Record<DatabaseType, number> = { timeSeries: 80, wideColumn: 130, relational: 260, columnar: 250, document: 400, keyValue: 700 };
const SLOWEST_DELAY = 900;

/** Events pile up in a stream when the machines that read it are too slow. */
export class CountingRun extends IncidentRun<CountingMetrics> {
  /** Seconds of work that the busiest machine still has waiting. */
  private behind = 0;

  protected readonly complaintTexts = {
    delay: '“My video went live an hour ago, and it still says zero views.”',
    correct: '“Your counter says 10,000 plays. My own page says 9,600.”',
    speed: '“The page with my numbers never opens.”',
    recount: '“You cannot tell me how last week’s number was made?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    slowCode: {
      on: 'processor',
      title: 'The processor falls behind',
      detail: 'A developer released code from an AI assistant that looks up every single event in the database. Each machine does less than half its normal work.',
      seenBy: ['delay', 'processorLoad'],
      warning: 15,
      hurts: () => this.metrics.delay > limits.delay,
      answers: [{ action: 'lookUpOnce', name: 'Look things up once, and remember them', seconds: 8 }],
      changes: () => addMachines(this.target, this.pending, 'processor', MACHINES, 'machines', PROCESSOR_PRICE),
    },
    hotVideo: {
      on: 'stream',
      title: 'One partition is far ahead of the others',
      detail: 'Three in ten events are about one video, and they all go to the same partition. One machine is drowning while the others wait.',
      seenBy: ['delay', 'processorLoad'],
      exposed: () => countsIn(this.live) !== undefined && get(this.live, 'stream', 'key') === 'video',
      hurts: () => this.metrics.delay > limits.delay,
      answers: [],
      changes: () => setting(this.target, 'stream', { key: 'viewer' }, 'Divide the events by viewer, and add the counts up afterwards'),
    },
    late: {
      on: 'processor',
      title: 'Events from this morning arrive now',
      detail: 'Thousands of people watched downloaded videos in a train without a connection. Their phones are sending it all at once.',
      seenBy: ['off'],
      exposed: () => get(this.live, 'processor', 'late') !== 'moment',
      answers: [],
      changes: () => setting(this.target, 'processor', { late: 'moment' }, 'Count each event in the minute when it happened'),
    },
    restart: {
      on: 'processor',
      title: 'A machine restarted, and counted a minute twice',
      detail: 'It had saved its counts, but not yet how far it had read. So it started again from an older place.',
      seenBy: ['off'],
      exposed: () => get(this.live, 'processor', 'position') === 'apart',
      answers: [{ action: 'recount', name: 'Throw away the last minutes, and count them again', seconds: 12 }],
      changes: () => setting(this.target, 'processor', { position: 'together' }, 'Save the counts and the place together'),
    },
    stopped: {
      on: 'processor',
      title: 'The processor has stopped',
      detail: () =>
        `One event that nobody expected stops every machine that reads it.${keepsEvents(this.live) ? '' : ' Your stream only keeps an hour, and it is filling up fast.'}`,
      seenBy: ['delay', 'processorLoad'],
      hurts: () => this.metrics.delay > limits.delay,
      answers: [{ action: 'skipEvent', name: 'Set that event aside, and continue', seconds: 6 }],
    },
    perViewer: {
      on: 'counts',
      title: 'The counts database has millions of new series',
      detail: 'A developer added the viewer to every count, without a review. There used to be one line per video, and now there is one for every viewer of it.',
      seenBy: ['countsLoad', 'databaseLoad', 'speed'],
      warning: 18,
      answers: [{ action: 'withoutViewer', name: 'Go back to one series per video', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get arriving() {
    return EVENTS * Math.min(1, 0.5 + this.time / 60);
  }
  /** The load of the busiest machine. */
  private busiest() {
    const machines = readers(this.live);
    const hot = this.striking('hotVideo') ? HOT_SHARE : 0;
    const speed = FULL_SPEED * (this.striking('slowCode') ? 0.4 : 1);
    return (this.arriving * (hot + (1 - hot) / machines)) / speed;
  }

  protected advance() {
    if (countsIn(this.live) === undefined) return;
    const change = this.striking('stopped') ? 0.4 : this.busiest() - 1;
    // Reading from a full list is quicker than waiting for each event, so catching up takes less time than falling behind.
    this.behind = Math.min(SLOWEST_DELAY, Math.max(0, this.behind + (change * (change < 0 ? 4 : 1.5)) / TICKS_PER_SECOND));
  }

  private loadOf(id: 'counts' | 'database', work: (type: (typeof databaseTypes)[DatabaseType]) => number) {
    const type = databaseTypes[get<DatabaseType | null>(this.live, id, 'type') ?? 'relational'];
    return work(type) / databaseSizes.operationsPerSecond[get<Size>(this.live, id, 'size')];
  }

  protected measure(): CountingMetrics {
    const { live } = this;
    const target = countsIn(live);
    const direct = target === undefined;
    const series = this.striking('perViewer') ? 6 : 1;
    const writes = (direct ? this.arriving : COUNT_WRITES) * series;
    const inMain = direct || target === 'database';
    const databaseLoad = this.loadOf('database', (type) => 200 * type.readCost + 5 * type.searchCost + (inMain ? writes * type.writeCost : 0));
    const countsLoad = target === 'counts' ? this.loadOf('counts', (type) => writes * type.writeCost + 40 * type.readCost) : 0;
    const busy = inMain ? databaseLoad : countsLoad;
    const chart = CHART_MS[get<DatabaseType | null>(live, inMain ? 'database' : 'counts', 'type') ?? 'relational'];

    let off = 0;
    // A few phones are always offline, and one day it is a whole train.
    if (get(live, 'processor', 'late') !== 'moment' && !direct) off += this.striking('late') ? 0.04 : 0.012;
    if (this.striking('restart') && !direct) off += 0.04;
    if (this.strikingFor('stopped') > 20 && !keepsEvents(live)) off += 0.05;
    if (busy > 1) off += 1 - 1 / busy;

    const speedMs = busy >= 1 ? TIMEOUT_MS : Math.min(TIMEOUT_MS, 60 + chart * slowdown(busy) * 0.7);
    return {
      requests: REQUESTS,
      speedMs,
      errorRate: 0,
      delay: direct || busy >= 1 ? SLOWEST_DELAY : 2 + this.behind,
      off,
      serverLoad: REQUESTS / (get<number>(live, 'app', 'count') * SERVER_REQUESTS),
      processorLoad: direct ? 0 : this.striking('stopped') ? 0.4 : this.busiest(),
      databaseLoad,
      countsLoad,
    };
  }

  protected breaches() {
    const { speedMs, delay, off, serverLoad } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      delay > limits.delay && 'delay',
      (off > limits.off || serverLoad >= 1) && 'correct',
      // Once, somebody asks how a number of last week was made.
      this.time > 15 && this.time < 30 && !keepsEvents(this.live) && 'recount',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
