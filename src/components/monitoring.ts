import type { ComponentType, Settings } from '../engine/component';

export interface MonitoringSettings extends Settings {
  signals: string[];
}

const SLOTS = 4;

/** Shows the signals of the kit. A run without it keeps the player in the dark. */
export const monitoring = (watchedAtFirst: string[], extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Monitoring',
  summary: 'Shows you what happens inside the system during a run.',
  alone: 'It sees every component by itself.',
  icon: 'monitoring',
  spot: { x: 220, y: 280 },
  startSeconds: 5,
  price: () => 0.8,
  priceNote: '$0.80',
  describe: ({ signals }) => `Watching ${(signals as string[]).length} of ${SLOTS}`,
  defaults: { signals: watchedAtFirst },
  fields: [{ type: 'signals', key: 'signals', label: 'Watch', changing: 'Updating signals', seconds: 2, slots: SLOTS }],
  ...extra,
});
