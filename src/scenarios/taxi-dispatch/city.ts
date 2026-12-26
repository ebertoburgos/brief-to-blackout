import { serverGroup } from '../../components/server-group';
import type { ComponentType, Kit, Settings } from '../../engine/component';
import { settingsOf, type Design } from '../../engine/design';
import type { Target } from '../../engine/level';
import { percent, TIMEOUT_MS, type Metrics, type Signal } from '../../engine/signal';
import { seconds } from './kit';

/** Shared by the levels after the first one, where the service has several servers. */

/** Reads one setting of a part, or its default when the part is not in the design. */
export const reader =
  (kit: Kit) =>
  <T>(design: Design, id: string, key: string) =>
    settingsOf<Settings>(kit, design, id)[key] as T;

export const DISPATCH = {
  name: 'Dispatch servers',
  summary: 'Large servers that receive positions and find a driver for each rider. A load balancer in front of them shares the work.',
};
export const dispatchServers = (counts: number[], extra: Partial<ComponentType> = {}) => serverGroup(counts, { ...DISPATCH, spot: { x: 210, y: 200 }, ...extra });

/** These levels are not about running out of space. */
export const withoutSpace = (type: ComponentType): ComponentType => ({ ...type, fields: type.fields.filter((field) => field.key !== 'space') });

export const matchSignal = <M extends Metrics>(limit: number): Signal<M> => ({
  name: 'Time to find a driver',
  short: 'Match in',
  on: 'riders',
  value: (m) => m.speedMs,
  text: (m) => seconds(m.speedMs),
  limit: () => limit,
});
export const failedSignal = <M extends Metrics>(limit: number): Signal<M> => ({
  name: 'Failed rides',
  short: 'Failed',
  on: 'riders',
  value: (m) => m.errorRate,
  text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
  limit: () => limit,
});

type Watch = NonNullable<Target['watch']>;
export const matchTarget = (limit: number, causes: string[], question?: Watch['question']): Target => ({
  id: 'speed',
  name: 'Finding a driver',
  value: `Within ${limit / 1000} seconds`,
  requirement: `A driver within ${limit / 1000} seconds`,
  known: true,
  watch: {
    signal: 'speed',
    title: 'Riders wait too long for a driver',
    detail: ({ speedMs }) => `${speedMs >= TIMEOUT_MS ? 'The search gives up' : `Finding one takes ${seconds(speedMs)}`}. The target is ${limit / 1000} seconds.`,
    causes,
    question,
  },
});
export const failedTarget = (causes: string[], question?: Watch['question']): Target => ({
  id: 'errors',
  name: 'Failed rides',
  value: 'Under 1%',
  requirement: 'Failed rides under 1%',
  known: true,
  watch: {
    signal: 'errors',
    title: 'Riders are not getting a taxi',
    detail: ({ errorRate }) => `${percent(errorRate)} of ride requests fail. The target is under 1%.`,
    causes,
    question,
  },
});
