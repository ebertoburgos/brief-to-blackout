import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

type Links = [string, string][];
const BOTH: Links = [['people', 'firewall'], ['firewall', 'gateway'], ['gateway', 'app']];

const network = (change: Parts = {}, front: Links = BOTH): Design =>
  build(
    kit,
    {
      firewall: { mode: 'block', flood: 'absorb' },
      gateway: { perUser: 'limited' },
      app: { count: 6, rights: 'own' },
      signIn: { proof: 'second', tries: 'five', ticket: 'hour' },
      database: { type: 'relational', size: 'L' },
      backups: { keep: 'month' },
      vault: { change: 'never' },
      log: { keep: 'year' },
      monitoring: { signals: ['errors', 'wrongPasswords', 'stolen', 'serverLoad'] },
      ...change,
    },
    [...front, ['app', 'signIn'], ['app', 'database'], ['database', 'backups']],
  );
const alert = answer('passwords', 'search', 'key', 'robots', 'copies', 'oldAccount', 'locked');

export default {
  wins: [
    { name: 'a guard for each door', design: network(), play: alert },
    {
      name: 'fewer guards, and quick answers',
      design: network(
        { gateway: null, firewall: { mode: 'block', flood: 'pass' }, signIn: { proof: 'password', tries: 'five', ticket: 'hour' }, vault: { change: 'day' }, database: { type: 'document', size: 'L' } },
        [['people', 'firewall'], ['firewall', 'app']],
      ),
      play: alert,
    },
  ],
  fails: [
    { name: 'nothing but servers and a database', design: network({ firewall: null, gateway: null, signIn: null, backups: null, vault: null, log: null, app: { count: 6 } }, [['people', 'app']]), play: alert },
    { name: 'the first settings of every guard', design: network({ firewall: {}, gateway: {}, signIn: {}, backups: {}, vault: {}, log: {}, app: { count: 6 } }) },
    { name: 'a wall in front, and nothing behind it', design: network({ signIn: null, vault: null, log: null, app: { count: 6 } }), play: alert },
  ],
} satisfies Examples;
