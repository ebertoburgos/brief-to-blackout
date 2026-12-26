import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

type Links = [string, string][];
const DIRECT: Links = [['shoppers', 'gateway'], ['gateway', 'app'], ['shoppers', 'cardVault'], ['cardVault', 'link']];
const AT_THE_GATE: Links = [['shoppers', 'firewall'], ['firewall', 'gateway'], ['gateway', 'app'], ['gateway', 'cardVault'], ['cardVault', 'link']];

const company = (change: Parts = {}, front: Links = DIRECT): Design =>
  build(
    kit,
    {
      gateway: { perUser: 'limited' },
      app: { count: 5, price: 'order' },
      cardVault: { keep: 'number', token: 'chain', machines: 'one' },
      link: {},
      database: { type: 'relational', size: 'M' },
      releases: { rollout: 'few', checks: 'review' },
      monitoring: { signals: ['speed', 'errors', 'places', 'vaultLoad'] },
      ...change,
    },
    [...front, ['app', 'link'], ['link', 'cards'], ['app', 'database']],
  );
const alert = answer('bots', 'newForm', 'stolenKey', 'securityCode', 'vaultBusy', 'price');

export default {
  wins: [
    { name: 'cards go straight to the vault', design: company(), play: alert },
    {
      name: 'the gate swaps each number for a token',
      design: company({ firewall: { mode: 'block' }, database: { type: 'document', size: 'M' }, cardVault: { keep: 'number', token: 'chain', machines: 'two' }, releases: { rollout: 'all', checks: 'none' } }, AT_THE_GATE),
      play: alert,
    },
  ],
  fails: [
    { name: 'card numbers in the main database', design: company({ cardVault: null }, [['shoppers', 'gateway'], ['gateway', 'app']]), play: alert },
    { name: 'a vault behind the servers', design: company({ gateway: null, releases: null }, [['shoppers', 'app'], ['app', 'cardVault'], ['cardVault', 'link']]) },
    { name: 'too few servers', design: company({ app: { count: 3 } }), play: alert },
    { name: 'the first settings of every part', design: company({ gateway: {}, app: {}, cardVault: {}, releases: {} }) },
  ],
} satisfies Examples;
