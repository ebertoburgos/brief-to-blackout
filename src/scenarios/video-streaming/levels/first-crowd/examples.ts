import type { DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import { configure, connect, place, startDesign, type Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const at = { x: 0, y: 0 };
const wire = (design: Design, links: [string, string][]) => links.reduce((next, [from, to]) => connect(kit, next, from, to), design);

function crowd(servers: Size[], type: DatabaseType, database: Size, extra: { cache?: boolean } = {}): Design {
  const kinds = ['balancer', ...servers.map(() => 'app'), 'database', 'storage', 'monitoring', ...(extra.cache === false ? [] : ['cache'])];
  let design = kinds.reduce((next, kind) => place(kit, next, kind, at), startDesign(kit));
  servers.forEach((size, index) => (design = configure(design, index === 0 ? 'app' : `app-${index + 1}`, { size })));
  design = configure(design, 'database', { type, size: database });
  design = configure(design, 'monitoring', { signals: ['speed', 'servers', 'databaseLoad', 'cacheMemory'] });
  design = wire(design, [['viewers', 'balancer'], ['app', 'database'], ['app', 'storage'], ['app', 'cache']]);
  return wire(design, servers.map((_, index) => ['balancer', index === 0 ? 'app' : `app-${index + 1}`]));
}
const alert = answer('crash', 'premiere', 'cacheRestart');

export default {
  wins: [
    { name: 'two large servers and a cache', design: crowd(['L', 'L'], 'relational', 'M'), play: alert },
    { name: 'four medium servers and a cache', design: crowd(['M', 'M', 'M', 'M'], 'relational', 'M'), play: alert },
  ],
  fails: [
    { name: 'one large server', design: crowd(['L'], 'relational', 'M'), play: alert },
    { name: 'servers without room for a crash', design: crowd(['M', 'M', 'M'], 'relational', 'M') },
    { name: 'no cache', design: crowd(['L', 'L'], 'relational', 'L', { cache: false }), play: alert },
    { name: 'a key-value database', design: crowd(['L', 'L'], 'keyValue', 'M'), play: alert },
  ],
} satisfies Examples;
