import { preparedAnswer } from '../../../../components/attacks';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { checked, DEADLINE, get, holds, kit, limits, NEVER, works, type MatchMetrics } from './kit';

/** 06:00 on the clock, the usual moment of the file, and the moment on a bad day. */
const CLOCK_START = 30;
const FILE_AT = 18;
const LATE_FILE_AT = 85;
/** Seconds of the run that one machine would need for everything. */
const WORK_SECONDS = 800;
/** The largest shop has this share of all payments, and once a year much more. */
const LARGEST = 0.12;
const LARGEST_ON_SALE = 0.45;
/** What finds no partner even on a good day. */
const ALWAYS = 0.0005;
/** Work that a corrected file adds. */
const CORRECTED = 0.5;

/** One morning. The bank does nothing wrong, and still nothing fits. */
export class MatchRun extends IncidentRun<MatchMetrics> {
  private progress = 0;
  private finishedAt: number | null = null;
  private readCorrection = false;

  protected readonly complaintTexts = {
    ready: '“It is nine o’clock, and I have an empty page.”',
    match: '“You want me to look at 80,000 payments? Today?”',
    reason: '“We are $41,000 apart, and nobody knows why.”',
    both: '“This shopper’s money never reached the bank. Since April!”',
  };

  protected readonly incidents: Record<string, Incident> = {
    lateFile: {
      on: 'bank',
      title: 'The file of the bank is not there',
      detail: () =>
        get(this.live, 'scheduler', 'start') === 'clock'
          ? 'The bank has a problem of its own, and will send it an hour later. Your job starts at 06:00 all the same, finds nothing, and calls every payment a mistake.'
          : 'The bank has a problem of its own, and will send it an hour later.',
      seenBy: ['finish', 'progress', 'unmatched'],
      warning: 18,
      exposed: () => get(this.live, 'scheduler', 'start') === 'clock',
      detour: { name: 'Use the file of yesterday', seconds: 12, result: 'It matches perfectly. With yesterday.' },
      answers: [{ action: 'startLater', name: 'Stop the job, and start it when the file is there', seconds: 9 }],
      changes: () => setting(this.target, 'scheduler', { start: 'complete' }, 'Start when the file is complete, and not at a fixed time'),
    },
    hundred: {
      on: 'storage',
      title: 'According to the bank, you are a hundred times richer',
      detail: () =>
        `The bank now writes amounts in cents, and did not tell you. $10 is read as $1,000, and nothing matches any more.${checked(this.live) ? ' Your checks noticed that the totals are far apart.' : ''}`,
      seenBy: ['unmatched', 'open', 'progress'],
      warning: () => (holds(this.live) ? 22 : checked(this.live) ? 14 : 8),
      detour: { name: 'Accept every difference below $10', seconds: 12, result: 'The large ones are still there, and now you do not see the small ones.' },
      answers: [
        preparedAnswer('readCents', () => holds(this.live), ['Read the new column, and let the result go', 8], ['Read the new column, and take back the report that is already out', 17]),
      ],
    },
    twice: {
      on: 'storage',
      title: 'The bank sent the same file twice',
      detail: 'Somebody at the bank pressed the button again, to be safe. Every payment is in your storage two times, and half of them have no partner.',
      seenBy: ['open', 'unmatched'],
      warning: 11,
      exposed: () => get(this.live, 'storage', 'again') === 'add',
      detour: { name: 'Ask the bank which file is right', seconds: 12, result: 'Both of them are right. They are the same.' },
      answers: [{ action: 'removeSecond', name: 'Find the lines of the second file, and take them out', seconds: 14 }],
      changes: () => setting(this.target, 'storage', { again: 'replace' }, 'Let a file replace the one of the same day'),
    },
    dropped: {
      on: 'job',
      title: '3,100 lines of the bank have disappeared',
      detail: 'An AI assistant made the job more robust. When it does not understand a line, it now skips it, and says nothing. The report looks better than ever.',
      seenBy: ['open', 'unmatched', 'progress'],
      warning: 13,
      detour: { name: 'Add what is missing as one line, called “other”', seconds: 10, result: 'The total is right now. Nobody can say what “other” is.' },
      answers: [{ action: 'countSkipped', name: 'Go back a version, and put lines that it cannot read on a list', seconds: 8 }],
    },
    largeShop: {
      on: 'job',
      title: 'One machine works, and all others wait for it',
      detail: 'A shop had a sale, and made nearly half of all payments yesterday. You divide the work by shop, so one machine has all of them.',
      seenBy: ['busiest', 'finish', 'progress'],
      warning: 8,
      exposed: () => get(this.live, 'job', 'key') === 'shop' && this.progress < 1,
      detour: { name: 'Add machines', seconds: 10, result: 'They have nothing to do either.' },
      answers: [{ action: 'splitShop', name: 'Divide the payments of that shop over ten machines', seconds: 10 }],
      changes: () => setting(this.target, 'job', { key: 'payment' }, 'Divide the work by payment number'),
    },
    corrected: {
      on: 'bank',
      title: 'The bank sends a corrected file',
      detail: 'It forgot one card company this morning. What you have matched so far was only a part of the truth.',
      seenBy: ['progress', 'open', 'unmatched'],
      warning: 13,
      detour: { name: 'Leave it for tomorrow', seconds: 10, result: 'Tomorrow has a file of its own, and today is still wrong.' },
      answers: [{ action: 'onlyChanged', name: 'Match only the lines that are new or different', seconds: 9 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get fileAt() {
    return this.event('lateFile') && this.time >= this.event('lateFile')!.at ? LATE_FILE_AT : FILE_AT;
  }
  private get startAt() {
    const { live } = this;
    if (get(live, 'scheduler', 'start') === 'complete' || this.event('lateFile')) return Math.max(this.fileAt, FILE_AT);
    return CLOCK_START;
  }
  private get isStuck() {
    return this.striking('lateFile');
  }
  private get busiest() {
    const machines = get<number>(this.live, 'job', 'count');
    if (get(this.live, 'job', 'key') === 'payment') return 1;
    return Math.max(1, (this.striking('largeShop') ? LARGEST_ON_SALE : LARGEST) * machines);
  }
  private get perSecond() {
    return get<number>(this.live, 'job', 'count') / WORK_SECONDS / this.busiest;
  }
  private get isRunning() {
    return works(this.live) && !this.isStuck && this.time >= this.startAt && this.progress < 1;
  }

  protected advance() {
    if (this.solved('corrected') && !this.readCorrection && this.event('corrected')) {
      this.readCorrection = true;
      if (this.progress >= 1) this.progress = 1 - CORRECTED * 0.2;
    }
    if (this.isRunning) this.progress = Math.min(1, this.progress + this.perSecond / TICKS_PER_SECOND);
    if (this.progress >= 1) this.finishedAt ??= this.time;
  }

  protected measure(): MatchMetrics {
    const { live, progress } = this;
    const isDone = this.finishedAt !== null;
    const finish = isDone ? this.finishedAt! : !works(live) || this.isStuck ? NEVER : Math.max(this.time, this.startAt) + (1 - progress) / this.perSecond;

    let unmatched = ALWAYS;
    if (get(live, 'job', 'match') === 'single') unmatched += 0.6;
    if (get(live, 'job', 'open') === 'error') unmatched += 0.004;
    if (this.isStuck || this.striking('hundred')) unmatched = 1;
    if (this.striking('twice')) unmatched = Math.max(unmatched, 0.5);
    if (this.striking('corrected')) unmatched += 0.05;

    let open = 0;
    // The costs of the bank, and the payments of 23:59, look like mistakes to a job that does not know about them.
    if (get(live, 'job', 'match') === 'single') open += 30;
    if (get(live, 'job', 'open') === 'error') open += 32_000;
    if (this.striking('dropped')) open += 3100;
    if (this.striking('hundred') || this.striking('twice')) open += 8_000_000;
    if (this.striking('corrected')) open += 400_000;
    return { requests: 0, speedMs: 0, errorRate: 0, progress, finish, matched: Math.max(0, 1 - unmatched), open, busiest: this.busiest };
  }

  protected breaches() {
    const { finish, matched, open } = this.metrics;
    return [
      finish > DEADLINE && 'ready',
      matched < limits.matched && 'match',
      open > 0 && 'reason',
      // Once, somebody asks for a payment that the bank never got.
      this.time > 10 && this.time < 24 && get(this.live, 'job', 'compare') === 'bank' && 'both',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
