import {
  databaseTypes,
  signals,
  type ComponentKind,
  type Signal,
} from '../../components/catalog';
import type { Status } from '../../components/Icon';
import type { NodeView } from '../../canvas/Canvas';
import type { TargetId } from '../../scenarios/video-streaming/levels/launch';
import { has, type Design } from '../../design/design';
import { targets, type Metrics, type Simulation } from '../../simulation/simulation';
import type { Reading } from '../Targets';

const percent = (value: number) => `${Math.round(value * 100)}%`;
const milliseconds = (value: number) => (value >= 3000 ? 'timing out' : `${Math.round(value)} ms`);
const against = (value: number, limit: number): Status => (value > limit ? 'bad' : value > limit * 0.8 ? 'warning' : 'good');

export function readSignal(signal: Signal, metrics: Metrics): Reading {
  switch (signal) {
    case 'speed':
      return { text: milliseconds(metrics.speedMs), status: against(metrics.speedMs, targets.speedMs) };
    case 'errors':
      return { text: `${(metrics.errorRate * 100).toFixed(1)}%`, status: against(metrics.errorRate, targets.errorRate) };
    case 'traffic':
      return { text: `${Math.round(metrics.requests)}/s`, status: 'good' };
    case 'search':
      return { text: milliseconds(metrics.searchMs), status: against(metrics.searchMs, targets.searchMs) };
    case 'serverLoad':
      return { text: percent(metrics.serverLoad), status: against(metrics.serverLoad, 0.95) };
    case 'memory':
      return { text: percent(metrics.memory), status: against(metrics.memory, 0.95) };
    case 'network':
      return { text: percent(metrics.networkLoad), status: against(metrics.networkLoad, 0.95) };
    case 'databaseLoad':
      return { text: percent(metrics.databaseLoad), status: against(metrics.databaseLoad, 0.95) };
    case 'space':
      return {
        text: `${metrics.spaceUsedGb.toFixed(1)} of ${metrics.spaceGb} GB`,
        status: against(metrics.spaceUsedGb / metrics.spaceGb, 0.95),
      };
  }
}

/** The plain number behind a signal, for charts. */
export function valueOf(signal: Signal, metrics: Metrics): number {
  const values: Record<Signal, number> = {
    speed: metrics.speedMs,
    errors: metrics.errorRate,
    traffic: metrics.requests,
    search: metrics.searchMs,
    serverLoad: metrics.serverLoad,
    memory: metrics.memory,
    network: metrics.networkLoad,
    databaseLoad: metrics.databaseLoad,
    space: metrics.spaceUsedGb,
  };
  return values[signal];
}

/** The most a signal should reach. Traffic has no limit, because more viewers is good news. */
export function limitOf(signal: Signal, metrics?: Metrics): number | undefined {
  if (signal === 'traffic') return undefined;
  if (signal === 'speed') return targets.speedMs;
  if (signal === 'errors') return targets.errorRate;
  if (signal === 'search') return targets.searchMs;
  return signal === 'space' ? metrics?.spaceGb : 1;
}

export interface Clue {
  signal: Signal;
  reading: Reading;
}
export interface Effect {
  kind: 'errors' | 'speed' | 'search';
  title: string;
  detail: string;
  clues: Clue[];
  /** Something about the design that is worth questioning. */
  question?: string;
}

const causes: Record<Effect['kind'], Signal[]> = {
  errors: ['space', 'network', 'databaseLoad'],
  speed: ['network', 'serverLoad', 'databaseLoad'],
  search: ['databaseLoad', 'network'],
};

