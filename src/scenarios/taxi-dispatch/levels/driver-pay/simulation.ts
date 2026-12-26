import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { calculates, checked, DEADLINE, get, holds, kit, limits, NEVER, pays, type PayMetrics } from './kit';

/** 00:30, and 01:15, when the day is over in the last city. */
const CLOCK_START = 20;
const COMPLETE_AT = 50;
/** Seconds of the run that one machine would need for everything. */
const WORK_SECONDS = 800;
/** The largest taxi company has this share of all rides. */
const LARGEST = 0.3;
/** Seconds that all payments take, at the pace that the payment company allows. */
const PAY_SECONDS = 50;
const LEDGER_WRITES = 300;
/** A company that is called too often answers only this share of the calls. */
const REFUSED = 0.25;

/** One night in which the money has to be right, and not only on time. */
export class PayRun extends IncidentRun<PayMetrics> {
  private progress = 0;
  private paid = 0;
  private startedAt: number | null = null;
  /** The rides of cities where the day was not over yet. */
  private missesRides = false;
  private addedTwice = false;
  private stoppedOnce = false;

  protected readonly complaintTexts = {
    done: '“It is Friday morning, and my account is empty.”',
    exact: '“I drove 31 rides, and you paid for 29.”',
    match: '“You paid out more than you earned? How did nobody see that?”',
    proof: '“You changed my pay of last week, and you cannot tell me why.”',
    twice: '“I got the same payment twice. Do I have to send it back?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    winter: {
      on: 'rides',
      title: 'Tonight, one hour happens twice',
      detail: 'The clocks go back tonight. After 02:59 it is 02:00 again, so rides of two different hours look the same, and half of them get dropped as repeats.',
      seenBy: ['wrong', 'progress'],
      warning: 18,
      detour: { name: 'Drop nothing tonight', seconds: 12, result: 'Now the real repeats are paid as well.' },
      answers: [{ action: 'worldClock', name: 'Compare rides by world time, which has no summer and winter', seconds: 8 }],
    },
    release: {
      on: 'job',
      title: 'Amounts are a few cents off',
      detail: () =>
        `An AI assistant rewrote the calculation. It stores money as decimal fractions, which a computer cannot hold exactly, so the totals drift.${
          checked(this.live) ? ' Your checks noticed that the total does not match.' : ''
        }`,
      seenBy: ['wrong', 'progress'],
      warning: () => (checked(this.live) ? 16 : 5),
      detour: { name: 'Correct the amounts that look strange', seconds: 14, result: 'The others are wrong as well, just by less.' },
      answers: [{ action: 'wholeCents', name: 'Go back to counting in whole cents, and add up again', seconds: 9 }],
    },
    refund: {
      on: 'ledger',
      title: 'Riders get money back for rides that are already in the book',
      detail: 'A road was closed, and 400 riders paid for a detour. The drivers of these rides have been paid for them in part.',
      seenBy: ['wrong', 'finish', 'ledgerLoad'],
      warning: 15,
      exposed: () => calculates(this.live),
      detour: { name: 'Change the old amounts', seconds: 12, result: 'Now the book of last week no longer matches what you paid.' },
      answers: [{ action: 'correctingLine', name: 'Add a line for each difference, and settle it in this payment', seconds: 8 }],
    },
    noAnswer: {
      on: 'partner',
      title: 'A few thousand payments got no answer',
      detail: 'Did these drivers get their money, and only the answer got lost? Your connector tries them all again.',
      seenBy: ['wrong', 'finish'],
      warning: 10,
      exposed: () => pays(this.live) && get(this.live, 'partner', 'id') === 'none',
      detour: { name: 'Send all of them once more, to be sure', seconds: 12, result: 'Now even more drivers were paid twice.' },
      answers: [{ action: 'askList', name: 'Stop, and compare with the list of the payment company', seconds: 12 }],
      changes: () => setting(this.target, 'partner', { id: 'order' }, 'Send a payment number, so that they can notice repeats'),
    },
    rerun: {
      on: 'job',
      title: 'The job failed halfway, and starts again',
      detail: 'It stopped on a broken record. Half of the amounts are in the book already, and the job begins from the start.',
      seenBy: ['progress', 'wrong', 'finish'],
      warning: 8,
      exposed: () => calculates(this.live) && get(this.live, 'job', 'write') === 'add',
      detour: { name: 'Delete the whole book of this month', seconds: 14, result: 'Now the days before are gone as well.' },
      answers: [{ action: 'removeHalf', name: 'Find the lines of the first try, and take them out', seconds: 12 }],
      changes: () => setting(this.target, 'job', { write: 'replace' }, 'Replace everything of the day when a job runs again'),
    },
    largeCompany: {
      on: 'job',
      title: 'One machine works, and the others wait for it',
      detail: 'One company owns 3 in 10 of all taxis, and a single machine has to add up all of its rides.',
      seenBy: ['busiest', 'progress', 'finish'],
      warning: 8,
      exposed: () => calculates(this.live) && get(this.live, 'job', 'key') === 'company',
      hurts: () => this.metrics.finish > DEADLINE,
      detour: { name: 'Add machines', seconds: 14, result: 'They wait for the same machine as the others.' },
      answers: [],
      changes: () => setting(this.target, 'job', { key: 'driver' }, 'Divide the work by driver'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get start() {
    if (!calculates(this.live)) return NEVER;
    return get(this.live, 'scheduler', 'start') === 'complete' ? COMPLETE_AT : CLOCK_START;
  }
  private get busiest() {
    return get(this.live, 'job', 'key') === 'company' ? Math.max(1, LARGEST * get<number>(this.live, 'job', 'count')) : 1;
  }
  /** Seconds that the whole calculation takes. */
  private get jobSeconds() {
    return (WORK_SECONDS / get<number>(this.live, 'job', 'count')) * this.busiest;
  }
  private get ledgerLoad() {
    const type = databaseTypes[get<DatabaseType | null>(this.live, 'ledger', 'type') ?? 'relational'];
    return calculates(this.live) ? (LEDGER_WRITES * type.writeCost + 50 * type.readCost) / databaseSizes.operationsPerSecond[get<Size>(this.live, 'ledger', 'size')] : 0;
  }
  /** Seconds that all payments take now. A ledger that is full slows them down. */
  private get paySeconds() {
    const refused = get(this.live, 'partner', 'pace') === 'fast' ? REFUSED : 1;
    return (PAY_SECONDS / refused) * Math.max(1, this.ledgerLoad);
  }
  private get someWrong() {
    return this.striking('winter') || this.striking('release') || this.striking('refund') || this.addedTwice;
  }

  protected advance() {
    const { live, time } = this;
    if (this.startedAt === null && time >= this.start) {
      this.startedAt = time;
      this.missesRides = time < COMPLETE_AT;
    }
    if (this.striking('rerun') && !this.stoppedOnce) {
      this.stoppedOnce = true;
      this.addedTwice = true;
      this.progress = Math.min(this.progress, 0.5);
    }
    if (this.solved('rerun') || get(live, 'job', 'write') === 'replace') this.addedTwice = false;
    if (this.startedAt === null) return;
    if (calculates(live)) this.progress = Math.min(1, this.progress + 1 / (this.jobSeconds * TICKS_PER_SECOND));
    // Checks that may hold the payments back keep a wrong amount from leaving the house.
    const held = holds(live) && this.someWrong;
    if (pays(live) && this.progress >= 1 && !held) this.paid = Math.min(1, this.paid + 1 / (this.paySeconds * TICKS_PER_SECOND));
  }

  protected measure(): PayMetrics {
    const { live, time, progress, paid } = this;
    let finish = NEVER;
    if (paid >= 1) finish = Math.min(time, DEADLINE);
    else if (pays(live)) finish = Math.max(time, this.startedAt ?? this.start) + (1 - progress) * this.jobSeconds + (1 - paid) * this.paySeconds;

    let wrong = 0;
    if (this.missesRides) wrong += 0.3;
    if (calculates(live) && progress > 0 && get(live, 'job', 'cents') === 'each') wrong += 0.4;
    if (this.striking('winter')) wrong += 0.05;
    if (this.striking('release')) wrong += 0.6;
    if (this.striking('refund')) wrong += 0.004;
    if (this.striking('noAnswer')) wrong += 0.03;
    if (this.addedTwice) wrong += 0.5;
    return {
      requests: 60,
      speedMs: 40,
      errorRate: 0,
      progress,
      paid,
      finish,
      wrong: Math.min(1, wrong),
      ledgerLoad: this.ledgerLoad,
      busiest: this.busiest,
    };
  }

  protected breaches() {
    const { finish, wrong } = this.metrics;
    const once = (from: number) => this.time > from && this.time < from + 10;
    return [
      finish > DEADLINE && 'done',
      (wrong > limits.wrong || (this.time > DEADLINE && this.paid < 1)) && 'exact',
      // Finance tries it out once: a wrong total goes in, and must not come out.
      once(12) && !holds(this.live) && 'match',
      once(12) && get(this.live, 'ledger', 'entries') === 'change' && 'proof',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    const feelings = breaches.filter((breach) => breach !== 'done' || this.time >= DEADLINE);
    return this.striking('noAnswer') ? [...feelings.filter((feeling) => feeling !== 'exact'), 'twice'] : feelings;
  }
}
