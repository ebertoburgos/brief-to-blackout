import { monitoring } from '../../components/monitoring';
import { server, type Size } from '../../components/server';
import { users } from '../../components/users';
import type { Kit, Settings } from '../../engine/component';
import { connected, settingsOf, type Design } from '../../engine/design';
import { load, milliseconds, percent, type Metrics, type Signal } from '../../engine/signal';
import { way } from '../../engine/wiring';

/** What this system measures. Every scenario has requests, speedMs and errorRate. Add your own. */
export interface TicketMetrics extends Metrics {
  serverLoad: number;
}

/** The limits of the targets, used by the simulation and by the texts. */
export const limits = { speedMs: 500, errorRate: 0.01 };

/** What monitoring can watch. */
const signals: Record<string, Signal<TicketMetrics>> = {
  speed: { name: 'Page speed', short: 'Pages', on: 'visitors', value: (m) => m.speedMs, text: (m) => milliseconds(m.speedMs), limit: () => limits.speedMs },
  errors: { name: 'Errors', short: 'Errors', on: 'visitors', value: (m) => m.errorRate, text: (m) => percent(m.errorRate), limit: () => limits.errorRate },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
};

/** The components that the player can use, in the order of the tray, and the rules for connecting them. */
export const kit: Kit = {
  components: {
    visitors: users('Visitors', 'The people who buy tickets.', '5,000 at once'),
    app: server({ name: 'Ticket server', summary: 'Shows the concerts and sells the tickets.' }),
    monitoring: monitoring(['speed', 'errors']),
  },
  signals,
  ways: [
    way('visitors', 'app', 'the requests for tickets'),
  ],
  check: (design) =>
    connected(design, 'visitors', 'app')
      ? { blocking: false, text: 'Everything is connected' }
      : { blocking: true, text: 'Visitors cannot reach a server yet' },
};

export const serverSize = (design: Design) => settingsOf<Settings & { size: Size }>(kit, design, 'app').size;
