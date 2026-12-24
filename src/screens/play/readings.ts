import {
  databaseTypes,
  signals,
  type ComponentKind,
  type Signal,
} from '../../components/catalog';
import type { Status } from '../../components/Icon';
import type { NodeView } from '../../canvas/Canvas';
import type { TargetId } from '../../levels/level-1';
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
