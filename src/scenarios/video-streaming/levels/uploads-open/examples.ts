import type { DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import type { Settings } from '../../../../engine/component';
import { configure, connect, place, startDesign, type Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

interface Choices {
  servers?: Size[];
  type?: DatabaseType;
  workers?: number;
  queue?: Settings | false;
  failedJobs?: boolean;
  gateway?: boolean;
}
const at = { x: 0, y: 0 };
const careful = { remove: 'finished', tries: 'three', order: 'fair' };

function site({ servers = ['L', 'L', 'L'], type = 'relational', workers = 12, queue = careful, failedJobs = true, gateway = false }: Choices): Design {
  const kinds = ['balancer', ...servers.map(() => 'app'), 'cache', 'database', 'storage', 'monitoring'];
  if (workers > 0) kinds.push('worker');
  if (workers > 0 && queue) kinds.push('queue');
  if (failedJobs && queue) kinds.push('failedJobs');
  if (gateway) kinds.push('gateway');
  let design = kinds.reduce((next, kind) => place(kit, next, kind, at), startDesign(kit));
  const ids = servers.map((_, index) => (index === 0 ? 'app' : `app-${index + 1}`));
  ids.forEach((id, index) => (design = configure(design, id, { size: servers[index] })));
  design = configure(design, 'database', { type, size: 'L' });
  design = configure(design, 'monitoring', { signals: ['speed', 'ready', 'waiting', 'workers'] });
  if (workers > 0) design = configure(design, 'worker', { count: workers });
  if (workers > 0 && queue) design = configure(design, 'queue', queue);
  if (gateway) design = configure(design, 'gateway', { perUser: 'limited' });

  const links: [string, string][] = [['viewers', 'balancer'], ['app', 'database'], ['app', 'storage'], ['app', 'cache']];
  if (workers > 0) links.push(...(queue ? ([['app', 'queue'], ['queue', 'worker']] as [string, string][]) : ([['app', 'worker']] as [string, string][])));
  if (failedJobs && queue) links.push(['queue', 'failedJobs']);
  links.push(...ids.map((id): [string, string] => ['balancer', id]));
  if (gateway) links.push(['viewers', 'gateway']);
  return links.reduce((next, [from, to]) => connect(kit, next, from, to), design);
}
const alert = answer('crash', 'corrupt', 'bulk', 'longFilms', 'twice');

export default {
  wins: [
    { name: 'creators take turns in the queue', design: site({}), play: alert },
    { name: 'a gateway with a limit for each creator', design: site({ gateway: true, workers: 14, queue: { ...careful, order: 'arrival' } }), play: alert },
  ],
  fails: [
    { name: 'servers that encode videos themselves', design: site({ workers: 0, failedJobs: false, queue: false }), play: alert },
    { name: 'servers that wait for the workers', design: site({ queue: false, failedJobs: false }), play: alert },
    { name: 'a queue with its first settings', design: site({ queue: { remove: 'taken', tries: 'forever', order: 'arrival' }, failedJobs: false }) },
    { name: 'too few workers', design: site({ workers: 4 }), play: alert },
    { name: 'the two servers of level 2', design: site({ servers: ['L', 'L'] }), play: alert },
    { name: 'a column-storage database', design: site({ type: 'columnar' }), play: alert },
  ],
} satisfies Examples;
