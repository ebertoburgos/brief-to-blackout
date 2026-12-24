import { database } from '../../../../components/database';
import { featureStore, modelRegistry, modelServer, trainingJob, vectorIndex } from '../../../../components/learning';
import { monitoring } from '../../../../components/monitoring';
import { users } from '../../../../components/users';
import type { Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring, errorSignal, speedSignal } from '../../site';

export interface AdviceMetrics extends Metrics {
  /** How many home pages it takes to get one click. */
  pagesPerClick: number;
  modelMs: number;
  modelLoad: number;
  listsLoad: number;
}

export const PAGES = 1000;
export const VIDEOS = 100_000;
export const SHORT_LIST = 500;
/** What scoring one video takes. */
export const MS_PER_VIDEO = 0.05;
export const limits = { speedMs: 100, errorRate: 0.01, pagesPerClick: 10 };
export const MACHINES = [2, 4, 6, 8, 10, 14];

const signals: Record<string, Signal<AdviceMetrics>> = {
  speed: speedSignal(limits.speedMs),
  errors: errorSignal(limits.errorRate),
  clicks: {
    name: 'Home pages for one click',
    short: 'For a click',
    on: 'viewers',
    value: (m) => m.pagesPerClick,
    text: (m) => `${m.pagesPerClick.toFixed(1)} pages`,
    limit: () => limits.pagesPerClick,
  },
  modelLoad: load('Load of the model servers', 'Load', 'model', (m) => m.modelLoad),
  listsLoad: load('Load of the results database', 'Load', 'results', (m) => m.listsLoad),
};

const results = database({
  name: 'Results database',
  summary: 'Can hold a finished list for each viewer.',
  chooserTitle: 'Choose a database for a finished list per viewer',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
  rank: 50,
  spot: { x: 640, y: 300 },
});

export const kit: Kit = {
  components: {
    viewers: users('Home pages', 'Every viewer opens the home page first, and decides within seconds whether to stay.', '1,000 per second', { spot: { x: 220, y: 300 }, rank: 38 }),
    lake: {
      ...users('Data lake', 'What everybody watched, and what they skipped. It comes from the levels before.', 'A year of plays', { spot: { x: 0, y: 100 }, rank: 10 }),
      icon: 'lake',
    },
    features: featureStore(),
    training: trainingJob(),
    models: modelRegistry(),
    model: modelServer({
      counts: MACHINES,
      facts: () => [
        { name: 'One video', value: `${MS_PER_VIDEO} ms to score` },
        { name: 'One machine', value: '200 pages per second, with 500 videos each' },
      ],
    }),
    vectors: vectorIndex(),
    results: { ...results, fields: results.fields.filter((field) => field.key !== 'space') },
    monitoring: monitoring(['speed', 'clicks', 'modelLoad'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('lake', 'training', 'a year of plays'),
    way('lake', 'features', 'what each viewer watched'),
    way('features', 'training', 'facts about viewers', 'optional'),
    way('features', 'model', 'facts about viewers', 'optional'),
    way('training', 'models', 'each new model'),
    way('training', 'model', 'each new model'),
    way('models', 'model', 'the model to use'),
    way('model', 'vectors', 'the question which videos are similar', 'optional'),
    way('model', 'results', 'a list for every viewer', 'optional'),
    way('viewers', 'model', 'the question what to watch'),
    way('viewers', 'results', 'the question what to watch'),
  ],
  connected(design, { from, to }) {
    const { connections } = design;
    // The registry decides which model is used, so the training job no longer replaces it directly.
    if ((from === 'models' || to === 'models') && connected(design, 'training', 'models') && connected(design, 'models', 'model'))
      return { ...design, connections: connections.filter((link) => !(link.from === 'training' && link.to === 'model')) };
    // A page asks one place for its list.
    if (from === 'viewers') return { ...design, connections: connections.filter((link) => link.from !== 'viewers' || link.to === to) };
    return design;
  },
  holdsData: (design, id) => id === 'results' && design.connections.some((link) => link.to === id),
  check(design) {
    const check = checkWiring(kit, design, []);
    if (check.blocking) return check;
    if (!adviceFrom(design)) return { blocking: false, text: 'For now, everybody sees the same popular videos' };
    if (has(design, 'models') && connected(design, 'training', 'model')) return { blocking: false, text: 'New models go around your model registry' };
    if (has(design, 'features') && !sameFacts(design)) return { blocking: false, text: 'Training and the model server do not both use your feature store' };
    return check;
  },
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
export const usesRegistry = (design: Design) =>
  connected(design, 'training', 'models') && connected(design, 'models', 'model') && !connected(design, 'training', 'model');
const hasModel = (design: Design) => connected(design, 'lake', 'training') && (usesRegistry(design) || connected(design, 'training', 'model'));
/** How a page gets its recommendations: from the model right away, or from a list that was made last night. */
export function adviceFrom(design: Design): 'live' | 'lists' | undefined {
  if (!has(design, 'model') || !hasModel(design)) return undefined;
  const live = get(design, 'model', 'when') === 'live';
  if (live && connected(design, 'viewers', 'model')) return 'live';
  if (!live && connected(design, 'viewers', 'results') && connected(design, 'model', 'results')) return 'lists';
  return undefined;
}
export const usesVectors = (design: Design) => connected(design, 'model', 'vectors');
export const sameFacts = (design: Design) => connected(design, 'features', 'training') && connected(design, 'features', 'model');
