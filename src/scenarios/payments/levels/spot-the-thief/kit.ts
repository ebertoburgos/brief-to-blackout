import { choice } from '../../../../components/choice';
import { featureStore, modelServer, SERVER_PRICE } from '../../../../components/learning';
import { monitoring } from '../../../../components/monitoring';
import { fraudRules } from '../../../../components/payments';
import { serverGroup } from '../../../../components/server-group';
import { eventStream, streamProcessor } from '../../../../components/stream';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { reader, records, shoppers } from '../../company';

export interface ThiefMetrics extends Metrics {
  /** The share of the money that thieves pay with stolen cards. */
  stolen: number;
  /** The share of honest shoppers who are refused. */
  refused: number;
  decideMs: number;
  /** Minutes until something that just happened is known. */
  factAge: number;
  modelLoad: number;
  streamLoad: number;
}

export const PAYMENTS = 500;
export const REQUESTS = 5000;
/** Payments that one machine handles each second. */
export const PER_MODEL = 100;
export const PER_PROCESSOR = 100;
export const PER_PARTITION = 100;
export const limits = { stolen: 0.001, refused: 0.01, decideMs: 100, factAge: 10 };
export const SERVERS = [2, 3, 4, 6];
export const MODELS = [2, 4, 6, 8, 12];
export const PROCESSORS = [2, 4, 8, 12];

const share = (value: number) => `${(value * 100).toFixed(2)}%`;
const signals: Record<string, Signal<ThiefMetrics>> = {
  stolen: {
    name: 'Money paid with stolen cards',
    short: 'Stolen',
    on: 'shoppers',
    value: (m) => m.stolen,
    text: (m) => share(m.stolen),
    limit: () => limits.stolen,
  },
  refused: {
    name: 'Honest shoppers who are refused',
    short: 'Refused',
    on: 'shoppers',
    value: (m) => m.refused,
    text: (m) => share(m.refused),
    limit: () => limits.refused,
  },
  decide: {
    name: 'Time to decide',
    short: 'Decides in',
    on: 'app',
    value: (m) => m.decideMs,
    text: (m) => `${Math.round(m.decideMs)} ms`,
    limit: () => limits.decideMs,
  },
  factAge: {
    name: 'Age of “the last ten minutes”',
    short: 'Facts',
    on: 'features',
    value: (m) => Math.min(m.factAge, 4 * limits.factAge),
    text: (m) => (m.factAge >= 1440 ? 'a day' : m.factAge < 1 ? 'seconds' : `${Math.round(m.factAge)} min`),
    limit: () => limits.factAge,
  },
  modelLoad: load('Load of the model server', 'Load', 'model', (m) => m.modelLoad),
  streamLoad: load('Load of the event stream', 'Load', 'stream', (m) => m.streamLoad),
};

/** How long it keeps payments plays no part here, because they are counted at once. */
const stream = eventStream({
  summary: 'Keeps a list of every payment, in order. Others can follow it at their own speed.',
  keys: { shop: 'The same shop', card: 'The same card' },
  facts: ({ partitions }) => [{ name: 'Together', value: `${((partitions as number) * PER_PARTITION).toLocaleString('en')} payments per second` }],
  describe: ({ partitions }) => `${partitions} partitions`,
  spot: { x: 210, y: 290 },
});

export const kit: Kit = {
  components: {
    shoppers: shoppers('500 payments a second', { summary: 'Nearly all of them are honest. In 1,000 payments, one is made with a stolen card.', spot: { x: 0, y: 120 } }),
    app: serverGroup(SERVERS, { spot: { x: 210, y: 120 } }),
    rules: fraudRules({ spot: { x: 420, y: 0 } }),
    database: records({
      summary: 'Holds shops, orders and payments.',
      chooserTitle: 'Choose a database for orders and payments',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      spot: { x: 420, y: 130 },
    }),
    stream: { ...stream, fields: stream.fields.filter(({ key }) => key !== 'keep') },
    processor: streamProcessor({
      counts: PROCESSORS,
      summary: 'Counts payments as they arrive, such as “this card, in the last ten minutes”. Each partition is read by one machine.',
      facts: ({ count }) => [{ name: 'Together', value: `${((count as number) * PER_PROCESSOR).toLocaleString('en')} payments per second` }],
      spot: { x: 430, y: 290 },
    }),
    features: featureStore({
      summary: 'Holds facts about each card, such as “five shops in ten minutes”, and gives the same ones to training and to live use.',
      rank: 38,
      spot: { x: 650, y: 290 },
    }),
    model: modelServer({
      counts: MODELS,
      summary: 'Machines that ask a model how likely it is that a payment is stolen. It has learned from millions of old payments.',
      describe: ({ count }) => `${count} machines`,
      facts: ({ count }) => [{ name: 'Together', value: `${((count as number) * PER_MODEL).toLocaleString('en')} payments per second` }],
      defaults: { count: MODELS[0], late: 'wait' },
      fields: [
        {
          type: 'select',
          key: 'count',
          label: 'Machines',
          changing: 'Changing the number',
          seconds: 5,
          choices: () => MODELS.map((count) => ({ value: count, name: `${count} machines, $${(count * SERVER_PRICE).toFixed(2)} per hour` })),
        },
        choice('late', 'If the model has no answer in 50 ms', { wait: 'Wait for it', rules: 'Decide without it' }),
      ],
      spot: { x: 650, y: 100 },
    }),
    monitoring: monitoring(['stolen', 'refused'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('shoppers', 'app', 'the payments'),
    way('app', 'rules', 'each payment, to decide'),
    way('app', 'model', 'each payment, to decide'),
    way('app', 'database', 'orders and payments', 'needed'),
    way('app', 'stream', 'a copy of each payment'),
    way('stream', 'processor', 'the payments, in order'),
    way('processor', 'features', 'what happened lately'),
    way('features', 'model', 'facts about each card'),
  ],
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['shoppers', 'app'], text: 'Shoppers cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database to save payments' },
    ]);
    if (check.blocking) return check;
    if (!usesRules(design) && !usesModel(design)) return { blocking: false, text: 'For now, nobody looks for thieves' };
    if (['stream', 'processor', 'features'].some((id) => has(design, id)) && !hasFacts(design)) return { blocking: false, text: 'What happened lately does not reach your model yet' };
    return check;
  },
};

export const get = reader(kit);
export const usesRules = (design: Design) => connected(design, 'app', 'rules');
export const usesModel = (design: Design) => connected(design, 'app', 'model');
/** Whether the model knows what a card did in the last minutes. */
export const hasFacts = (design: Design) =>
  usesModel(design) && connected(design, 'app', 'stream') && connected(design, 'stream', 'processor') && connected(design, 'processor', 'features') && connected(design, 'features', 'model');
/** What nobody is sure about gets a question, and not a refusal. */
export const asksWhenInDoubt = (design: Design) => usesRules(design) && get(design, 'rules', 'doubt') === 'ask';
/** Payments per second that the stream can follow. A partition is read by one machine. */
export const streamRoom = (design: Design) =>
  Math.min(get<number>(design, 'stream', 'partitions') * PER_PARTITION, Math.min(get<number>(design, 'processor', 'count'), get<number>(design, 'stream', 'partitions')) * PER_PROCESSOR);
