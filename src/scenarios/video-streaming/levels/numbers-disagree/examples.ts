import type { Settings } from '../../../../engine/component';
import { configure, type Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

function pipeline(change: Record<string, Settings | null> = {}, live: Settings = { repeats: 'number', late: 'moment' }): Design {
  const parts: Record<string, Settings | null> = {
    registry: { mode: 'refuse' },
    lake: { raw: 'keep' },
    scheduler: {},
    job: { count: 10, repeats: 'number' },
    quality: { test: 'compare', then: 'hold' },
    warehouse: { type: 'columnar', size: 'M' },
    monitoring: { signals: ['off', 'gap', 'hours'] },
    ...change,
  };
  const used = Object.fromEntries(Object.entries(parts).filter((entry): entry is [string, Settings] => entry[1] !== null));
  const wires: [string, string][] = [
    ['stream', 'lake'],
    ['lake', 'job'],
    ['scheduler', 'job'],
    ...('quality' in used ? ([['job', 'quality'], ['quality', 'warehouse']] as [string, string][]) : ([['job', 'warehouse']] as [string, string][])),
  ];
  return configure(build(kit, used, wires.filter(([from, to]) => (from === 'stream' || from in used) && to in used)), 'live', live);
}
const alert = answer('repeats', 'renamed', 'missing', 'sixMonths', 'twoDays', 'robots');

export default {
  wins: [
    { name: 'mistakes are refused or held back', design: pipeline(), play: alert },
    {
      name: 'more machines, and a person who reacts to warnings',
      design: pipeline({ registry: { mode: 'warn' }, quality: { test: 'compare', then: 'warn' }, job: { count: 20, repeats: 'number' } }, { repeats: 'count', late: 'moment' }),
      play: alert,
    },
  ],
  fails: [
    { name: 'the pipeline of the level before', design: pipeline({ registry: null, quality: null, lake: {}, job: { count: 10 } }, {}), play: alert },
    { name: 'nobody who looks for mistakes', design: pipeline({ registry: null, quality: null, lake: {} }, {}), play: alert },
    { name: 'dropping events that look the same', design: pipeline({ quality: null, lake: {}, job: { count: 10, repeats: 'similar' } }, {}), play: alert },
    { name: 'removing repeats with too few machines', design: pipeline({ registry: null, lake: {}, job: { count: 5, repeats: 'number' } }), play: alert },
  ],
} satisfies Examples;
