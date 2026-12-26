import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const honest = { list: 'growth', counted: 'people', memory: 'estimate', place: 'each' };

const network = (change: Parts = {}): Design =>
  build(
    kit,
    {
      app: { count: 4 },
      database: { type: 'relational', size: 'M' },
      stream: { partitions: 10, key: 'person' },
      processor: { count: 10, ...honest },
      lists: { type: 'keyValue', size: 'L' },
      monitoring: { signals: ['listAge', 'pushed', 'processorLoad', 'memory'] },
      ...change,
    },
    [['people', 'app'], ['app', 'database'], ['app', 'stream'], ['stream', 'processor'], ['processor', 'lists'], ['app', 'lists']],
  );
const alert = answer('robots', 'hotSubject', 'quake', 'hungryCode', 'goodMorning', 'rumour');

export default {
  wins: [
    { name: 'rough counts for rare subjects', design: network(), play: alert },
    {
      name: 'exact counts on more machines',
      design: network({ stream: { partitions: 15, key: 'person' }, processor: { count: 15, ...honest, memory: 'exact' }, lists: { type: 'relational', size: 'L' }, database: { type: 'document', size: 'S' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'the most used words since midnight', design: network({ stream: { partitions: 10 }, processor: { count: 10, memory: 'estimate' } }) },
    { name: 'exact counts without the memory for them', design: network({ processor: { count: 10, ...honest, memory: 'exact' }, stream: { partitions: 5, key: 'person' } }), play: alert },
    { name: 'ten machines for two partitions', design: network({ stream: { partitions: 2, key: 'person' } }), play: alert },
    { name: 'lists in column storage', design: network({ lists: { type: 'columnar', size: 'L' } }), play: alert },
  ],
} satisfies Examples;
