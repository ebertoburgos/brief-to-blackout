import type { ComponentType } from '../engine/component';
import { choice } from './choice';

export const trainingJob = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Training job',
  summary: 'Many machines that learn from what people did in the past. The result is a model.',
  icon: 'training',
  rank: 20,
  sends: true,
  spot: { x: 220, y: 60 },
  startSeconds: 5,
  price: ({ often }) => (often === 'day' ? 2 : 0.8),
  priceNote: 'from $0.80',
  describe: ({ often }) => (often === 'day' ? 'Every night' : 'Every three months'),
  defaults: { often: 'season', test: 'none' },
  fields: [
    choice('often', 'Learn again', { season: 'Every three months', day: 'Every night, $1.20 more per hour' }),
    choice('test', 'Before a new model is used', { none: 'Trust it', compare: 'Test it on yesterday, against the model that is running' }),
  ],
  ...extra,
});

export const modelRegistry = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Model registry',
  summary: 'Keeps every model, with the data and the code that made it, and says which one is in use.',
  icon: 'registry',
  rank: 25,
  sends: true,
  spot: { x: 430, y: 60 },
  startSeconds: 5,
  price: () => 0.4,
  priceNote: '$0.40',
  describe: ({ rollout }) => (rollout === 'few' ? 'New models start small' : 'New models for everyone'),
  defaults: { rollout: 'all' },
  fields: [choice('rollout', 'A new model goes to', { all: 'Everyone at once', few: '5% of people first, then the rest' })],
  ...extra,
});

export const SERVER_PRICE = 1.2;
export const modelServer = (extra: Partial<ComponentType> & { counts: number[] }): ComponentType => {
  const { counts, ...rest } = extra;
  return {
    name: 'Model server',
    summary: 'Machines that ask the model a question and return its answer.',
    icon: 'model',
    rank: 40,
    sends: true,
    spot: { x: 430, y: 180 },
    startSeconds: 8,
    price: ({ count }) => (count as number) * SERVER_PRICE,
    priceNote: `$${SERVER_PRICE.toFixed(2)} each`,
    describe: ({ count, when }) => `${count} machines, ${when === 'night' ? 'at night' : 'live'}`,
    defaults: { count: counts[0], when: 'live', late: 'wait' },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: () => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * SERVER_PRICE).toFixed(2)} per hour` })),
      },
      choice('when', 'Work out what to show', { live: 'When somebody opens a page', night: 'Every night, for everybody' }),
      choice('late', 'If the model has no answer in 50 ms', { wait: 'Wait for it', popular: 'Show what is popular' }),
    ],
    ...rest,
  };
};

export const featureStore = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Feature store',
  summary: 'Works out facts about people and videos once, such as “watched lately”, and gives the same ones to training and to live use.',
  icon: 'features',
  rank: 15,
  sends: true,
  spot: { x: 220, y: 180 },
  startSeconds: 8,
  price: () => 1.2,
  priceNote: '$1.20',
  describe: () => 'The same facts for all',
  defaults: {},
  fields: [],
  ...extra,
});

export const vectorIndex = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Vector index',
  summary: 'Places videos that are alike close together, so a few hundred good candidates are found in a moment.',
  icon: 'vectors',
  rank: 50,
  spot: { x: 640, y: 180 },
  startSeconds: 10,
  price: () => 1.2,
  priceNote: '$1.20',
  describe: ({ rebuild }) => (rebuild === 'model' ? 'Follows the model' : 'Built every month'),
  defaults: { rebuild: 'month' },
  fields: [choice('rebuild', 'Build it again', { month: 'Every month', model: 'Together with each new model' })],
  ...extra,
});
