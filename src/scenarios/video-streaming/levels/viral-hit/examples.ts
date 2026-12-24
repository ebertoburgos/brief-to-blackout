import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

function site(change: Record<string, Settings | null> = {}, links: [string, string][] = [['app', 'topic'], ['topic', 'notifier']]): Design {
  const parts: Record<string, Settings | null> = {
    cdn: {},
    app: { count: 8 },
    cache: { popular: 'all', expired: 'one' },
    database: { type: 'relational', size: 'L' },
    history: { type: 'wideColumn', size: 'L' },
    storage: {},
    topic: {},
    notifier: { count: 14, repeats: 'skip' },
    monitoring: { signals: ['speed', 'serverLoad', 'databaseLoad', 'notify'] },
    ...change,
  };
  const used = Object.fromEntries(Object.entries(parts).filter((entry): entry is [string, Settings] => entry[1] !== null));
  const wires: [string, string][] = [['viewers', 'app'], ['app', 'cache'], ['app', 'database'], ['app', 'history'], ['app', 'storage'], ...links, ['viewers', 'cdn']];
  return build(kit, used, wires.filter(([from, to]) => (from === 'viewers' || from in used) && to in used));
}
const alert = answer('hotKey', 'stampede', 'evenBigger', 'counter', 'slowReceiver', 'carelessRetry');

export default {
  wins: [
    { name: 'popular answers on every cache machine', design: site(), play: alert },
    { name: 'servers that remember popular answers', design: site({ app: { count: 10, memory: 'second' }, cache: { popular: 'one', expired: 'one' } }), play: alert },
  ],
  fails: [
    { name: 'the first settings of every part', design: site({ cache: {}, notifier: {} }) },
    { name: 'servers that notify the followers', design: site({ topic: null, notifier: null }, []), play: alert },
    { name: 'watch history in the main database', design: site({ history: null, notifier: { count: 14 } }), play: alert },
    { name: 'no cache', design: site({ cache: null }), play: alert },
    { name: 'too few servers', design: site({ app: { count: 6 } }), play: alert },
  ],
} satisfies Examples;
