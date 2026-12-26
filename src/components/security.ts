import type { ComponentType } from '../engine/component';
import { choice } from './choice';

/** Looks at requests before your servers do. It stands between the users and whatever answers them. */
export const firewall = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Web firewall',
  summary: 'Stands in front of your system, and compares each request with known tricks of attackers and robots. It runs on many machines itself.',
  icon: 'firewall',
  rank: 4,
  sends: true,
  spot: { x: 200, y: 20 },
  startSeconds: 6,
  price: ({ flood }) => (flood === 'absorb' ? 2.2 : 1),
  priceNote: 'from $1.00',
  describe: ({ mode, flood }) => `${mode === 'block' ? 'Blocks' : 'Only watches'}${flood === 'absorb' ? ', takes in floods' : ''}`,
  defaults: { mode: 'watch', flood: 'pass' },
  fields: [
    choice('mode', 'When a request looks like an attack', { watch: 'Write it down, and let it in', block: 'Refuse it' }),
    choice('flood', 'When robots send millions of requests', { pass: 'Pass them on', absorb: 'Take them in on many machines around the world, $1.20 more per hour' }, 5),
  ],
  ...extra,
});

/** Knows who somebody is. Without it, the servers check passwords themselves. */
export const signInService = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Sign-in service',
  summary: 'Checks who somebody is, and gives them a ticket for the other parts. It can ask for a second proof, and take a ticket back.',
  icon: 'signIn',
  rank: 38,
  spot: { x: 640, y: 20 },
  startSeconds: 6,
  price: ({ proof }) => (proof === 'second' ? 1.2 : 0.8),
  priceNote: 'from $0.80',
  describe: ({ proof, tries }) => `${proof === 'second' ? 'Asks for a second proof' : 'Password only'}, ${tries === 'five' ? '5 tries' : 'no limit'}`,
  defaults: { proof: 'password', tries: 'any', ticket: 'month' },
  fields: [
    choice('proof', 'To sign in on a new device', { password: 'A password is enough', second: 'A password, and a code on the phone, $0.40 more per hour' }),
    choice('tries', 'Wrong passwords', { any: 'Try as often as you like', five: 'Wait an hour after 5 wrong ones' }),
    choice('ticket', 'A ticket is good for', { month: 'A month', hour: 'An hour, and is then renewed quietly' }),
  ],
  ...extra,
});

/** Has no lines, because every part asks it for its keys when it starts. */
export const secretVault = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Secret vault',
  summary: 'Keeps the keys and passwords that your own parts use, so they are never in the code. A new key reaches every part within seconds.',
  alone: 'Every part asks it for a key by itself.',
  icon: 'vault',
  spot: { x: 640, y: 380 },
  startSeconds: 5,
  price: () => 0.6,
  priceNote: '$0.60',
  describe: ({ change }) => (change === 'day' ? 'New keys every day' : 'Keys that stay the same'),
  defaults: { change: 'never' },
  fields: [choice('change', 'Replace each key', { never: 'Only when somebody asks for it', day: 'Every day, by itself' })],
  ...extra,
});

/** Has no lines, because it writes down what happens everywhere. */
export const accessLog = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Access log',
  summary: 'Writes down who opened which data, and when. Nobody can change it afterwards, not even you.',
  alone: 'Every part writes to it by itself.',
  icon: 'accessLog',
  spot: { x: 420, y: 380 },
  startSeconds: 5,
  price: ({ keep }) => (keep === 'year' ? 1 : 0.6),
  priceNote: 'from $0.60',
  describe: ({ keep }) => (keep === 'year' ? 'Keeps a year' : 'Keeps a day'),
  defaults: { keep: 'day' },
  fields: [choice('keep', 'Keep it for', { day: 'A day', year: 'A year, $0.40 more per hour' })],
  ...extra,
});
