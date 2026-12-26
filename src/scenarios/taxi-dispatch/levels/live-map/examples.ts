import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const TOPIC: [string, string][] = [['app', 'topic'], ['topic', 'connections']];

function map(change: Parts = {}, news = TOPIC): Design {
  return build(
    kit,
    {
      app: { count: 2 },
      index: {},
      database: { type: 'relational' },
      topic: {},
      connections: { count: 6, back: 'spread', silent: 'check' },
      monitoring: { signals: ['map', 'errors', 'serverLoad', 'linesLoad'] },
      ...change,
    },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'index'], ['app', 'database'], ...news],
  );
}
const alert = answer('lineServer', 'deadLines', 'stadium', 'allTaxis', 'jumps', 'stalker');

export default {
  wins: [
    { name: 'open lines behind a topic', design: map(), play: alert },
    { name: 'servers that tell each connection server', design: map({ topic: null, app: { count: 4 }, connections: { count: 4, back: 'spread', silent: 'check' } }, [['app', 'connections']]), play: alert },
  ],
  fails: [
    { name: 'phones that keep asking', design: map({ topic: null, connections: null }, []), play: alert },
    { name: 'enough servers for phones that keep asking', design: map({ topic: null, connections: null, app: { count: 8 } }, []) },
    { name: 'phones that ask less often', design: map({ topic: null, connections: null, app: { count: 4, ask: 'seldom' } }, []) },
    { name: 'the first settings of the connection servers', design: map({ connections: {} }) },
  ],
} satisfies Examples;
