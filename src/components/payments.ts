import type { ComponentType } from '../engine/component';
import { choice } from './choice';

/** The only place that knows card numbers. Everything else works with tokens, which are worth nothing to a thief. */
export const cardVault = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Card vault',
  summary: 'Swaps a card number for a token, and keeps the number to itself. A stolen token is worth nothing.',
  icon: 'cardVault',
  rank: 28,
  sends: true,
  spot: { x: 420, y: 0 },
  startSeconds: 6,
  price: ({ machines }) => (machines === 'two' ? 2.4 : 1.2),
  priceNote: 'from $1.20',
  describe: ({ keep }) => (keep === 'both' ? 'Number and code' : 'Card numbers only'),
  defaults: { keep: 'both', token: 'shop', machines: 'one' },
  fields: [
    choice('keep', 'Of each card, keep', { both: 'The number, and the security code on the back', number: 'The number only' }),
    choice('token', 'A token works in', { shop: 'One shop', chain: 'All shops of the same chain' }),
    choice('machines', 'It runs on', { one: 'One machine', two: 'Two machines, $1.20 more per hour' }, 6),
  ],
  ...extra,
});

export const SENDER_PRICE = 0.3;
/** Calls the systems of customers to tell them what happened. `them` is who they are, such as "shop". */
export const webhookSender = (extra: Partial<ComponentType> & { counts: number[]; them: string }): ComponentType => {
  const { counts, them, ...rest } = extra;
  return {
    name: 'Webhook sender',
    summary: `Calls the system of each ${them} to say what happened, and tries again when nobody answers.`,
    icon: 'webhook',
    rank: 50,
    sends: true,
    spot: { x: 640, y: 160 },
    startSeconds: 6,
    price: ({ count }) => (count as number) * SENDER_PRICE,
    priceNote: `$${SENDER_PRICE.toFixed(2)} each`,
    describe: ({ count, sign }) => `${count} machines, ${sign === 'signed' ? 'signed' : 'plain'}`,
    defaults: { count: counts[0], lines: 'one', retry: 'three', sign: 'none', label: 'none' },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: () => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * SENDER_PRICE).toFixed(2)} per hour` })),
      },
      choice('lines', 'Messages wait in', { one: 'One line for everybody', each: `A line for each ${them}` }),
      choice('retry', 'When nobody answers', { three: 'Try 3 times, and give up', days: 'Try again for 3 days, with longer and longer pauses' }),
      choice('sign', 'Prove who sent it', { none: 'No proof', signed: 'Sign each message, together with the time' }),
      choice('label', 'Send along', { none: 'Only what happened', number: 'A message number, and which change of the payment it is' }),
    ],
    ...rest,
  };
};

/** People look at what leaves the company, before it leaves. */
export const payoutApproval = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Payout approval',
  summary: 'Holds a payout until a person has looked at it. Whatever has left is hard to get back.',
  icon: 'approval',
  rank: 40,
  sends: true,
  spot: { x: 640, y: 40 },
  startSeconds: 5,
  price: () => 1.2,
  priceNote: '$1.20',
  describe: ({ hold }) => (hold === 'all' ? 'Holds every payout' : 'Holds odd payouts'),
  defaults: { hold: 'all', fresh: 'now' },
  fields: [
    choice('hold', 'A person looks at', { all: 'Every payout', odd: 'Payouts that are much larger than usual, or go to a new account' }),
    choice('fresh', 'After a change of bank account', { now: 'Pay to the new account at once', wait: 'Wait 2 days, and ask the owner by phone' }),
  ],
  ...extra,
});

/** Limits that a person can read, explain and change within a minute. */
export const fraudRules = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Fraud rules',
  summary: 'Simple limits, such as “five cards from one phone”. A person can read them, and change one within a minute.',
  icon: 'rules',
  rank: 30,
  sends: true,
  spot: { x: 420, y: 0 },
  startSeconds: 5,
  price: () => 0.6,
  priceNote: '$0.60',
  describe: ({ doubt }) => (doubt === 'ask' ? 'Asks when in doubt' : doubt === 'pass' ? 'Lets doubt pass' : 'Refuses when in doubt'),
  defaults: { doubt: 'refuse', reason: 'none' },
  fields: [
    choice('doubt', 'When a payment looks odd', { refuse: 'Refuse it', ask: 'Ask for a code from the bank’s app', pass: 'Let it through' }),
    choice('reason', 'For each refused payment, save', { none: 'Nothing', save: 'Which rule or fact decided it' }),
  ],
  ...extra,
});

/** Compares customers with lists of people who may not send or receive money. */
export const customerScreening = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Customer screening',
  summary: 'Compares names with the sanctions lists: people and companies that nobody may do business with.',
  icon: 'screening',
  rank: 45,
  spot: { x: 640, y: 300 },
  startSeconds: 6,
  price: ({ when }) => (when === 'each' ? 1.6 : 0.8),
  priceNote: 'from $0.80',
  describe: ({ when }) => (when === 'each' ? 'For every transfer' : 'Customers, every day'),
  defaults: { when: 'each' },
  fields: [
    choice('when', 'Compare names', { each: 'During every transfer, $0.80 more per hour', daily: 'Of all customers, every day and at each new list' }),
  ],
  ...extra,
});
