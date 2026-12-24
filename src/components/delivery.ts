import type { ComponentType } from '../engine/component';

const choice = (key: string, label: string, choices: Record<string, string>) => ({
  type: 'select' as const,
  key,
  label,
  changing: 'Changing',
  seconds: 2,
  choices: () => Object.entries(choices).map(([value, name]) => ({ value, name })),
});

export const publishingJob = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Publishing job',
  summary: 'Copies results from the report database to a place where the app can read them quickly.',
  icon: 'publish',
  rank: 30,
  sends: true,
  spot: { x: 220, y: 60 },
  startSeconds: 5,
  price: () => 0.6,
  priceNote: '$0.60',
  describe: ({ pace, change }) => `${pace === 'steady' ? 'Steady' : 'All at once'}, ${change === 'switch' ? 'then switches' : 'in place'}`,
  defaults: { pace: 'all', change: 'place', test: 'none' },
  fields: [
    choice('pace', 'Write the results', { all: 'As fast as possible', steady: 'In small groups, with a pause between them' }),
    choice('change', 'New results', { place: 'Replace the old ones, one by one', switch: 'Go next to the old ones, and all pages switch at once' }),
    choice('test', 'Before that', { none: 'Trust the results', compare: 'Compare them with yesterday’s, and stop if they look strange' }),
  ],
  ...extra,
});

/** Talks to another company, which has rules of its own. */
export const partnerConnector = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Partner connector',
  summary: 'Calls the system of another company, one request at a time, and remembers how far it got.',
  icon: 'partner',
  rank: 32,
  sends: true,
  spot: { x: 220, y: 300 },
  startSeconds: 5,
  price: () => 0.6,
  priceNote: '$0.60',
  describe: ({ pace }) => (pace === 'limit' ? 'Keeps to their limit' : 'As fast as possible'),
  defaults: { pace: 'fast', id: 'none', retry: 'again' },
  fields: [
    choice('pace', 'Send calls', { fast: 'As fast as possible', limit: 'Just below the limit of the other company' }),
    choice('id', 'Send along with each call', { none: 'Only the amount and the account', order: 'A payment number, the same one if you try again' }),
    choice('retry', 'When a call fails', { again: 'Try again at once', wait: 'Wait longer after each try' }),
  ],
  ...extra,
});