/** Broken targets the player can see. These are effects, so each one lists the places where the cause could be. */
export function visibleEffects(simulation: Simulation): Effect[] {
  const { metrics } = simulation;
  const texts: Record<Effect['kind'], [string, string]> = {
    errors: ['Viewers are getting errors', `${percent(metrics.errorRate)} of requests fail. The target is under 1%.`],
    speed: ['Pages are slow for viewers', `${metrics.speedMs >= 3000 ? 'Pages time out' : `Pages take ${milliseconds(metrics.speedMs)}`}. The target is ${targets.speedMs} ms.`],
    search: ['Support searches are slow', `${metrics.searchMs >= 3000 ? 'Searches time out' : `A search takes ${milliseconds(metrics.searchMs)}`}. The target is 1 second.`],
  };
  if (simulation.restartSecondsLeft !== null) return [];
  const { accounts } = simulation.live.settings.app;
  return (Object.keys(texts) as Effect['kind'][])
    .filter((kind) => simulation.watching(kind) && readSignal(kind, metrics).status === 'bad')
    .map((kind) => ({
      kind,
      title: texts[kind][0],
      detail: texts[kind][1],
      question:
        kind !== 'speed' && accounts === 'disk' ? 'Accounts and watch history sit on the server’s own small disk. Is that the right place?' : undefined,
      clues: causes[kind]
        .filter((signal) => has(simulation.live, signals[signal].on))
        .map((signal) => ({
          signal,
          reading: simulation.watching(signal) ? readSignal(signal, metrics) : { text: 'Not watched', status: 'unknown' },
        })),
    }));
}

const targetSignals: Record<Exclude<TargetId, 'kept'>, Signal> = { errors: 'errors', speed: 'speed', search: 'search' };

export function readTargets(simulation: Simulation): Record<TargetId, Reading> {
  const read = (target: keyof typeof targetSignals): Reading => {
    const signal = targetSignals[target];
    return simulation.watching(signal) ? { ...readSignal(signal, simulation.metrics) } : { text: 'Not watched', status: 'unknown' };
  };
  return {
    errors: read('errors'),
    speed: read('speed'),
    search: read('search'),
    kept: { text: 'You find out if it happens', status: 'unknown' },
  };
}

function describe(kind: ComponentKind, design: Design): string {
  const { app, database, monitoring } = design.settings;
  switch (kind) {
    case 'viewers':
      return '100 at once';
    case 'app':
      return `Size ${app.size}`;
    case 'storage':
      return app.videos === 'storage' ? 'Videos' : 'Empty';
    case 'database':
      return database.type ? `${databaseTypes[database.type].name}, ${database.size}` : 'Choose a type';
    case 'monitoring':
      return `Watching ${monitoring.signals.length} of 4`;
  }
}

const severity: Record<Status, number> = { unknown: 0, good: 1, warning: 2, bad: 3 };

export function viewDesign(design: Design, simulation: Simulation | null): Partial<Record<ComponentKind, NodeView>> {
  const views: Partial<Record<ComponentKind, NodeView>> = {};
  const problems = simulation?.problems ?? [];
  for (const kind of Object.keys(design.positions) as ComponentKind[]) {
    if (!simulation) {
      const watched = has(design, 'monitoring') && design.settings.monitoring.signals.some((signal) => signals[signal].on === kind);
      views[kind] = { detail: describe(kind, design), watched };
      continue;
    }
    const watchedSignals = (Object.keys(signals) as Signal[]).filter(
      (signal) => signals[signal].on === kind && simulation.watching(signal),
    );
    const worst = watchedSignals
      .map((signal) => ({ signal, ...readSignal(signal, simulation.metrics) }))
      .sort((a, b) => severity[b.status] - severity[a.status])[0];
    const change = simulation.pending.find((item) => item.on === kind);
    const live = kind === 'monitoring' && has(simulation.live, 'monitoring');
    views[kind] = {
      detail: worst ? `${signals[worst.signal].short} ${worst.text}` : describe(kind, design),
      watched: watchedSignals.length > 0,
      status: worst?.status ?? (live ? 'good' : 'unknown'),
      secondsLeft: problems.find((problem) => problem.on === kind)?.secondsLeft,
      change: change && {
        label: change.label,
        progress: Math.min(1, Math.max(0, 1 - (change.readyAt - simulation.time) / change.total)),
        secondsLeft: Math.max(0, Math.ceil(change.readyAt - simulation.time)),
      },
    };
  }
  return views;
}
