import type { Region } from '../../../../components/regions';
import { configure, connect, place, startDesign, type Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

interface Choices {
  /** The region of each server. */
  servers: Region[];
  replicas?: Region[];
  router?: boolean;
  cdn?: 'files' | 'pages' | false;
  search?: 'fed' | 'nightly' | false;
  own?: 'nearest' | 'main';
}
const at = { x: 0, y: 0 };
const numbered = (kind: string, index: number) => (index === 0 ? kind : `${kind}-${index + 1}`);

function site({ servers, replicas = [], router = false, cdn = 'files', search = 'fed', own = 'main' }: Choices): Design {
  const kinds = ['balancer', 'cache', 'database', 'storage', 'monitoring', ...servers.map(() => 'app'), ...replicas.map(() => 'replica')];
  if (router) kinds.push('router');
  if (cdn) kinds.push('cdn');
  if (search) kinds.push('searchIndex');
  if (search === 'fed') kinds.push('changeFeed');
  let design = kinds.reduce((next, kind) => place(kit, next, kind, at), startDesign(kit));
  servers.forEach((region, index) => (design = configure(design, numbered('app', index), { size: 'L', region, ownChanges: own })));
  replicas.forEach((region, index) => (design = configure(design, numbered('replica', index), { region })));
  design = configure(design, 'database', { type: 'relational', size: 'L' });
  design = configure(design, 'monitoring', { signals: ['speed', 'start', 'indexAge', 'databaseLoad'] });
  if (cdn) design = configure(design, 'cdn', { keeps: cdn });

  const links: [string, string][] = [['viewers', 'balancer'], ['app', 'database'], ['app', 'storage'], ['app', 'cache']];
  if (search) links.push(['app', 'searchIndex']);
  if (search === 'fed') links.push(['database', 'changeFeed'], ['changeFeed', 'searchIndex']);
  replicas.forEach((_, index) => links.push(['app', numbered('replica', index)], ['database', numbered('replica', index)]));
  servers.forEach((_, index) => links.push(['balancer', numbered('app', index)]));
  if (router) links.push(['viewers', 'router']);
  if (cdn) links.push(['viewers', 'cdn']);
  return links.reduce((next, [from, to]) => connect(kit, next, from, to), design);
}
const world: Region[] = ['europe', 'asia', 'southAmerica'];
const alert = answer('oldTitle', 'removedFilm', 'staleSearch', 'carelessRelease', 'lostLink', 'licence');

export default {
  wins: [
    { name: 'servers and data on every continent', design: site({ servers: world, replicas: ['asia', 'southAmerica'], router: true }), play: alert },
    { name: 'one region, with pages in the CDN', design: site({ servers: ['europe', 'europe'], cdn: 'pages' }), play: alert },
  ],
  fails: [
    { name: 'more servers in Europe', design: site({ servers: ['europe', 'europe', 'europe', 'europe'], cdn: false, search: false }), play: alert },
    { name: 'servers abroad that read from Europe', design: site({ servers: world, router: true, search: 'nightly' }), play: alert },
    { name: 'a CDN and nothing else', design: site({ servers: ['europe', 'europe', 'europe'], search: false }), play: alert },
  ],
} satisfies Examples;
