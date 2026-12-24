import type { DatabaseType } from '../../../../components/database';
import { configure, connect, place, startDesign, type Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit, type DispatchSettings } from '../../kit';

const at = { x: 0, y: 0 };

function taxi(type: DatabaseType, settings: Partial<DispatchSettings>, stores = ['index', 'database']): Design {
  let design = ['app', ...stores, 'monitoring'].reduce((next, kind) => place(kit, next, kind, at), startDesign(kit));
  for (const from of ['riders', 'drivers']) design = connect(kit, design, from, 'app');
  for (const store of stores) design = connect(kit, design, 'app', store);
  design = configure(design, 'database', { type });
  design = configure(design, 'monitoring', { signals: ['errors', 'serverLoad', 'positionAge', 'ridersPerDriver'] });
  return configure(design, 'app', { size: 'M', ...settings });
}
const careful = { booking: 'lock', forgetAfter: 30 } as const;
const alert = answer('concert', 'tunnel', 'rain');

export default {
  wins: [
    { name: 'a relational database for rides', design: taxi('relational', careful), play: alert },
    { name: 'a document database for rides', design: taxi('document', careful), play: alert },
  ],
  fails: [
    { name: 'positions in the database', design: taxi('relational', { ...careful, positions: 'database' }, ['database']), play: alert },
    { name: 'no thought for old positions or two riders', design: taxi('relational', {}) },
    { name: 'a server that is too small', design: taxi('relational', { ...careful, size: 'S' }) },
  ],
} satisfies Examples;
