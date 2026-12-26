import { preparedAnswer } from '../../../../components/attacks';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { PARTITIONS, PROCESSOR_PRICE } from '../../../../components/stream';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { asksWhenInDoubt, get, hasFacts, kit, limits, PAYMENTS, PER_MODEL, PROCESSORS, REQUESTS, streamRoom, usesModel, usesRules, type ThiefMetrics } from './kit';
import { databaseLoad } from '../../company';

/** What thieves would take if nobody looked. */
const TRIED = 0.004;
/** The share of the thieves that each check finds. */
const RULES_FIND = { refuse: 0.6, ask: 0.6, pass: 0.25 };
/** Old facts that look new are worse than none: a stolen card seems to be quiet. */
const MODEL_FINDS = { fresh: 0.85, none: 0.6, misleading: 0.2 };
/** The share of honest people that each check refuses. */
const RULES_REFUSE = { refuse: 0.012, ask: 0.003, pass: 0 };
const MODEL_REFUSES = 0.003;
const A_DAY = 1440;
const PATIENCE_MS = 50;

/** Every payment is a question with two wrong answers: to trust a thief, and to refuse a friend. */
export class ThiefRun extends IncidentRun<ThiefMetrics> {
  /** Payments that the stream has not followed yet. */
  private behind = 0;

