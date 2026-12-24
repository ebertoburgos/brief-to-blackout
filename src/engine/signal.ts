export type Status = 'good' | 'warning' | 'bad' | 'unknown';

export interface Reading {
  text: string;
  status: Status;
}

/** What every system measures, whatever it does. Each scenario adds its own measurements. */
export interface Metrics {
  /** Requests that arrive each second. */
  requests: number;
  /** The time 95% of requests stay under. */
  speedMs: number;
  /** The share of requests that fail, from 0 to 1. */
  errorRate: number;
}

/** Something that monitoring can watch. */
export interface Signal<M extends Metrics = Metrics> {
  name: string;
  /** Fits on a component's card. */
  short: string;
  /** The kind of component it belongs to. */
  on: string;
  /** The plain number, for charts. */
  value(metrics: M): number;
  text(metrics: M): string;
  /** The most it should reach. Leave it out when more is not worse. */
  limit?(metrics: M): number;
  /** The share of the limit where it counts as broken. */
  brokenAt?: number;
}

export function readSignal(signal: Signal, metrics: Metrics): Reading {
  const text = signal.text(metrics);
  const limit = signal.limit?.(metrics);
  if (limit === undefined) return { text, status: 'good' };
  const share = signal.value(metrics) / limit;
  const broken = signal.brokenAt ?? 1;
  return { text, status: share > broken ? 'bad' : share > broken * 0.8 ? 'warning' : 'good' };
}

export const notWatched: Reading = { text: 'Not watched', status: 'unknown' };

export const TIMEOUT_MS = 3000;
export const percent = (value: number) => `${Math.round(value * 100)}%`;
export const milliseconds = (value: number) => (value >= TIMEOUT_MS ? 'timing out' : `${Math.round(value)} ms`);

/** A signal that shows how full something is. */
export function load<M extends Metrics>(name: string, short: string, on: string, value: (metrics: M) => number): Signal<M> {
  return { name, short, on, value, text: (metrics) => percent(value(metrics)), limit: () => 1, brokenAt: 0.95 };
}
