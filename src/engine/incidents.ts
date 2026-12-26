import type { EventState, Fix, Problem } from './run';
import { Run } from './run';
import type { Metrics } from './signal';

/** Something the player can do about an incident that takes time but does not change the design. */
export interface Answer {
  action: string;
  name: string;
  seconds: number;
  /** What it costs besides time, such as "searches stop meanwhile". Free if left out. */
  price?: string;
}

/** What people often do first, although it does not help. It keeps everybody busy meanwhile. */
export interface Detour {
  name: string;
  seconds: number;
  /** Why it did not help. Shown once it is done. */
  result: string;
}

/** Stops the damage for a while. The cause is still there, so it comes back unless the player also uses an answer. */
export interface Stopgap {
  name: string;
  seconds: number;
  /** For how long it helps, in seconds. */
  holds: number;
  /** What the player reads while it helps. */
  result: string;
}

/** One thing that can go wrong, described as data. */
export interface Incident {
  /** The part it happens on. */
  on: string;
  title: string;
  detail: string | (() => string);
  /** Watching any of these signals is enough to notice it. */
  seenBy: string[];
  /** Seconds between the first sign and the moment it strikes. A function if that depends on the design. */
  warning?: number | (() => number);
  /** False when the design cannot be hurt this way. */
  exposed?: () => boolean;
  /** Whether users notice, once it has struck. Leave it out for something that hurts at once. */
  hurts?: () => boolean;
  /** Any one of these ends it. */
  answers: Answer[];
  detour?: Detour;
  /** Buys time, once. Attackers, for example, come back another way. */
  stopgap?: Stopgap;
  /** Changes to the design that help as well. */
  changes?: () => Fix[];
}

const detourOf = (kind: string) => `detour ${kind}`;
const stopgapOf = (kind: string) => `stopgap ${kind}`;

/** Long enough for an unanswered incident to reach the users. */
const WATCHED_SECONDS = 58;

/** A run whose problems are a list of incidents. A level adds its traffic, and what each incident does to it. */
export abstract class IncidentRun<M extends Metrics = Metrics> extends Run<M> {
  protected abstract readonly incidents: Record<string, Incident>;
  private readonly doneAt = new Map<string, number>();
  /** Until when everybody works on something that does not help. */
  private busyUntil = 0;

  act(action: string) {
    if (this.doneAt.has(action)) return;
    const start = Math.max(this.time, this.busyUntil);
    const detour = Object.entries(this.incidents).find(([kind, incident]) => incident.detour && detourOf(kind) === action)?.[1].detour;
    if (detour) {
      this.busyUntil = start + detour.seconds;
      this.doneAt.set(action, this.busyUntil);
      return;
    }
    const stopgap = Object.entries(this.incidents).find(([kind, incident]) => incident.stopgap && stopgapOf(kind) === action)?.[1].stopgap;
    if (stopgap) {
      this.doneAt.set(action, start + stopgap.seconds);
      return;
    }
    const answer = Object.values(this.incidents)
      .flatMap(({ answers }) => answers)
      .find((item) => item.action === action);
    if (answer) this.doneAt.set(action, start + answer.seconds);
  }

  protected solved = (kind: string) => this.incidents[kind].answers.some(({ action }) => this.time >= (this.doneAt.get(action) ?? Infinity));

  private warning(kind: string): number {
    const { warning = 0 } = this.incidents[kind];
    return typeof warning === 'number' ? warning : warning();
  }

  /** The incident, from its first sign until the player has dealt with it. */
  private open(kind: string): EventState | undefined {
    const event = this.active(kind);
    return event && !this.solved(kind) && (this.incidents[kind].exposed?.() ?? true) ? event : undefined;
  }
  /** The moment until which a stopgap helps, or undefined if it does not help now. */
  private heldUntil(kind: string): number | undefined {
    const from = this.doneAt.get(stopgapOf(kind)) ?? Infinity;
    const until = from + (this.incidents[kind].stopgap?.holds ?? 0);
    return this.time >= from && this.time < until ? until : undefined;
  }
  /** True while the incident does its damage. */
  protected striking = (kind: string) => {
    const event = this.open(kind);
    return event !== undefined && this.time >= event.at + this.warning(kind) && this.heldUntil(kind) === undefined;
  };
  /** Seconds since it struck, or 0. */
  protected strikingFor = (kind: string) =>
    this.striking(kind) ? this.time - this.event(kind)!.at - this.warning(kind) : 0;

  get problems(): Problem[] {
    return Object.entries(this.incidents).flatMap(([kind, incident]) => {
      const event = this.open(kind);
      if (!event || !incident.seenBy.some((signal) => this.watching(signal))) return [];
      const left = Math.ceil(Math.max(event.at + this.warning(kind), this.heldUntil(kind) ?? 0) - this.time);
      return {
        kind,
        on: incident.on,
        title: incident.title,
        detail: typeof incident.detail === 'string' ? incident.detail : incident.detail(),
        failing: this.striking(kind) && (incident.hurts?.() ?? true),
        secondsLeft: left > 0 ? left : null,
        note: this.note(kind),
        fixes: this.withDetour(kind, [
          ...incident.answers.map(({ action, name, seconds, price }) => ({
            name,
            cost: `${seconds} s, ${price ?? 'free'}`,
            used: this.doneAt.has(action),
            action,
          })),
          ...(incident.changes?.() ?? []),
          ...this.stopgapFix(kind),
        ]),
      };
    });
  }

  /** Adds the detour before or after the answers. Its place is always the same for one problem, but gives nothing away. */
  private withDetour(kind: string, fixes: Fix[]): Fix[] {
    const { detour } = this.incidents[kind];
    if (!detour) return fixes;
    const action = detourOf(kind);
    const fix = { name: detour.name, cost: `${detour.seconds} s, free`, used: this.doneAt.has(action), action, wrong: true };
    return kind.length % 2 === 0 ? [fix, ...fixes] : [...fixes, fix];
  }
  /** Comes last, so that the lasting answers are read first. */
  private stopgapFix(kind: string): Fix[] {
    const { stopgap } = this.incidents[kind];
    if (!stopgap) return [];
    const action = stopgapOf(kind);
    const done = this.time >= (this.doneAt.get(action) ?? Infinity);
    const status = done ? (this.heldUntil(kind) === undefined ? 'It has worn off' : 'Holds for now') : undefined;
    return [{ name: stopgap.name, cost: `${stopgap.seconds} s, free. It will not last`, used: this.doneAt.has(action), action, status }];
  }
  private note(kind: string): string | undefined {
    const { detour, stopgap } = this.incidents[kind];
    if (stopgap && this.heldUntil(kind) !== undefined) return stopgap.result;
    return detour && this.time >= (this.doneAt.get(detourOf(kind)) ?? Infinity) ? detour.result : undefined;
  }

  protected judge() {
    const latest = this.events.filter((event) => this.time >= event.at).at(-1)?.kind;
    for (const [kind, incident] of Object.entries(this.incidents)) {
      const hurt = this.event(kind)?.hurtAt != null;
      const hurts = incident.hurts?.() ?? false;
      // Once it has hurt, it lasts until the cause is gone and what piled up is done.
      const hurting = this.striking(kind) ? hurt || (incident.hurts?.() ?? true) : hurt && hurts && kind === latest;
      // A stopgap only moves the moment when it strikes, so there is more to wait for.
      const extra = this.doneAt.has(stopgapOf(kind)) ? incident.stopgap!.holds : 0;
      this.follow(kind, hurting, WATCHED_SECONDS + this.warning(kind) + extra);
    }
  }
}
