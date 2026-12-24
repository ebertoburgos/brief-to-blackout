import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

function site(change: Record<string, Settings | null> = {}): Design {
  const parts: Record<string, Settings | null> = {
    app: { count: 15, zones: 3, orders: 'together', check: 'answers' },
    cache: {},
    database: { type: 'relational', size: 'L', copy: 'other', failover: 'majority' },
    queue: { remove: 'finished' },
    worker: { repeats: 'skip' },
    backups: { keep: 'month' },
    releases: { rollout: 'few', checks: 'review' },
    monitoring: { signals: ['errors', 'serverLoad', 'databaseLoad', 'payments'] },
    ...change,
  };
  const used = Object.fromEntries(Object.entries(parts).filter((entry): entry is [string, Settings] => entry[1] !== null));
  const wires: [string, string][] = [['viewers', 'app'], ['app', 'cache'], ['app', 'database'], ['app', 'queue'], ['queue', 'worker'], ['database', 'backups']];
  return build(kit, used, wires.filter(([from, to]) => (from === 'viewers' || from in used) && to in used));
}
const alert = answer('zone', 'twice', 'flood', 'lostMessage', 'slowServer', 'twoLeaders', 'deleted');

export default {
  wins: [
    { name: 'three zones with five servers each', design: site(), play: alert },
    {
      name: 'two zones that can each do everything',
      design: site({
        app: { count: 20, zones: 2 },
        database: { type: 'relational', size: 'L', copy: 'other', failover: 'auto' },
        releases: { rollout: 'all', checks: 'none' },
      }),
      play: alert,
    },
  ],
  fails: [
    { name: 'everything in one zone', design: site({ app: { count: 20 } }), play: alert },
    { name: 'three zones without room for a failure', design: site({ app: { count: 10, zones: 3 }, database: { type: 'relational', size: 'L', copy: 'same' } }), play: alert },
    { name: 'the second database in the same zone', design: site({ database: { type: 'relational', size: 'L', copy: 'same', failover: 'auto' } }), play: alert },
    { name: 'payments made by the servers, and releases by hand', design: site({ queue: null, worker: null, backups: null, releases: null }), play: alert },
  ],
} satisfies Examples;
