import { addMachines } from '../../../../components/server-group';
import { WORKER_PRICE } from '../../../../components/workers';
import { setting } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { asksOwners, BANK_LIMIT, DEADLINE, get, isWatched, kit, MACHINES, NEVER, PAYOUTS, PER_MACHINE, works, type PaydayMetrics } from './kit';

/** 14:00, and the four small runs. */
const ONE_RUN = 60;
const RUNS = [5, 45, 85, 125];
/** Payouts that people can look at in a minute. */
const PEOPLE = 50;
/** A bank that is called too often hangs up, and only this share gets through. */
const REFUSED = 0.25;
/** 15:30. */
const EARLY = 150;

/** What has left is gone. So everything has to be right before, and not after. */
export class PaydayRun extends IncidentRun<PaydayMetrics> {
  private progress = 0;
  private finishedAt: number | null = null;
  private stoppedOnce = false;

  protected readonly complaintTexts = {
    time: '“It is Friday, and I have to pay my own people. Where is my money?”',
    amount: '“You paid me twice. I have bought a boat.”',
    seen: '“That is not my account. That has never been my account!”',
    covered: '“You gave back $40,000 for a shop that closed yesterday?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    newAccount: {
      on: 'payout',
      title: '40 shops changed their bank account last night',
      detail: 'Did they? A false email from “your payment company” asked their owners to sign in. Today, the money of these shops goes to somebody else.',
      seenBy: ['unseen'],
      warning: 14,
      exposed: () => !asksOwners(this.live),
      detour: { name: 'Email the shops, and ask if it was them', seconds: 12, result: 'All of them answer “yes, that was us”. The thief reads their email as well.' },
      answers: [{ action: 'callOwners', name: 'Call these owners by phone, and hold their payouts until then', seconds: 13 }],
      changes: () => (has(this.target, 'approval') ? setting(this.target, 'approval', { fresh: 'wait' }, 'Wait 2 days after each change, and call the owner') : []),
    },
    restart: {
      on: 'payout',
      title: 'The payout job stopped, and is starting again',
      detail: 'It does not remember how far it got, so it begins with the first shop. The bank does not know either that it has seen these payouts before.',
      seenBy: ['wrong', 'progress'],
      warning: 10,
      exposed: () => get(this.live, 'payout', 'again') === 'start' && get(this.live, 'bankLink', 'id') === 'none',
      detour: { name: 'Let it run, and ask the shops to send the rest back', seconds: 12, result: 'Eleven shops did. The others are on the phone, or on a boat.' },
      answers: [{ action: 'askList', name: 'Stop it, ask the bank for a list, and leave out who is on it', seconds: 14 }],
      changes: () => [
        ...setting(this.target, 'payout', { again: 'last' }, 'Go on after the last shop that was paid'),
        ...setting(this.target, 'bankLink', { id: 'order' }, 'Send a number for each shop and day, so that the bank notices a repeat'),
      ],
    },
    fees: {
      on: 'payout',
      title: 'Shops get their sales, and you do not get your fee',
      detail: () =>
        `An AI assistant made the calculation simpler. It is now so simple that your 3% are missing, so every shop gets too much.${isWatched(this.live) ? ' The people at your approval noticed that all amounts are a little high.' : ''}`,
      seenBy: ['wrong', 'progress'],
      warning: () => (isWatched(this.live) ? 14 : 8),
      detour: { name: 'Take 6% tomorrow instead', seconds: 10, result: 'Your lawyer would like to talk to you about that idea.' },
      answers: [{ action: 'oldRelease', name: 'Stop the job, and go on with the version of yesterday', seconds: 8 }],
    },
    returned: {
      on: 'bank',
      title: '900 payouts come back',
      detail: 'The accounts were closed, or have a typing mistake. The bank returns the money, and your ledger still says that these shops have been paid.',
      seenBy: ['wrong', 'progress'],
      warning: 13,
      detour: { name: 'Send them again', seconds: 12, result: 'The accounts are still closed. They come back again.' },
      answers: [{ action: 'backToBalance', name: 'Put the money back into each balance, and ask these shops for a new account', seconds: 8 }],
    },
    refunds: {
      on: 'ledger',
      title: 'A shop closes, and all its customers want their money back',
      detail: 'It sold concert tickets, and there will be no concert. Yesterday, you paid out everything that it had.',
      seenBy: ['uncovered'],
      warning: 11,
      exposed: () => get(this.live, 'payout', 'reserve') === 'none',
      detour: { name: 'Tell the customers to ask the shop', seconds: 10, result: 'The shop is closed. The customers ask you, and then their banks do.' },
      answers: [{ action: 'nextPayouts', name: 'Take it from the payouts of its other shops', seconds: 14 }],
      changes: () => setting(this.target, 'payout', { reserve: 'part' }, 'Keep a part of each payout for refunds'),
    },
    closesEarly: {
      on: 'bank',
      title: 'The bank closes at 15:30 today',
      detail: 'Tomorrow is a holiday, and it was in a letter that nobody read. Whatever is not there by then, leaves in three days.',
      seenBy: ['finish', 'progress'],
      warning: 10,
      hurts: () => this.metrics.finish > EARLY,
      detour: { name: 'Ask the bank to stay open', seconds: 12, result: 'You are number 14 in the queue. You like the music.' },
      answers: [{ action: 'urgent', name: 'Send the rest as urgent payouts, which go out until 17:00', seconds: 9, price: '$0.10 for each payout' }],
      changes: () => this.faster(),
    },
    desk: {
      on: 'approval',
      title: '3,000 payouts wait for a person',
      detail: 'There was a sale at the weekend, so thousands of payouts are much larger than usual. Four people look at them, one by one.',
      seenBy: ['finish', 'progress'],
      warning: 8,
      exposed: () => isWatched(this.live) && this.progress < 1,
      detour: { name: 'Ask them to look faster', seconds: 10, result: 'They do. They have stopped reading.' },
      answers: [{ action: 'compareSales', name: 'Let a payout go if it fits the sales of that shop, and look at the rest', seconds: 9 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** More machines only help until the bank has enough. */
  private faster() {
    const prepared = get<number>(this.target, 'payout', 'count') * PER_MACHINE;
    if (prepared < BANK_LIMIT) return addMachines(this.target, this.pending, 'payout', MACHINES, 'machines', WORKER_PRICE);
    return get(this.live, 'bankLink', 'pace') === 'fast' ? setting(this.target, 'bankLink', { pace: 'limit' }, 'Stay just below the limit of the bank, so that it stops refusing') : [];
  }
  private get inRuns() {
    return get(this.live, 'scheduler', 'start') === 'runs';
  }
  /** The share that may be sent by now. */
  private get released() {
    if (!this.inRuns) return this.time >= ONE_RUN ? 1 : 0;
    return RUNS.filter((at) => this.time >= at).length / RUNS.length;
  }
  /** The share of all payouts that leaves each second, while the job runs. */
  private get perSecond() {
    const { live } = this;
    const prepared = get<number>(live, 'payout', 'count') * PER_MACHINE;
    let sent = get(live, 'bankLink', 'pace') === 'limit' ? Math.min(prepared, BANK_LIMIT) : prepared > BANK_LIMIT ? prepared * REFUSED : prepared;
    if (isWatched(live) && get(live, 'approval', 'hold') === 'all') sent = Math.min(sent, PEOPLE);
    if (this.striking('desk')) sent = Math.min(sent, 2 * PEOPLE);
    return sent / PAYOUTS;
  }

  protected advance() {
    const stop = this.event('restart');
    if (stop && !this.stoppedOnce && this.time >= stop.at) {
      this.stoppedOnce = true;
      // With a number for each payout, starting again only costs time.
      if (get(this.live, 'payout', 'again') === 'start') this.progress = 0;
    }
    if (!works(this.live)) return;
    if (this.progress < this.released) this.progress = Math.min(this.released, this.progress + this.perSecond / TICKS_PER_SECOND);
    if (this.progress >= 1) this.finishedAt ??= this.time;
  }

  private get finish() {
    if (this.finishedAt !== null) return this.finishedAt;
    if (!works(this.live)) return NEVER;
    const starts = this.inRuns ? RUNS : [ONE_RUN];
    // The last run cannot be done before it has begun.
    const left = (1 - this.progress) / this.perSecond;
    return Math.max(Math.max(this.time, starts[0]) + left, starts.at(-1)! + 1 / starts.length / this.perSecond);
  }

  protected measure(): PaydayMetrics {
    const { live } = this;
    return {
      requests: 0,
      speedMs: 0,
      errorRate: 0,
      progress: this.progress,
      finish: this.finish,
      wrong: (this.striking('restart') ? 600 : 0) + (this.striking('fees') ? 700 : 0) + (this.striking('returned') ? 60 : 0),
      unseen: (isWatched(live) ? 0 : 2000) + (this.striking('newAccount') ? 9000 : 0),
      uncovered: this.striking('refunds') ? 8000 : 0,
    };
  }

  protected breaches() {
    const { finish, wrong, unseen, uncovered } = this.metrics;
    // Once, a shopper sends back what was sold last week.
    const goodsBack = this.time > 8 && this.time < 22 && get(this.live, 'payout', 'reserve') === 'none';
    return [
      finish > DEADLINE && 'time',
      wrong > 0 && 'amount',
      unseen > 0 && 'seen',
      (uncovered > 0 || goodsBack) && 'covered',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
