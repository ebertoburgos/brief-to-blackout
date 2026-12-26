import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const safe = { count: 6, confirm: 'saved', order: 'server', repeats: 'skip' };

const chats = (change: Parts = {}): Design =>
  build(
    kit,
    {
      app: safe,
      connections: { count: 20, back: 'spread', silent: 'check' },
      directory: {},
      messages: { type: 'wideColumn', size: 'L' },
      queue: { remove: 'finished' },
      notifier: { count: 8 },
      monitoring: { signals: ['speed', 'asleep', 'linesLoad', 'messagesLoad'] },
      ...change,
    },
    [['people', 'app'], ['app', 'connections'], ['app', 'directory'], ['app', 'messages'], ['app', 'queue'], ['queue', 'notifier']],
  );
const alert = answer('brokenLines', 'hugeGroup', 'worm', 'everyLetter', 'slowPhones', 'wrongClock');

export default {
  wins: [
    { name: 'a directory that knows where each phone is', design: chats(), play: alert },
    { name: 'more connection servers, which all hear everything', design: chats({ directory: null, connections: { count: 30, back: 'spread', silent: 'check' }, app: { ...safe, count: 4 } }), play: alert },
  ],
  fails: [
    { name: 'phones that keep asking', design: chats({ connections: null, directory: null }), play: alert },
    { name: 'messages in a relational database', design: chats({ messages: { type: 'relational', size: 'L' } }), play: alert },
    { name: 'the first settings of every part', design: chats({ app: {}, connections: {}, queue: {}, notifier: {} }), play: alert },
    { name: 'connection servers without any spare room', design: chats({ connections: { count: 15, back: 'atOnce' }, app: { count: 6 } }) },
  ],
} satisfies Examples;
