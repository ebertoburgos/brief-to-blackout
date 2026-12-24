import type { ComponentType } from '../engine/component';

/** Checks the shape of events. It has no lines, because it looks at new versions before anything is sent. */
export const schemaRegistry = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Schema registry',
  summary: 'Knows which fields every event must have. Each new version of the app is compared with it before it goes out.',
  alone: 'It looks at each new version of the app before anything is sent.',
  icon: 'schema',
  spot: { x: 0, y: 220 },
  startSeconds: 5,
  price: () => 0.5,
  priceNote: '$0.50',
  describe: ({ mode }) => (mode === 'refuse' ? 'Refuses what does not fit' : 'Warns about differences'),
  defaults: { mode: 'warn' },
  fields: [
    {
      type: 'select',
      key: 'mode',
      label: 'If events do not fit',
      changing: 'Changing the registry',
      seconds: 2,
      choices: () => [
        { value: 'warn', name: 'Send a warning, and let them in' },
        { value: 'refuse', name: 'Refuse the new version of the app' },
      ],
    },
  ],
  ...extra,
});

export const qualityChecks = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Data quality checks',
  summary: 'Look at the results of a job before anybody uses them.',
  icon: 'quality',
  rank: 40,
  sends: true,
  spot: { x: 640, y: 40 },
  startSeconds: 5,
  price: () => 0.8,
  priceNote: '$0.80',
  describe: ({ test, then }) => `${test === 'compare' ? 'Compares totals' : 'Looks for empty fields'}, ${then === 'hold' ? 'can stop it' : 'warns'}`,
  defaults: { test: 'empty', then: 'warn' },
  fields: [
    {
      type: 'select',
      key: 'test',
      label: 'Test',
      changing: 'Changing the checks',
      seconds: 2,
      choices: () => [
        { value: 'empty', name: 'Are there empty fields?' },
        { value: 'compare', name: 'Empty fields, and totals compared with other days and the live counts' },
      ],
    },
    {
      type: 'select',
      key: 'then',
      label: 'If a test fails',
      changing: 'Changing the checks',
      seconds: 2,
      choices: () => [
        { value: 'warn', name: 'Send a warning, and go on' },
        { value: 'hold', name: 'Hold the results back until somebody has looked' },
      ],
    },
  ],
  ...extra,
});
