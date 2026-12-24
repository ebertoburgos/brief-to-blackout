import { has, typeOf, type Design } from '../../engine/design';
import type { LevelRules, Target } from '../../engine/level';
import type { Run } from '../../engine/run';
import { notWatched, readSignal, type Reading, type Status } from '../../engine/signal';
import { gaps } from '../../engine/wiring';
import type { NodeView } from '../../ui/canvas/Canvas';

export interface Clue {
  signal: string;
  reading: Reading;
}
export interface Effect {
  /** The id of the broken target. */
  target: string;
  title: string;
  detail: string;
  clues: Clue[];
  question?: { text: string; on: string };
}

/** What the player knows about a signal, which is nothing unless they watch it. */
const read = (run: Run, signal: string): Reading =>
  run.watching(signal) ? readSignal(run.kit.signals[signal], run.metrics) : notWatched;

/** Broken targets the player can see. These are effects, so each one lists the places where the cause could be. */
export function visibleEffects({ targets }: LevelRules, run: Run): Effect[] {
  if (run.notices.some((notice) => notice.excused)) return [];
  const { signals } = run.kit;
  const kinds = new Set(Object.values(run.live.parts).map((part) => part.kind));
  return targets.flatMap(({ id, watch }) => {
    if (!watch || read(run, watch.signal).status !== 'bad') return [];
    return {
      target: id,
      title: watch.title,
      detail: watch.detail(run.metrics),
      question: watch.question?.(run.live),
      clues: watch.causes.filter((signal) => kinds.has(signals[signal].on)).map((signal) => ({ signal, reading: read(run, signal) })),
    };
  });
}

export const readTarget = (run: Run, { watch }: Target): Reading =>
  watch ? read(run, watch.signal) : { text: 'You find out if it happens', status: 'unknown' };

const severity: Record<Status, number> = { unknown: 0, good: 1, warning: 2, bad: 3 };

export function viewDesign({ kit }: LevelRules, design: Design, run: Run | null): Record<string, NodeView> {
  const signals = Object.entries(kit.signals);
  const chosen = Object.values(design.parts).flatMap(({ settings }) => (Array.isArray(settings.signals) ? settings.signals : []));
  const problems = run?.problems ?? [];
  const missing = new Map(gaps(kit, design).map((gap) => [gap.on, gap.short]));

  const view = (id: string): NodeView => {
    const { kind, settings } = design.parts[id];
    const type = typeOf(kit, design, id);
    const detail = type.describe(settings, design, id);
    const own = signals.filter(([, signal]) => signal.on === kind);
    const needs = missing.get(id);
    if (!run) return { detail, needs, watched: own.some(([name]) => chosen.includes(name)) };

    const watched = own.filter(([name]) => run.watching(name));
    const worst = watched
      .map(([, signal]) => ({ signal, ...readSignal(signal, run.metrics) }))
      .sort((a, b) => severity[b.status] - severity[a.status])[0];
    const change = run.pending.find((item) => item.on === id);
    const watches = Array.isArray(settings.signals) && has(run.live, id);
    return {
      detail: worst ? `${worst.signal.short} ${worst.text}` : detail,
      needs,
      watched: watched.length > 0,
      status: worst?.status ?? (watches ? 'good' : 'unknown'),
      secondsLeft: problems.find((problem) => problem.on === id)?.secondsLeft,
      change: change && {
        label: change.label,
        progress: Math.min(1, Math.max(0, 1 - (change.readyAt - run.time) / change.total)),
        secondsLeft: Math.max(0, Math.ceil(change.readyAt - run.time)),
      },
    };
  };
  return Object.fromEntries(Object.keys(design.parts).map((id) => [id, view(id)]));
}
