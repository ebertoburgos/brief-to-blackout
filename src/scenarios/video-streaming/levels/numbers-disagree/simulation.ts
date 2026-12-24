import { JOB_MACHINE_PRICE } from '../../../../components/batch';
import { connected, has, type Design } from '../../../../engine/design';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { addMachines, setting } from '../../site';
import { comparesTotals, get, holdsBack, jobHours, kit, limits, MACHINES, refuses, usesChecks, type TruthMetrics } from './kit';

/** On a normal day, this share of the events comes twice, and this share comes a day late. */
const REPEATED = 0.005;
const LATE = 0.008;
const NO_REPORT_HOURS = 99;

/** Two numbers for the same thing, and money that depends on one of them. */
export class TruthRun extends IncidentRun<TruthMetrics> {
  protected readonly complaintTexts = {
    correct: '“I have counted it myself, and you pay me for the wrong number of plays.”',
    agree: '“My live counter and my payout say two different things. Which one is a lie?”',
    ready: '“It is noon, and I still have no payout.”',
    trace: '“You cannot show me where this number comes from? Then why should I believe it?”',
  };

  /** Without anything that looks for mistakes, the first sign of one is the damage. */
  private readonly notice = {
    registry: () => (has(this.live, 'registry') ? 15 : 0),
    totals: () => (comparesTotals(this.live) ? 15 : 0),
  };

  protected readonly incidents: Record<string, Incident> = {
    repeats: {
      on: 'job',
      title: 'Plays are counted twice',
      detail: 'Mobile networks are slow today. Phones get no answer in time, so they send the same events again.',
      seenBy: ['off', 'gap'],
      exposed: () => get(this.live, 'job', 'repeats') !== 'number',
      answers: [],
      changes: () => setting(this.target, 'job', { repeats: 'number' }, 'Drop events with a number that was seen before', 'and the job takes half as long again'),
    },
    renamed: {
      on: 'job',
      title: 'A fifth of the events has no watch time',
      detail:
        'The newest version of the app calls the field “duration” instead of “watch_time”. An AI assistant tidied up the names, and nobody noticed who else uses them.',
      seenBy: ['off', 'gap'],
      warning: this.notice.registry,
      exposed: () => !refuses(this.live),
      answers: [{ action: 'bothNames', name: 'Read both names, and count these days again', seconds: 10 }],
    },
    missing: {
      on: 'job',
      title: 'The report is ready, but a country is missing',
      detail: () =>
        `The job said that all went well. The files of one country were not there, and it did not mind.${comparesTotals(this.live) ? ' Your checks noticed that the total is too low.' : ''}`,
      seenBy: ['off', 'gap'],
      warning: this.notice.totals,
      answers: [{ action: 'addCountry', name: 'Fetch the missing files, and run the job again', seconds: 8 }],
    },
    sixMonths: {
      on: 'job',
      title: 'Six months have to be calculated again',
      detail: 'A lawyer found that one rule for payouts was wrong since summer. All of it must be done again, next to the work of each night.',
      seenBy: ['off', 'hours'],
      warning: 20,
      answers: [this.recalculate()],
      changes: () => addMachines(this.target, this.pending, 'job', MACHINES, 'machines', JOB_MACHINE_PRICE),
    },
    twoDays: {
      on: 'live',
      title: 'Two systems disagree about when a day ends',
      detail: 'The clocks changed last night. The live counts follow the local time, and the job follows the time of the data centre.',
      seenBy: ['gap'],
      warning: 12,
      answers: [{ action: 'oneClock', name: 'Use one clock everywhere, and local time only on screens', seconds: 6 }],
    },
    robots: {
      on: 'stream',
      title: 'A thousand phones watch one video all night',
      detail: 'They never pause and never sleep. Somebody is trying to earn money with plays that no person saw.',
      seenBy: ['off'],
      warning: this.notice.totals,
      answers: [{ action: 'setAside', name: 'Set these plays aside, and keep a list of them', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private recalculate() {
    const run = this;
    return {
      action: 'recalculate',
      get name() {
        return get(run.live, 'lake', 'raw') === 'keep' ? 'Calculate from the original events into a new table, then switch' : 'Repair six months of results by hand';
      },
      get seconds() {
        return get(run.live, 'lake', 'raw') === 'keep' ? 10 : 45;
      },
    };
  }

  protected advance() {}

  protected measure(): TruthMetrics {
    const { live } = this;
    const strategy = get<'count' | 'similar' | 'number'>(live, 'job', 'repeats');
    const repeated = REPEATED + (this.striking('repeats') ? 0.05 : 0);
    let off = strategy === 'number' ? 0 : strategy === 'similar' ? 0.004 : repeated;

    // Empty fields and strange totals can be caught before anybody is paid.
    const emptyFields = this.striking('renamed') ? 0.2 : 0;
    const strangeTotal = (this.striking('missing') ? 0.08 : 0) + (this.striking('robots') ? 0.06 : 0);
    const held = holdsBack(live) && ((emptyFields > 0 && usesChecks(live)) || (strangeTotal > 0 && comparesTotals(live)));
    if (!held) off += emptyFields + strangeTotal;
    if (this.striking('sixMonths')) off += 0.02;

    const counted = get<'count' | 'similar' | 'number'>(live, 'live', 'repeats');
    const liveOff = (counted === 'count' ? REPEATED : 0) + (get(live, 'live', 'late') === 'arrival' ? LATE : 0);
    const gap = liveOff + (this.striking('twoDays') ? 0.04 : 0) + (held ? 0 : emptyFields + strangeTotal);

    const doubled = this.active('sixMonths') && !this.solved('sixMonths') ? 1.4 : 1;
    const hours = connected(live, 'scheduler', 'job') ? jobHours(live) * doubled : NO_REPORT_HOURS;
    return { requests: 23000, speedMs: 700, errorRate: 0, off, gap, hours: held ? 2 * limits.hours : hours, held };
  }

  protected breaches() {
    const { off, gap, hours } = this.metrics;
    return [
      off > limits.off && 'correct',
      gap > limits.gap && 'agree',
      hours > limits.hours && 'ready',
      // Once, a creator asks how their number was made.
      this.time > 15 && this.time < 30 && get(this.live, 'lake', 'raw') !== 'keep' && 'trace',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
