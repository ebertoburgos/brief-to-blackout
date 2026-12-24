import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { JOB_MACHINE_PRICE } from '../../../../components/batch';
import type { Size } from '../../../../components/server';
import { connected, type Design } from '../../../../engine/design';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { addMachines, setting } from '../../site';
import { DEADLINE, get, gigabytes, GB_PER_HOUR, HOUR, isScheduled, kit, limits, MACHINES, NEVER, reportIn, type ReportMetrics } from './kit';

/** When yesterday’s last events normally arrive, and when they do on a bad night. */
const COMPLETE_AT = 40;
const COMPLETE_LATE = 80;
const CLOCK_START = 45;
/** The part of all plays that belongs to one creator. */
const LARGEST = 0.3;
/** How fast each type adds up a few columns of a month. */
const REPORT_MS: Record<DatabaseType, number> = { columnar: 700, relational: 2700, timeSeries: 2400, document: 3000, keyValue: 3000, wideColumn: 3000 };

/** One night. A job has to read a whole day of events, and be ready before the money goes out. */
export class ReportRun extends IncidentRun<ReportMetrics> {
  private progress = 0;
  private startedAt: number | null = null;
  /** The job has stopped, and waits for somebody to start it again. */
  private stopped = false;
  private stoppedOnce = false;
  private missesEvents = false;
  private addedTwice = false;

