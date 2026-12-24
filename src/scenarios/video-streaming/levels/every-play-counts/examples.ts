import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

function site(change: Record<string, Settings | null> = {}, extra: [string, string][] = [['processor', 'counts']]): Design {
  const parts: Record<string, Settings | null> = {
    app: { count: 5 },
    database: { type: 'relational', size: 'M' },
    stream: { partitions: 10, key: 'viewer', keep: 'week' },
    processor: { count: 10, late: 'moment', position: 'together' },
    counts: { type: 'timeSeries', size: 'L' },
    storage: null,
    monitoring: { signals: ['delay', 'off', 'processorLoad', 'countsLoad'] },
    ...change,
  };
  const used = Object.fromEntries(Object.entries(parts).filter((entry): entry is [string, Settings] => entry[1] !== null));
  const wires: [string, string][] = [['viewers', 'app'], ['app', 'database'], ['app', 'stream'], ['stream', 'processor'], ...extra];
  return build(kit, used, wires.filter(([from, to]) => (from === 'viewers' || from in used) && to in used));
}
const alert = answer('slowCode', 'hotVideo', 'late', 'restart', 'stopped', 'perViewer');

export default {
  wins: [
    { name: 'a stream that keeps a week of events', design: site(), play: alert },
    {
      name: 'more partitions, and every event in file storage',
      design: site(
        {
          stream: { partitions: 20, key: 'viewer', keep: 'hour' },
          processor: { count: 15, late: 'moment', position: 'apart' },
          counts: { type: 'wideColumn', size: 'L' },
          storage: {},
        },
        [['processor', 'counts'], ['stream', 'storage']],
      ),
      play: alert,
    },
  ],
  fails: [
    { name: 'every event straight into the database', design: site({ stream: null, processor: null, counts: null, database: { type: 'relational', size: 'L' } }), play: alert },
    { name: 'ten machines for five partitions', design: site({ stream: { partitions: 5, key: 'viewer', keep: 'week' } }), play: alert },
    { name: 'counts in the database with the accounts', design: site({ counts: null, database: { type: 'relational', size: 'L' } }, [['processor', 'database']]), play: alert },
    { name: 'counts in column storage', design: site({ counts: { type: 'columnar', size: 'L' } }), play: alert },
    { name: 'the first settings of every part', design: site({ stream: {}, processor: {} }), play: alert },
  ],
} satisfies Examples;
