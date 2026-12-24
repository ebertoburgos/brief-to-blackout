import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { SERVER_PRICE } from '../../../../components/learning';
import type { Size } from '../../../../components/server';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { addMachines, setting } from '../../site';
import {
  adviceFrom,
  get,
  kit,
  limits,
  MACHINES,
  MS_PER_VIDEO,
  PAGES,
  sameFacts,
  SHORT_LIST,
  usesRegistry,
  usesVectors,
  VIDEOS,
  type AdviceMetrics,
} from './kit';

/** The share of pages with a click, for each way of choosing videos. */
const CLICKS = { live: 0.15, lists: 0.13, popular: 0.06 };
/** Videos that one machine scores in a second, on all its processors together. */
const SCORES_PER_SECOND = 200 * SHORT_LIST;
/** What is left of the clicks if training and the page work out the same facts in their own ways. */
const OWN_FACTS = 0.65;
/** The same for a model that has learned nothing for months. */
const OLD_LESSONS = 0.65;
const PAGE_MS = 15;
const GIVE_UP_MS = 50;
/** A model that starts with a few people stays small for this long. */
const FEW_SECONDS = 30;

/** Nothing fails when a model is wrong. People only stop clicking. */
export class AdviceRun extends IncidentRun<AdviceMetrics> {
  protected readonly complaintTexts = {
    speed: '“The home page takes so long that I open another app.”',
    errors: '“Something went wrong. Again.”',
    useful: '“Why do you show me cartoons? I have never watched one.”',
    back: '“It has been showing me nonsense since this morning.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    twoVersions: {
      on: 'model',
      title: 'People click less, and nothing has failed',
      detail:
        'An AI assistant rewrote the code that works out “watched lately” for the home page. It now counts days, and the training still counts hours. So the model misunderstands every number.',
      seenBy: ['clicks'],
      exposed: () => adviceFrom(this.live) !== undefined && !sameFacts(this.live),
      detour: { name: 'Train the model again', seconds: 14, result: 'It learns the same facts as before, and the page still sends others.' },
      answers: [{ action: 'sameCode', name: 'Compare both versions, and repair the difference', seconds: 14 }],
    },
    worseModel: {
      on: 'model',
      title: 'Last night’s model is worse than the one before',
      detail: () =>
        `It learned from a day on which half of the events were missing.${
          this.startsSmall ? ' So far, only 5% of people get it.' : ''
        }${get(this.live, 'training', 'test') === 'compare' ? ' Your test noticed the difference.' : ''}`,
      seenBy: ['clicks'],
      warning: () => (get(this.live, 'training', 'test') === 'compare' ? 15 : 5),
      exposed: () => adviceFrom(this.live) !== undefined,
      hurts: () => this.metrics.pagesPerClick > limits.pagesPerClick,
      detour: { name: 'Train it a little longer', seconds: 15, result: 'It has now learned the wrong day by heart.' },
      answers: [this.goBack()],
    },
    slowModel: {
      on: 'model',
      title: 'The new model is better, and three times as slow',
      detail: 'It has many more layers. Each answer takes three times the work, and your machines were not planned for that.',
      seenBy: ['speed', 'modelLoad', 'errors'],
      warning: 15,
      exposed: () => adviceFrom(this.live) === 'live',
      hurts: () => this.metrics.speedMs > limits.speedMs || this.metrics.modelLoad >= 0.95,
      detour: { name: 'Give pages more time to wait', seconds: 10, result: 'The model answers, and people have left already.' },
      answers: [{ action: 'smaller', name: 'Use the small version that was made from it', seconds: 8 }],
      changes: () => addMachines(this.target, this.pending, 'model', MACHINES, 'machines', SERVER_PRICE),
    },
    oldModel: {
      on: 'training',
      title: 'The model does not know what people watch now',
      detail: 'The holidays started, and everybody watches different things. Your model still thinks that it is spring.',
      seenBy: ['clicks'],
      warning: 8,
      exposed: () => adviceFrom(this.live) !== undefined && get(this.live, 'training', 'often') === 'season',
      detour: { name: 'Show the same videos larger', seconds: 10, result: 'People still do not want them.' },
      answers: [{ action: 'trainNow', name: 'Train a new model now', seconds: 20 }],
      changes: () => setting(this.target, 'training', { often: 'day' }, 'Learn again every night, from now on', '$1.20 more per hour'),
    },
    newcomers: {
      on: 'viewers',
      title: 'New viewers see an empty page',
      detail: 'A campaign brings thousands of new people. The model knows nothing about them, so it has nothing to show.',
      seenBy: ['clicks'],
      warning: 15,
      detour: { name: 'Wait until they have watched something', seconds: 14, result: 'They have nothing to watch, so they leave.' },
      answers: [{ action: 'startPopular', name: 'Start with what is popular in their country, and learn from each click', seconds: 8 }],
    },
    oldIndex: {
      on: 'vectors',
      title: 'The vector index belongs to another model',
      detail: 'Each model places videos in its own way. The index still has the places of last month’s model, so it finds the wrong neighbours.',
      seenBy: ['clicks'],
      exposed: () => adviceFrom(this.live) !== undefined && usesVectors(this.live) && get(this.live, 'vectors', 'rebuild') === 'month',
      detour: { name: 'Look at twice as many neighbours', seconds: 12, result: 'They are twice as many wrong ones.' },
      answers: [{ action: 'rebuild', name: 'Build the index again for this model', seconds: 14 }],
      changes: () => setting(this.target, 'vectors', { rebuild: 'model' }, 'Build it together with each new model, from now on'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get startsSmall() {
    return usesRegistry(this.live) && get(this.live, 'models', 'rollout') === 'few';
  }
  private goBack() {
    const run = this;
    return {
      action: 'lastModel',
      get name() {
        return usesRegistry(run.live) ? 'Go back to the model of yesterday' : 'Train the model of yesterday again';
      },
      get seconds() {
        return usesRegistry(run.live) ? 5 : 45;
      },
    };
  }

  protected advance() {}

  protected measure(): AdviceMetrics {
    const { live } = this;
    const from = adviceFrom(live);
    const videos = usesVectors(live) ? SHORT_LIST : VIDEOS;
    const heavier = this.striking('slowModel') ? 3 : 1;
    const count = get<number>(live, 'model', 'count');

    const modelLoad = from === 'live' ? (PAGES * videos * heavier) / (count * SCORES_PER_SECOND) : from === 'lists' ? Math.min(0.9, 1.2 / count) : 0;
    const modelMs = from === 'live' ? videos * MS_PER_VIDEO * heavier * 0.5 * Math.max(1, slowdown(modelLoad) * 0.7) : 0;
    const gaveUp = from === 'live' && get(live, 'model', 'late') === 'popular' && modelMs > GIVE_UP_MS;

    const type = databaseTypes[get<DatabaseType | null>(live, 'results', 'type') ?? 'keyValue'];
    const listsLoad = from === 'lists' ? (PAGES * type.readCost) / databaseSizes.operationsPerSecond[get<Size>(live, 'results', 'size')] : 0;

    let clicks = from === undefined || gaveUp ? CLICKS.popular : CLICKS[from];
    if (from !== undefined && !gaveUp) {
      if (!sameFacts(live)) clicks *= OWN_FACTS;
      if (get(live, 'training', 'often') === 'season') clicks *= OLD_LESSONS;
      if (this.striking('twoVersions')) clicks *= 0.5;
      if (this.striking('worseModel')) clicks *= this.startsSmall && this.strikingFor('worseModel') < FEW_SECONDS ? 0.97 : 0.45;
      if (this.striking('oldModel')) clicks *= 0.6;
      if (this.striking('oldIndex')) clicks *= 0.4;
    }
    if (this.striking('newcomers')) clicks *= 0.6;

    const waits = gaveUp ? GIVE_UP_MS : modelMs;
    return {
      requests: PAGES,
      speedMs: Math.min(TIMEOUT_MS, PAGE_MS + waits + (from === 'lists' ? 20 * slowdown(listsLoad) : 0)),
      errorRate: Math.max(0, gaveUp ? 0 : 1 - 1 / Math.max(1, modelLoad), 1 - 1 / Math.max(1, listsLoad)),
      pagesPerClick: 1 / clicks,
      modelMs,
      modelLoad,
      listsLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, pagesPerClick } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      pagesPerClick > limits.pagesPerClick && 'useful',
      // Once in a while, somebody tries how fast you can go back.
      this.time > 15 && this.time < 30 && !usesRegistry(this.live) && 'back',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