  protected readonly complaintTexts = {
    stolen: '“I never bought a chainsaw. Give me my money back!”',
    honest: '“I have paid here for years. Why am I a thief today?”',
    quick: '“It says ‘checking’, and it checks, and checks.”',
    explain: '“You refused me, and you cannot even tell me why?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    newTrick: {
      on: 'shoppers',
      title: 'Thieves have found a new trick',
      detail: 'They buy train tickets for $19, one minute before departure, and sell them at the station. To your checks, that looks like people in a hurry.',
      seenBy: ['stolen'],
      warning: 14,
      detour: { name: 'Be stricter about everything', seconds: 12, result: 'Many people in a hurry were refused. The thieves have noticed nothing.' },
      answers: [
        preparedAnswer('newRule', () => usesRules(this.live), ['Write a rule: three tickets with one card in an hour, and we ask', 7], ['Collect examples, and teach them to the model', 30]),
      ],
    },
    slowModel: {
      on: 'model',
      title: 'Your model needs 400 ms',
      detail: 'A colleague made it larger, and proud of it. It is a little better, and eight times slower. Every payment waits for it.',
      seenBy: ['decide', 'modelLoad'],
      warning: 11,
      exposed: () => usesModel(this.live) && get(this.live, 'model', 'late') === 'wait',
      detour: { name: 'Add app servers', seconds: 10, result: 'More servers are waiting for the same model now.' },
      answers: [{ action: 'smallerModel', name: 'Go back to the smaller model', seconds: 13 }],
      changes: () => setting(this.target, 'model', { late: 'rules' }, 'Wait 50 ms at most, and then decide without it'),
    },
    stale: {
      on: 'stream',
      title: '“The last ten minutes” are half an hour old',
      detail: 'A large shop started a sale, and there is twice as much to count. Your stream falls behind, and a card that was used in nine shops still looks new.',
      seenBy: ['factAge', 'streamLoad', 'stolen'],
      warning: 8,
      exposed: () => hasFacts(this.live),
      hurts: () => this.metrics.factAge > limits.factAge,
      detour: { name: 'Restart the stream processor', seconds: 12, result: 'It has forgotten where it was, and begins an hour ago.' },
      answers: [{ action: 'countLarge', name: 'Count only payments above $20 until the sale is over', seconds: 8 }],
      changes: () => this.moreStream(),
    },
    christmas: {
      on: 'shoppers',
      title: 'Two days before Christmas, everybody looks like a thief',
      detail: 'People buy things that they never buy, in shops where they have never been, and send them to other addresses. Your checks refuse them, one after the other.',
      seenBy: ['refused'],
      warning: 13,
      exposed: () => !asksWhenInDoubt(this.live),
      detour: { name: 'Switch all checks off until January', seconds: 10, result: 'The thieves have heard of it. They wish you a merry Christmas.' },
      answers: [{ action: 'giftSeason', name: 'Compare with last December, and not with last week', seconds: 12 }],
      changes: () => (usesRules(this.live) ? setting(this.target, 'rules', { doubt: 'ask' }, 'Ask for a code when in doubt, instead of refusing') : []),
    },
    badModel: {
      on: 'model',
      title: 'The new model does not like students',
      detail: 'It has learned that small payments at night are often stolen. So are pizzas, it thinks. It went live an hour ago, for everybody.',
      seenBy: ['refused'],
      warning: 13,
      exposed: () => usesModel(this.live),
      detour: { name: 'Teach it again with the same data', seconds: 14, result: 'It has learned the same thing again.' },
      answers: [{ action: 'oldModel', name: 'Go back to the old model, and try the new one on a few payments', seconds: 8 }],
    },
    lateComplaints: {
      on: 'shoppers',
      title: 'Your numbers look perfect, and they are not',
      detail: 'Owners of stolen cards complain weeks later. So this week always looks good. The complaints of last month are here now, and most of them are about one jewellery shop.',
      seenBy: ['stolen', 'refused'],
      warning: 14,
      detour: { name: 'Trust the numbers of this week', seconds: 10, result: 'They are still perfect. So are the thieves.' },
      answers: [{ action: 'lookBack', name: 'Judge your checks by payments of two months ago, and close that gap', seconds: 9 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** Whichever of the two is the narrower one can grow. */
  private moreStream() {
    const { target } = this;
    const partitions = get<number>(target, 'stream', 'partitions');
    const machines = addMachines(target, this.pending, 'processor', PROCESSORS, 'machines', PROCESSOR_PRICE);
    const next = PARTITIONS.find((value) => value > partitions);
    if (get<number>(target, 'processor', 'count') < partitions || !next) return machines;
    return setting(target, 'stream', { partitions: next }, `Divide the stream into ${next} partitions`, `$${((next - partitions) * 0.25).toFixed(2)} more per hour`);
  }

  private get busy() {
    return Math.min(0.94, 0.6 + this.time / 75);
  }
  private get toFollow() {
    return PAYMENTS * this.busy * (this.striking('stale') ? 2 : 1);
  }

  protected advance() {
    if (!hasFacts(this.live)) {
      this.behind = 0;
      return;
    }
    this.behind = Math.max(0, this.behind + (this.toFollow - streamRoom(this.live)) / TICKS_PER_SECOND);
    // Small payments are skipped, so it catches up at once.
    if (this.solved('stale')) this.behind = Math.min(this.behind, 100);
  }

  protected measure(): ThiefMetrics {
    const { live, busy } = this;
    const arriving = PAYMENTS * busy;
    const rules = usesRules(live) ? get<'refuse' | 'ask' | 'pass'>(live, 'rules', 'doubt') : null;
    const factAge = hasFacts(live) ? (this.behind / 100) * 2 : A_DAY;
    const facts = !hasFacts(live) || get(live, 'stream', 'key') === 'shop' ? 'none' : factAge > limits.factAge ? 'misleading' : 'fresh';

    const modelLoad = usesModel(live) ? (arriving * (this.striking('slowModel') ? 8 : 1)) / (get<number>(live, 'model', 'count') * PER_MODEL) : 0;
    const waits = get(live, 'model', 'late') === 'wait';
    const modelMs = usesModel(live) ? Math.min(1500, (this.striking('slowModel') ? 400 : 15 + 5 * slowdown(modelLoad))) : 0;
    // A model that nobody waits for does not decide anything.
    const modelWorks = usesModel(live) && (waits || modelMs <= PATIENCE_MS);

    const misses = (rules ? 1 - RULES_FIND[rules] : 1) * (modelWorks ? 1 - MODEL_FINDS[facts] : 1);
    const servers = (REQUESTS * busy) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const full = databaseLoad(kit, live, 'database', { reads: 250 * busy, writes: 100 * busy, searches: 10 });

    return {
      requests: arriving,
      speedMs: 0,
      errorRate: 0,
      stolen: TRIED * misses + (this.striking('newTrick') ? 0.0025 : 0) + (this.striking('lateComplaints') ? 0.0015 : 0),
      refused:
        (rules ? RULES_REFUSE[rules] : 0) + (modelWorks ? MODEL_REFUSES : 0) + (this.striking('christmas') ? 0.02 : 0) + (this.striking('badModel') ? 0.025 : 0),
      decideMs: Math.min(1500, 12 + 6 * slowdown(servers) + 6 * slowdown(full) + (rules ? 5 : 0) + (waits ? modelMs : Math.min(PATIENCE_MS, modelMs))),
      factAge,
      modelLoad,
      streamLoad: hasFacts(live) ? Math.max(this.toFollow / streamRoom(live), this.behind > 0 ? 1 : 0) : 0,
    };
  }

  protected breaches() {
    const { stolen, refused, decideMs } = this.metrics;
    // Once, somebody who was refused calls, and asks for the reason.
    const calls = this.time > 12 && this.time < 26;
    return [
      stolen > limits.stolen && 'stolen',
      refused > limits.refused && 'honest',
      decideMs > limits.decideMs && 'quick',
      calls && !(usesRules(this.live) && get(this.live, 'rules', 'reason') === 'save') && 'explain',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
