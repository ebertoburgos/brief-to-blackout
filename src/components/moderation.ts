import type { ComponentType } from '../engine/component';
import { choice } from './choice';

/** Looks at everything that people post, before or after others can see it. */
export const contentFilter = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Content filter',
  summary: 'A model that looks at each post, and says how sure it is that the post is harmful. It is quick, and sometimes wrong.',
  icon: 'filter',
  rank: 30,
  sends: true,
  spot: { x: 430, y: 40 },
  startSeconds: 8,
  price: () => 2,
  priceNote: '$2.00',
  describe: ({ when, doubt }) => `${when === 'before' ? 'Before' : 'After'} publishing, ${doubt === 'remove' ? 'removes in doubt' : 'asks in doubt'}`,
  defaults: { when: 'after', doubt: 'remove', down: 'publish' },
  fields: [
    choice('when', 'Look at a post', { after: 'After it is published', before: 'Before anybody can see it' }),
    choice('doubt', 'When it is not sure', { remove: 'Remove the post, to be safe', ask: 'Leave the decision to a person' }),
    choice('down', 'If the filter does not answer', { publish: 'Publish without looking', hold: 'Let posts wait' }),
  ],
  ...extra,
});

export const REVIEWER_PRICE = 0.4;
/** People, not machines. `perDay` is what one person can look at with care. */
export const reviewDesk = (extra: Partial<ComponentType> & { counts: number[]; perDay: number }): ComponentType => {
  const { counts, perDay, ...rest } = extra;
  return {
    name: 'Review desk',
    summary: 'People who look at what a machine cannot decide. They understand jokes, and they get tired.',
    icon: 'review',
    rank: 40,
    spot: { x: 640, y: 160 },
    startSeconds: 10,
    price: ({ count }) => (count as number) * REVIEWER_PRICE,
    priceNote: `$${REVIEWER_PRICE.toFixed(2)} each`,
    describe: ({ count, first }) => `${count} people, ${first === 'harm' ? 'worst first' : 'oldest first'}`,
    facts: ({ count }) => [{ name: 'Look at', value: `${((count as number) * perDay).toLocaleString('en')} posts a day` }],
    defaults: { count: counts[0], first: 'oldest', objections: 'none' },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'People',
        changing: 'Calling more people',
        seconds: 8,
        choices: () => counts.map((count) => ({ value: count, name: `${count} people, $${(count * REVIEWER_PRICE).toFixed(2)} per hour` })),
      },
      choice('first', 'What they look at first', { oldest: 'What has waited the longest', harm: 'What could do the most harm' }),
      choice('objections', 'If somebody says that their post was fine', { none: 'Nothing happens', person: 'Another person looks at it again' }),
    ],
    ...rest,
  };
};