  protected readonly complaintTexts = {
    ready: '“It is six o’clock, and there is no report. Nobody gets paid like this.”',
    correct: '“I earned $12 less than your live counter promised.”',
    twice: '“You paid me twice. Do I have to send it back?”',
    speed: '“I have clicked on the report, and now I am getting coffee.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    lateInput: {
      on: 'job',
      title: 'An hour of events is late',
      detail: 'The line to one data centre was down. Its last events of yesterday arrive at 01:40.',
      seenBy: ['off', 'progress', 'finish'],
      exposed: () => reportIn(this.live) !== undefined && !(isScheduled(this.live) && get(this.live, 'scheduler', 'start') === 'complete'),
      hurts: () => this.missesEvents,
      answers: [{ action: 'runAgain', name: 'Run the job again when they are in', seconds: 5, price: 'and the time of a whole run' }],
      changes: () => setting(this.target, 'scheduler', { start: 'complete' }, 'Start when all events are in, from now on'),
    },
    largeCreator: {
      on: 'job',
      title: 'One machine works, and the others wait for it',
      detail: 'One creator has three in ten of all plays. The machine that got this creator has many times the work of the others.',
      seenBy: ['busiest', 'finish', 'progress'],
      exposed: () => reportIn(this.live) !== undefined && get(this.live, 'job', 'key') === 'creator' && this.progress < 1,
      hurts: () => this.metrics.finish > DEADLINE,
      answers: [],
      changes: () => setting(this.target, 'job', { key: 'spread' }, 'Split the largest creators over several machines'),
    },
    again: {
      on: 'job',
      title: 'The job has to run again',
      detail: () =>
        this.progress < 1
          ? 'It failed halfway, on a broken file. Some results have been written already.'
          : 'Finance found a mistake in yesterday’s prices, so half of the job has to be done again.',
      seenBy: ['progress', 'finish'],
      hurts: () => this.stopped && this.strikingFor('again') > 20,
      answers: [{ action: 'startAgain', name: 'Correct it, and start the job again', seconds: 5 }],
    },
    oneByOne: {
      on: 'warehouse',
      title: 'The report database is drowning in small writes',
      detail: 'A developer let an AI assistant rewrite the last step. It now writes 40 million results one at a time, and nobody tried it with real amounts.',
      seenBy: ['warehouseLoad', 'databaseLoad', 'finish', 'speed'],
      warning: 15,
      answers: [{ action: 'writeFiles', name: 'Write them as a few large files, and load those', seconds: 8 }],
    },
    everything: {
      on: 'warehouse',
      title: 'Somebody asks for all columns of all years',
      detail: 'A new dashboard loads everything there is, each time that somebody opens it. It has 40 users.',
      seenBy: ['warehouseLoad', 'databaseLoad', 'speed'],
      warning: 15,
      answers: [{ action: 'limitQuery', name: 'Stop it, and let dashboards ask for one month at most', seconds: 6 }],
    },
    memory: {
      on: 'job',
      title: 'Machines run out of memory',
      detail: 'To add up per creator, each machine first collects all rows of its creators. That no longer fits, so machines use their slow disk.',
      seenBy: ['finish', 'progress', 'busiest'],
      warning: 10,
      exposed: () => get(this.live, 'job', 'memory') === 'small' && this.progress < 1,
      hurts: () => this.metrics.finish > DEADLINE,
      answers: [{ action: 'smallerParts', name: 'Divide the data into ten times as many parts', seconds: 8 }],
      changes: () => addMachines(this.target, this.pending, 'job', MACHINES, 'machines', JOB_MACHINE_PRICE),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** When all events are in. If it goes wrong early enough, that is much later. */
  private get complete() {
    const late = this.event('lateInput');
    return late && late.at < COMPLETE_AT + 5 ? COMPLETE_LATE : COMPLETE_AT;
  }
  private get start() {
    if (reportIn(this.live) === undefined || !isScheduled(this.live)) return NEVER;
    return get(this.live, 'scheduler', 'start') === 'complete' ? this.complete : CLOCK_START;
  }

  /** The machine with the most work, compared to an equal share. */
  private get busiest() {
    const machines = get<number>(this.live, 'job', 'count');
    return this.striking('largeCreator') ? Math.max(1, LARGEST * machines) : 1;
  }
  /** The part of the whole job that gets done in a second. */
  private get pace() {
    if (reportIn(this.live) === undefined) return 0;
    const hours = (gigabytes(this.live) / (get<number>(this.live, 'job', 'count') * GB_PER_HOUR)) * this.busiest;
    const slower = (this.striking('memory') ? 4 : 1) * (this.striking('oneByOne') ? 6 : 1);
    return 1 / (hours * HOUR * slower);
  }

  protected advance() {
    const { live } = this;
    if (this.startedAt === null && this.time >= this.start) {
      this.startedAt = this.time;
      this.missesEvents = this.active('lateInput') !== undefined && this.time < this.complete;
    }
    // Events that arrive after the job has read everything are missing as well.
    if (this.striking('lateInput') && this.startedAt !== null) this.missesEvents = true;
    if (this.missesEvents && this.solved('lateInput')) {
      this.missesEvents = false;
      this.restart(0);
    }
    if (this.active('again') && !this.stoppedOnce && this.startedAt !== null) {
      this.stoppedOnce = true;
      this.stopped = true;
    }
    if (this.stopped && this.solved('again')) {
      this.stopped = false;
      this.restart(0.5);
    }
    if (get(live, 'job', 'write') === 'replace') this.addedTwice = false;
    if (this.startedAt !== null && !this.stopped) this.progress = Math.min(1, this.progress + this.pace / TICKS_PER_SECOND);
  }
  private restart(from: number) {
    if (this.progress > 0 && get(this.live, 'job', 'write') === 'add') this.addedTwice = true;
    this.progress = Math.min(this.progress, from);
  }

  private loadOf(id: 'warehouse' | 'database', work: (type: (typeof databaseTypes)[DatabaseType]) => number) {
    const type = databaseTypes[get<DatabaseType | null>(this.live, id, 'type') ?? 'relational'];
    return work(type) / databaseSizes.operationsPerSecond[get<Size>(this.live, id, 'size')];
  }

  protected measure(): ReportMetrics {
    const { live, progress } = this;
    const place = reportIn(live);
    const extra = (this.striking('oneByOne') ? 1500 : 0) + (this.striking('everything') ? 1200 : 0);
    const databaseLoad = this.loadOf('database', (type) => 200 * type.readCost + 10 * type.searchCost + (place === 'database' ? 900 + extra : 0));
    const warehouseLoad = place === 'warehouse' ? this.loadOf('warehouse', () => 150 + extra) : 0;
    const busy = place === 'database' ? databaseLoad : warehouseLoad;

    const pace = this.pace;
    const from = Math.max(this.time, this.startedAt ?? this.start);
    const finish = progress >= 1 ? Math.min(this.time, DEADLINE) : pace === 0 || from >= NEVER || this.stopped ? NEVER : from + (1 - progress) / pace;
    const reads = place !== undefined && connected(live, 'viewers', place);
    const opens = reads ? REPORT_MS[get<DatabaseType | null>(live, place, 'type') ?? 'relational'] : TIMEOUT_MS;
    return {
      requests: 23000,
      speedMs: busy >= 1 ? TIMEOUT_MS : Math.min(TIMEOUT_MS, opens * Math.max(1, 0.7 / (1 - busy))),
      errorRate: 0,
      progress,
      finish,
      off: (this.missesEvents ? 0.04 : 0) + (this.addedTwice ? 0.5 : 0),
      busiest: this.busiest,
      warehouseLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { finish, off, speedMs } = this.metrics;
    // A job that was stopped a moment ago is not late yet.
    const late = this.stopped ? this.strikingFor('again') > 20 : finish > DEADLINE;
    return [
      late && 'ready',
      // Without a report at six, there are no payouts that could be right.
      ((off > limits.off && !this.addedTwice) || (this.time > DEADLINE && this.progress < 1)) && 'correct',
      speedMs > limits.speedMs && 'speed',
      // Somebody always starts a job twice, sooner or later.
      (this.addedTwice || (this.time > 15 && this.time < 30 && get(this.live, 'job', 'write') === 'add')) && 'twice',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches.filter((breach) => breach !== 'ready' || this.time >= DEADLINE);
  }
}
