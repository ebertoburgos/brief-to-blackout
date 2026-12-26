import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

type Links = [string, string][];
const WATCHED = { signals: ['errors', 'toThief', 'copied', 'serverLoad'] };

const company = (change: Parts = {}, front: Links = [['shoppers', 'firewall'], ['firewall', 'app']]): Design => {
  const parts: Parts = {
    firewall: { mode: 'block' },
    app: { count: 4, refunds: 'limit' },
    signIn: { proof: 'key', rights: 'own' },
    link: {},
    database: { type: 'relational', size: 'M' },
    backups: { keep: 'month' },
    vault: { change: 'day' },
    log: { keep: 'year' },
    monitoring: WATCHED,
    ...change,
  };
  const lines: Links = [...front, ['staff', 'app'], ['app', 'signIn'], ['app', 'link'], ['link', 'cards'], ['app', 'database'], ['database', 'backups']];
  return build(kit, parts, lines.filter((line) => line.every((id) => ['shoppers', 'staff', 'cards'].includes(id) || parts[id])));
};
const DIRECT: Links = [['shoppers', 'app']];
const alert = answer('refunds', 'key', 'copying', 'traces', 'library', 'passwords', 'locked');

export default {
  wins: [
    { name: 'something in the way of every step', design: company(), play: alert },
    {
      name: 'a simple sign-in, small rights, and quick answers',
      design: company({ firewall: null, signIn: { proof: 'password', rights: 'own' }, database: { type: 'document', size: 'M' }, vault: { change: 'never' } }, DIRECT),
      play: alert,
    },
  ],
  fails: [
    { name: 'everybody can do everything', design: company({ firewall: null, signIn: null, backups: null, vault: null, log: null, app: { count: 4 } }, DIRECT), play: alert },
    { name: 'only the usual lights', design: company({ signIn: {}, app: { count: 4 }, log: {}, monitoring: {} }), play: alert },
    { name: 'too few servers, and a wall in front', design: company({ signIn: null, log: null, app: { count: 3 } }), play: alert },
    { name: 'the first settings of every guard', design: company({ firewall: {}, signIn: {}, app: { count: 4 }, backups: {}, vault: {}, log: {} }) },
  ],
} satisfies Examples;
