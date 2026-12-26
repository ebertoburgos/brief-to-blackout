import type { Target } from './level';
import { milliseconds, percent, TIMEOUT_MS, type Metrics, type Signal } from './signal';

/** What nearly every service watches and promises: pages that open quickly, and without errors. */

export const speedSignal = <M extends Metrics>(on: string, limit: number): Signal<M> => ({
  name: 'Page speed',
  short: 'Pages',
  on,
  value: (m) => m.speedMs,
  text: (m) => milliseconds(m.speedMs),
  limit: () => limit,
});
export const errorSignal = <M extends Metrics>(on: string, limit: number): Signal<M> => ({
  name: 'Errors',
  short: 'Errors',
  on,
  value: (m) => m.errorRate,
  text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
  limit: () => limit,
});

type Watch = NonNullable<Target['watch']>;
export const speedTarget = (users: string, limit: number, causes: string[], question?: Watch['question']): Target => ({
  id: 'speed',
  name: 'Page speed',
  value: `95% within ${limit} ms`,
  requirement: `Pages within ${limit} ms`,
  known: true,
  watch: {
    signal: 'speed',
    title: `Pages are slow for ${users}`,
    detail: ({ speedMs }) => `${speedMs >= TIMEOUT_MS ? 'Pages time out' : `Pages take ${milliseconds(speedMs)}`}. The target is ${limit} ms.`,
    causes,
    question,
  },
});
export const errorTarget = (users: string, causes: string[], question?: Watch['question']): Target => ({
  id: 'errors',
  name: 'Errors',
  value: 'Under 1%',
  requirement: 'Errors under 1%',
  known: true,
  watch: {
    signal: 'errors',
    title: `${users[0].toUpperCase()}${users.slice(1)} are getting errors`,
    detail: ({ errorRate }) => `${percent(errorRate)} of requests fail. The target is under 1%.`,
    causes,
    question,
  },
});
