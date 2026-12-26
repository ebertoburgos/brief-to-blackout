import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

function service(change: Parts = {}): Design {
  const parts: Parts = {
    firewall: { mode: 'block', flood: 'pass' },
    gateway: { perUser: 'limited' },
    app: { count: 4, seen: 'rough', trust: 'believe' },
    signIn: { proof: 'second', tries: 'five', ticket: 'hour' },
    database: { type: 'relational', size: 'L', staff: 'own' },
    backups: { keep: 'month' },
    vault: { change: 'day' },
    accessLog: { keep: 'year' },
    monitoring: { signals: ['errors', 'stolen', 'leaked', 'fake'] },
    ...change,
  };
  const guards = ['firewall', 'gateway'].filter((id) => parts[id]);
  const path = [...guards, 'app'];
  const links: [string, string][] = [['riders', path[0]], ['drivers', path[0]]];
  for (let index = 1; index < path.length; index++) links.push([path[index - 1], path[index]]);
  return build(kit, parts, [...links, ['app', 'signIn'], ['app', 'database'], ['database', 'backups']]);
}
const alert = answer('passwords', 'leakedKey', 'fakeTaxis', 'insider', 'copycat', 'injected', 'flood', 'ransom');

export default {
  wins: [
    { name: 'a firewall, a gateway and positions that are checked', design: service({ app: { count: 4, seen: 'rough', trust: 'check' } }), play: alert },
    {
      name: 'fewer guards, and a firewall that takes in floods',
      design: service({ firewall: { mode: 'block', flood: 'absorb' }, gateway: null, app: { count: 4, seen: 'rough', trust: 'check' }, database: { type: 'document', size: 'L', staff: 'own' }, backups: null }),
      play: alert,
    },
  ],
  fails: [
    { name: 'passwords only, and servers that check them', design: service({ signIn: null, vault: null, accessLog: null }), play: alert },
    { name: 'a strong wall, and everybody inside can see everything', design: service({ signIn: { proof: 'password' }, database: { type: 'relational', size: 'L' }, vault: null, accessLog: null }), play: alert },
    { name: 'the first settings of every part', design: service({ firewall: {}, gateway: {}, app: { count: 4 }, signIn: {}, database: { type: 'relational', size: 'L' }, backups: {}, vault: {}, accessLog: {} }) },
    { name: 'nothing but more servers', design: service({ firewall: null, gateway: null, app: { count: 8 }, signIn: null, database: { type: 'relational', size: 'L' }, backups: null, vault: null, accessLog: null }), play: alert },
  ],
} satisfies Examples;
