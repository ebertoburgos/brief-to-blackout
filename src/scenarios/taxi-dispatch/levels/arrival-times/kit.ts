import { choice } from '../../../../components/choice';
import { featureStore, modelRegistry, modelServer, SERVER_PRICE, trainingJob } from '../../../../components/learning';
import { monitoring } from '../../../../components/monitoring';
import { routeEngine } from '../../../../components/route-engine';
import { countField } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, milliseconds, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, reader } from '../../city';

export interface ArrivalMetrics extends Metrics {
  /** Minutes between the promise and the taxi, on average. */
  off: number;
  /** Minutes that a rider waits for a taxi, on average. */
  wait: number;
  serverLoad: number;
  roadsLoad: number;
  modelLoad: number;
}

export const REQUESTS = 500;
export const NEARBY = { all: 200, few: 10 };
/** Routes that one machine works out each second, and answers that one machine of the model gives. */
export const PER_ROADS = 1000;
export const PER_MODEL = 2000;
export const ROADS = [2, 4, 6, 8, 12];
export const MODELS = [2, 4, 6, 8];
export const limits = { speedMs: 300, errorRate: 0.01, off: 2, wait: 6 };
const minutes = (value: number) => `${value.toFixed(1)} min`;

const signals: Record<string, Signal<ArrivalMetrics>> = {
  speed: { name: 'Time to answer “How long?”', short: 'Answers in', on: 'riders', value: (m) => m.speedMs, text: (m) => milliseconds(m.speedMs), limit: () => limits.speedMs },
  errors: { name: 'Questions without an answer', short: 'No answer', on: 'riders', value: (m) => m.errorRate, text: (m) => `${(m.errorRate * 100).toFixed(1)}%`, limit: () => limits.errorRate },
  off: { name: 'Difference between promise and arrival', short: 'Off by', on: 'riders', value: (m) => m.off, text: (m) => minutes(m.off), limit: () => limits.off },
  wait: { name: 'Average wait for a taxi', short: 'Wait', on: 'app', value: (m) => m.wait, text: (m) => minutes(m.wait), limit: () => limits.wait },
  roadsLoad: load('Load of the route engine', 'Load', 'roads', (m) => m.roadsLoad),
  modelLoad: load('Load of the model servers', 'Load', 'model', (m) => m.modelLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
};

export const kit: Kit = {
  components: {
    riders: users('Riders', 'They look at one number: how long until the taxi is here.', '500 questions per second', { spot: { x: 0, y: 40 } }),
    trips: {
      ...users('Trip history', 'Every trip of the last two years: when, where, and how long it really took.', '900 million trips', { spot: { x: 0, y: 240 }, rank: 10 }),
      icon: 'lake',
    },
    app: dispatchServers([2, 3, 4], {
      summary: 'Large servers that choose a taxi for each rider, and say how long it will take.',
      spot: { x: 210, y: 40 },
      defaults: { nearby: 'all', match: 'nearest' },
      fields: [
        choice('nearby', 'For each rider, ask the way for', { all: 'All 200 taxis in the district', few: 'The 10 that are nearest in a straight line' }),
        choice('match', 'Give a taxi to', { nearest: 'Each rider at once, the nearest one', group: 'All riders of the last 2 seconds together, so that all of them wait less' }),
      ],
    }),
    roads: routeEngine({
      counts: ROADS,
      facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * PER_ROADS).toLocaleString('en')} routes per second` }],
      spot: { x: 640, y: 20 },
    }),
    features: featureStore({
      summary: 'Works out facts once, such as “how slow is this bridge on a Monday”, and gives the same ones to training and to live use.',
      spot: { x: 210, y: 200 },
    }),
    training: trainingJob({
      summary: 'Many machines that learn from past trips how long a route really takes. The result is a model.',
      spot: { x: 210, y: 330 },
    }),
    models: modelRegistry({
      describe: ({ rollout }) => (rollout === 'few' ? 'New models start small' : 'New models for everyone'),
      fields: [choice('rollout', 'A new model goes to', { all: 'All cities at once', few: 'One small city first, then the rest' })],
      spot: { x: 430, y: 330 },
    }),
    model: modelServer({
      counts: MODELS,
      summary: 'Machines that take the time of the route engine, and correct it with what the model has learned.',
      describe: ({ count, late }) => `${count} machines, ${late === 'roads' ? 'can be left out' : 'always asked'}`,
      defaults: { count: MODELS[0], late: 'wait' },
      facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * PER_MODEL).toLocaleString('en')} answers per second` }],
      fields: [
        countField(MODELS, 'Machines', SERVER_PRICE),
        choice('late', 'If the model has no answer in 100 ms', { wait: 'Wait for it', roads: 'Use the time of the route engine' }),
      ],
      spot: { x: 640, y: 200 },
    }),
    monitoring: monitoring(['speed', 'errors', 'off'], { spot: { x: 0, y: 400 } }),
  },
  signals,
  ways: [
    way('riders', 'app', 'the question how long it takes'),
    way('app', 'roads', 'the question for a route', 'taken'),
    way('app', 'model', 'the time to correct', 'taken'),
    way('trips', 'features', 'what past trips looked like'),
    way('trips', 'training', 'how long past trips took'),
    way('features', 'training', 'facts about streets', 'optional'),
    way('features', 'model', 'facts about streets', 'optional'),
    way('training', 'models', 'each new model'),
    way('training', 'model', 'each new model'),
    way('models', 'model', 'the model to use'),
  ],
  connected(design, { from, to }) {
    // The registry decides which model is used, so the training job no longer replaces it directly.
    if ((from === 'models' || to === 'models') && connected(design, 'training', 'models') && connected(design, 'models', 'model'))
      return { ...design, connections: design.connections.filter((link) => !(link.from === 'training' && link.to === 'model')) };
    return design;
  },
  check(design) {
    const check = checkWiring(kit, design, [{ link: ['riders', 'app'], text: 'Riders cannot reach your servers yet' }]);
    if (check.blocking) return check;
    if (!connected(design, 'app', 'roads')) return { blocking: false, text: 'For now, your servers measure in a straight line, through houses and rivers' };
    if (has(design, 'model') && !corrects(design)) return { blocking: false, text: 'Your model servers have no model yet, or nobody asks them' };
    if (has(design, 'models') && connected(design, 'training', 'model')) return { blocking: false, text: 'New models go around your model registry' };
    if (has(design, 'features') && !sameFacts(design)) return { blocking: false, text: 'Training and the model servers do not both use your feature store' };
    return check;
  },
};

export const get = reader(kit);
export const usesRoads = (design: Design) => connected(design, 'app', 'roads');
export const usesRegistry = (design: Design) =>
  connected(design, 'training', 'models') && connected(design, 'models', 'model') && !connected(design, 'training', 'model');
/** Whether a trained model corrects the times of the route engine. */
export const corrects = (design: Design) =>
  usesRoads(design) && connected(design, 'app', 'model') && connected(design, 'trips', 'training') && (usesRegistry(design) || connected(design, 'training', 'model'));
export const sameFacts = (design: Design) => ['training', 'model'].every((to) => connected(design, 'features', to)) && connected(design, 'trips', 'features');
export const routes = (design: Design) => REQUESTS * NEARBY[get<'all' | 'few'>(design, 'app', 'nearby')];
