import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const LINES: [string, string][] = [
  ['shoppers', 'app'], ['app', 'database'], ['app', 'rules'], ['app', 'model'],
  ['app', 'stream'], ['stream', 'processor'], ['processor', 'features'], ['features', 'model'],
];
const checks = (change: Parts = {}): Design => {
  const parts: Parts = {
    app: { count: 3 },
    database: { type: 'relational', size: 'M' },
    rules: { doubt: 'ask', reason: 'save' },
    model: { count: 8, late: 'rules' },
    stream: { partitions: 10, key: 'card', keep: 'hour' },
    processor: { count: 8 },
    features: {},
    monitoring: { signals: ['stolen', 'refused', 'decide', 'factAge'] },
    ...change,
  };
  return build(kit, parts, LINES.filter(([from, to]) => (from === 'shoppers' || parts[from]) && parts[to]));
};
const NO_STREAM = { stream: null, processor: null, features: null };
const alert = answer('newTrick', 'slowModel', 'stale', 'christmas', 'badModel', 'lateComplaints');

export default {
  wins: [
    { name: 'rules, and a model that knows the last minutes', design: checks(), play: alert },
    { name: 'rules that ask, and a model without live facts', design: checks({ ...NO_STREAM, database: { type: 'document', size: 'M' } }), play: alert },
  ],
  fails: [
    { name: 'only a model', design: checks({ rules: null, model: { count: 8, late: 'wait' } }) },
    { name: 'rules that refuse when in doubt', design: checks({ ...NO_STREAM, model: null, rules: {} }), play: alert },
    { name: 'the first settings of every part', design: checks({ rules: {}, model: {}, stream: {}, processor: {} }) },
    { name: 'nobody looks at all', design: checks({ ...NO_STREAM, rules: null, model: null }) },
  ],
} satisfies Examples;
