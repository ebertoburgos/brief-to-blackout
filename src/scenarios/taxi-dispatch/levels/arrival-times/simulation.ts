import { preparedAnswer } from '../../../../components/attacks';
import { SERVER_PRICE } from '../../../../components/learning';
import { ROUTE_PRICE } from '../../../../components/route-engine';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { corrects, get, kit, limits, MODELS, PER_MODEL, PER_ROADS, REQUESTS, ROADS, routes, sameFacts, usesRegistry, usesRoads, type ArrivalMetrics } from './kit';

/** Minutes that a promise is off, for each way of making it. */
const OFF = { line: 6, limits: 3.8, live: 2.5, corrected: 1.3 };
const WAIT = { nearest: 6.6, group: 5.2 };
const GIVE_UP_MS = 100;
/** Work for a server: one position update is 1. */
const QUESTION_WORK = 6;

/** A promise about the future. It is never exactly right, so the question is how wrong it may be. */
export class ArrivalRun extends IncidentRun<ArrivalMetrics> {
  protected readonly complaintTexts = {
    speed: '“I only want to know how long it takes. How long does that take?”',
    errors: '“Arrives in: unknown.”',
    right: '“It said 4 minutes. That was 15 minutes ago.”',
    wait: '“There are taxis everywhere, and each of them drives past me to somebody else.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    bridge: {
      on: usesRoadsPart,
      title: 'The main bridge is closed',
      detail: () =>
        get(this.live, 'roads', 'traffic') === 'live'
          ? 'No car drives over it, so your live traffic has nothing to report. Soon it will think that the bridge is empty, and send everybody there.'
          : 'Your map does not know that. It sends every taxi to the bridge, where they turn around.',
      seenBy: ['off', 'wait'],
      warning: () => (get(this.live, 'roads', 'traffic') === 'live' ? 14 : 4),
      exposed: () => usesRoads(this.live),
      detour: { name: 'Add machines to the route engine', seconds: 14, result: 'It finds the wrong way faster now.' },
      answers: [{ action: 'closeRoad', name: 'Mark the bridge as closed on the map', seconds: 6 }],
    },
    newModel: {
      on: 'model',
      title: 'Last night’s model promises too much',
      detail: () =>
        `It learned from a public holiday with empty streets, and today is a Monday.${
          usesRegistry(this.live) && get(this.live, 'models', 'rollout') === 'few' ? ' So far, only one small city uses it.' : ''
        }${get(this.live, 'training', 'test') === 'compare' ? ' Your test noticed the difference.' : ''}`,
      seenBy: ['off'],
      warning: () => (usesRegistry(this.live) && get(this.live, 'models', 'rollout') === 'few' ? 20 : get(this.live, 'training', 'test') === 'compare' ? 14 : 5),
      exposed: () => corrects(this.live),
      detour: { name: 'Train it a little longer', seconds: 15, result: 'It now knows that holiday by heart.' },
      answers: [preparedAnswer('lastModel', () => usesRegistry(this.live), ['Go back to the model of yesterday', 5], ['Train the model of yesterday again', 40])],
    },
    snow: {
      on: 'riders',
      title: 'It snows, for the first time in ten years',
      detail: 'Everything takes twice as long. Your numbers come from two years of trips, and there is no snow in them.',
      seenBy: ['off'],
      warning: 16,
      detour: { name: 'Train again on the data you have', seconds: 15, result: 'There was no snow in it before, and there is none now.' },
      answers: [{ action: 'widerPromise', name: 'Add time to every promise, and show a range: “12 to 20 minutes”', seconds: 8 }],
    },
    release: {
      on: 'app',
      title: 'Taxis are expected from the middle of the sea',
      detail: 'An AI assistant cleaned up the code, and swapped north and east. The numbers still look like places, so no test complained.',
      seenBy: ['off', 'errors'],
      warning: 14,
      detour: { name: 'Leave out all taxis that are in the sea', seconds: 13, result: 'Now there are no taxis left.' },
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 7 }],
    },
    slowModel: {
      on: 'model',
      title: 'The model has become slow',
      detail: 'The new version looks at every crossing on the way. It is a little better, and five times as slow.',
      seenBy: ['speed', 'modelLoad', 'errors'],
      warning: 14,
      exposed: () => corrects(this.live) && get(this.live, 'model', 'late') === 'wait',
      hurts: () => this.metrics.speedMs > limits.speedMs || this.metrics.modelLoad >= 0.95,
      detour: { name: 'Let riders wait a little longer', seconds: 12, result: 'They ask a second time, so there are twice as many questions.' },
      answers: [{ action: 'smallModel', name: 'Use the smaller version of it', seconds: 7 }],
      changes: () => [
        ...setting(this.target, 'model', { late: 'roads' }, 'Do not wait for it longer than 100 ms'),
        ...addMachines(this.target, this.pending, 'model', MODELS, 'model servers', SERVER_PRICE),
      ],
    },
    towers: {
      on: 'riders',
      title: 'Between tall buildings, positions jump',
      detail: 'Glass walls reflect the satellite signal. Taxis seem to stand on the other side of the river, which is ten minutes away by car.',
      seenBy: ['off', 'wait'],
      warning: 16,
      detour: { name: 'Ask phones for a position more often', seconds: 12, result: 'You get more wrong positions than before.' },
      answers: [{ action: 'followStreets', name: 'Compare each position with the streets, and with the one before it', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): ArrivalMetrics {
    const { live } = this;
    const busyness = Math.min(1, 0.6 + this.time / 60);
    const asked = routes(live) * busyness;
    const roads = usesRoads(live);
    const model = corrects(live);
    const serverLoad = (REQUESTS * busyness * QUESTION_WORK) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const roadsLoad = roads ? asked / (get<number>(live, 'roads', 'count') * PER_ROADS) : 0;
    const heavier = this.striking('slowModel') ? 5 : 1;
    const modelLoad = model ? (Math.min(asked, REQUESTS * 10) * heavier) / (get<number>(live, 'model', 'count') * PER_MODEL) : 0;

    const modelMs = 25 * heavier * slowdown(modelLoad);
    const leftOut = model && get(live, 'model', 'late') === 'roads' && modelMs > GIVE_UP_MS;
    const waits = !model ? 0 : leftOut ? GIVE_UP_MS : modelMs;

    let off = !roads ? OFF.line : OFF[get<'limits' | 'live'>(live, 'roads', 'traffic')];
    if (model && !leftOut) {
      off *= OFF.corrected / OFF.live;
      if (!sameFacts(live)) off += 0.9;
      if (get(live, 'training', 'often') === 'season') off += 0.4;
      if (this.striking('newModel')) off += 3;
    }
    if (this.striking('bridge')) off += 3;
    if (this.striking('snow')) off += 7;
    if (this.striking('release')) off += 20;
    if (this.striking('towers')) off += 3;
    let wait = WAIT[get<'nearest' | 'group'>(live, 'app', 'match')];
    if (!roads) wait += 1.5;
    if (this.striking('bridge') || this.striking('towers')) wait += 1.5;

    return {
      requests: REQUESTS * busyness,
      speedMs: Math.min(TIMEOUT_MS, 20 * slowdown(serverLoad) + (roads ? 40 * slowdown(roadsLoad) : 0) + waits),
      errorRate: 1 - served(serverLoad) * served(roadsLoad) * (leftOut ? 1 : served(modelLoad)),
      off,
      wait,
      serverLoad,
      roadsLoad,
      modelLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, off, wait } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      off > limits.off && 'right',
      wait > limits.wait && 'wait',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
void ROADS;
void ROUTE_PRICE;
