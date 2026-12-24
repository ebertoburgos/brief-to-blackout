import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

function night(change: Record<string, Settings | null> = {}, place = 'warehouse'): Design {
  const parts: Record<string, Settings | null> = {
    lake: { format: 'columns', folders: 'day' },
    scheduler: { start: 'complete' },
    job: { count: 10, memory: 'large', key: 'spread', write: 'replace' },
    warehouse: { type: 'columnar', size: 'M' },
    database: { type: 'relational', size: 'M' },
    monitoring: { signals: ['finish', 'progress', 'off', 'warehouseLoad'] },
    ...change,
  };
  const used = Object.fromEntries(Object.entries(parts).filter((entry): entry is [string, Settings] => entry[1] !== null));
  const wires: [string, string][] = [['stream', 'lake'], ['lake', 'job'], ['scheduler', 'job'], ['job', place]];
  return build(kit, used, wires.filter(([from, to]) => (from === 'stream' || from in used) && to in used));
}
const alert = answer('lateInput', 'largeCreator', 'again', 'oneByOne', 'everything', 'memory');

export default {
  wins: [
    { name: 'ten machines with a lot of memory', design: night(), play: alert },
    { name: 'twenty cheap machines', design: night({ job: { count: 20, memory: 'small', key: 'spread', write: 'replace' } }), play: alert },
  ],
  fails: [
    { name: 'the first settings of every part', design: night({ lake: {}, scheduler: {}, job: {} }), play: alert },
    { name: 'files stored row by row', design: night({ lake: { format: 'rows', folders: 'day' } }), play: alert },
    { name: 'the report in the database with the accounts', design: night({ warehouse: null, database: { type: 'relational', size: 'L' }, job: { count: 10, key: 'spread', write: 'add' } }, 'database'), play: alert },
    { name: 'a wide-column database for the report', design: night({ warehouse: { type: 'wideColumn', size: 'M' }, scheduler: {} , job: { count: 10, key: 'creator', write: 'add' } }), play: alert },
    { name: 'a job that nobody starts', design: night({ scheduler: null }), play: alert },
  ],
} satisfies Examples;
