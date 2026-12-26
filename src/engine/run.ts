import type { Connection, Kit, Value } from './component';
import { connected, has, hourlyCost, isComplete, typeOf, type Design } from './design';
import type { RunPlan } from './plan';
import type { Metrics } from './signal';

/**
 * Traffic moves as flows, not single requests: each step works out how many requests of each kind
 * reach each component. Nothing here reads the clock or uses unseeded randomness, so the same design,
 * actions and run code always give the same result.
 */
export const TICKS_PER_SECOND = 10;
const LATE_FIX_SECONDS = 40;
/** Users take this long to report a problem, and as long to notice that it is solved. */
const COMPLAINT_DELAY = 15;

export type Outcome = 'waiting' | 'handled' | 'late' | 'missed';

export interface Pending {
  key: string;
  /** The id of the part that is changing. */
  on: string;
  label: string;
  /** The value being applied, so asking for a different one restarts the wait. */
  value: string;
  readyAt: number;
  total: number;
}
/** One way to answer a problem. It either calls an action of the run or changes the design. */
export interface Fix {
  name: string;
  cost: string;
  /** Already on its way. */
  used: boolean;
  action?: string;
  /** Sounds right, but does not help. The player finds out by trying it. */
  wrong?: boolean;
  /** What became of it, once that is known. */
  status?: string;
  change?: (design: Design) => Design;
}
export interface Problem {
  kind: string;
  /** The id of the part it happens on. */
  on: string;
  title: string;
  detail: string;
  failing: boolean;
  secondsLeft: number | null;
  fixes: Fix[];
  note?: string;
}
/** Something the player is told while it lasts, whether or not they could prevent it. */
export interface Notice {
  title: string;
  text: string;
  status: 'warning' | 'bad';
  /** Not held against the player, so broken targets are not reported while it lasts. */
  excused?: boolean;
}
export interface Complaint {
  kind: string;
  text: string;
  /** When users started to complain. */
  at: number;
  /** When they stopped, or null while it is still happening. */
  solvedAt: number | null;
}
export interface Moment {
  at: number;
  outcome: Exclude<Outcome, 'waiting'>;
  kind: string;
}
export interface Second<M extends Metrics = Metrics> {
  metrics: M;
  /** The ids of the targets that were broken. */
  breaches: string[];
}
export interface EventState {
  kind: string;
  at: number;
  outcome: Outcome;
  hurtAt: number | null;
}

type Change = { key: string; on: string; label: string; value?: string; delay: number; apply: () => boolean };

const clone = (design: Design): Design => structuredClone(design);
const sameLink = (a: Connection, b: Connection) => a.from === b.from && a.to === b.to;
const same = (a: Value, b: Value) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One run of a level. This class has the clock, delayed changes, costs, complaints and outcomes.
 * A scenario extends it with its own traffic and problems.
 */
export abstract class Run<M extends Metrics = Metrics> {
  tick = 0;
  /** What is running now. */
  live: Design;
  /** What the player asked for. It becomes live when each change is ready. */
  target: Design;
  pending: Pending[] = [];
  complaints: Complaint[] = [];
  seconds: Second<M>[] = [];
  /** Targets that were broken for good, such as losing data. */
  readonly failed = new Set<string>();

  protected readonly events: EventState[];
  /** Broken targets do not count until this moment. */
  protected excusedUntil = -1;
  private latest?: M;
  private felt = new Set<string>();
  private reports: { at: number; kind: string; solved: boolean }[] = [];
  private costSum = 0;

  constructor(
    readonly kit: Kit,
    design: Design,
    readonly plan: RunPlan,
  ) {
    this.live = clone(design);
    this.target = clone(design);
    this.events = plan.events.map((event) => ({ ...event, outcome: 'waiting', hurtAt: null }));
  }

  /** Works out the traffic of this moment. It is called once each step, after `advance`. */
  protected abstract measure(): M;
  /** Moves the problems and stored data forward by one step. */
  protected abstract advance(): void;
  /** Decides whether each problem was handled, fixed late or missed. `follow` does this for most problems. */
  protected abstract judge(): void;
  /** The ids of the targets that are broken now. */
  protected abstract breaches(): string[];
  /** What users notice, given the broken targets. Each one needs a text in `complaintTexts`. */
  protected abstract feelings(breaches: string[]): string[];
  protected abstract readonly complaintTexts: Record<string, string>;
  /** The problems the player can see, which depends on what they chose to watch. */
  abstract get problems(): Problem[];
  /** Answers a fix that has an action. */
  abstract act(action: string): void;
  get notices(): Notice[] {
    return [];
  }

  get metrics(): M {
    return (this.latest ??= this.measure());
  }
  get time() {
    return this.tick / TICKS_PER_SECOND;
  }
  get finished() {
    return this.time >= this.plan.duration;
  }
  get averageCost() {
    return this.tick === 0 ? hourlyCost(this.kit, this.target) : this.costSum / this.tick;
  }
  get moments(): Moment[] {
    return this.events
      .filter((event) => event.outcome !== 'waiting')
      .map((event) => ({ at: event.hurtAt ?? event.at, kind: event.kind, outcome: event.outcome as Moment['outcome'] }));
  }

  /** Asks for a new design. Each difference becomes live after its own delay. */
  request(design: Design) {
    this.target = clone(design);
    this.schedule();
    for (const [id, part] of Object.entries(this.live.parts)) part.position = design.parts[id]?.position ?? part.position;
  }

  /** Plans every change that is still needed. Changes that are already on their way keep their time. */
  private schedule() {
    this.pending = this.differences().map((change) => {
      const running = this.pending.find((item) => item.key === change.key);
      const value = change.value ?? '';
      if (running && running.value === value) return running;
      return { key: change.key, on: change.on, label: change.label, value, total: change.delay, readyAt: this.time + change.delay };
    });
  }

  watching(signal: string) {
    return Object.values(this.live.parts).some(({ settings }) => Array.isArray(settings.signals) && settings.signals.includes(signal));
  }

  step() {
    if (this.finished) return;
    this.latest ??= this.measure();
    this.tick++;
    this.finishChanges();
    this.advance();
    this.latest = this.measure();
    this.costSum += hourlyCost(this.kit, this.target);
    this.judge();
    if (this.tick % TICKS_PER_SECOND === 0) this.closeSecond();
    if (this.finished) {
      for (const event of this.events) if (event.outcome === 'waiting') event.outcome = event.hurtAt === null ? 'handled' : 'missed';
    }
  }

  protected event(kind: string) {
    return this.events.find((event) => event.kind === kind);
  }
  /** The event, once it has started. */
  protected active(kind: string) {
    const event = this.event(kind);
    return event && this.time >= event.at ? event : undefined;
  }

  /** Follows a problem that hurts for as long as its cause is there. */
  protected follow(kind: string, hurting: boolean, lasts: number) {
    const event = this.active(kind);
    if (!event || event.outcome !== 'waiting') return;
    if (event.hurtAt === null) {
      if (hurting) event.hurtAt = this.time;
      else if (this.time >= event.at + lasts) event.outcome = 'handled';
    } else if (this.time > event.hurtAt + LATE_FIX_SECONDS) event.outcome = 'missed';
    else if (!hurting) event.outcome = 'late';
  }

  /** For a problem that hurts once: `solved` says whether the design can no longer be hurt that way. */
  protected followDamage(kind: string, solved: boolean) {
    const event = this.event(kind);
    if (event?.outcome !== 'waiting' || event.hurtAt === null) return;
    if (solved) event.outcome = 'late';
    else if (this.time > event.hurtAt + LATE_FIX_SECONDS) event.outcome = 'missed';
  }

  private differences(): Change[] {
    const { kit, live, target } = this;
    const changes: Change[] = [];
    const kinds = Object.keys(kit.components);
    const ids = [...new Set([...Object.keys(target.parts), ...Object.keys(live.parts)])];
    const kindOf = (id: string) => kinds.indexOf((target.parts[id] ?? live.parts[id]).kind);
    ids.sort((a, b) => kindOf(a) - kindOf(b));

    for (const id of ids) {
      if (has(target, id) && isComplete(kit, target, id) && !has(live, id)) {
        const type = typeOf(kit, target, id);
        changes.push({
          key: `add ${id}`,
          on: id,
          label: 'Starting',
          delay: type.startSeconds,
          apply: () => {
            const part = structuredClone(target.parts[id]);
            for (const field of type.fields) if (field.movesData) part.settings[field.key] = type.defaults[field.key];
            live.parts[id] = part;
            return true;
          },
        });
      } else if (!has(target, id) && has(live, id)) {
        changes.push({
          key: `remove ${id}`,
          on: id,
          label: 'Removing',
          delay: 2,
          apply: () => {
            delete live.parts[id];
            return true;
          },
        });
      }
    }

    for (const id of ids) {
      if (!has(live, id) || !has(target, id)) continue;
      const wanted = target.parts[id].settings;
      const current = live.parts[id].settings;
      for (const { key, type, changing, seconds, ready } of typeOf(kit, target, id).fields) {
        if (same(current[key], wanted[key]) || (type === 'compare' && wanted[key] === null)) continue;
        changes.push({
          key: `${id}.${key}`,
          on: id,
          label: changing,
          value: JSON.stringify(wanted[key]),
          delay: seconds,
          apply: () => {
            if (ready && !ready(live, wanted[key])) return false;
            current[key] = structuredClone(wanted[key]);
            return true;
          },
        });
      }
    }

    for (const link of target.connections) {
      if (connected(live, link.from, link.to)) continue;
      changes.push({
        key: `connect ${link.from} ${link.to}`,
        on: link.to,
        label: 'Connecting',
        delay: 2,
        apply: () => {
          if (!has(live, link.from) || !has(live, link.to)) return false;
          live.connections.push({ ...link });
          return true;
        },
      });
    }
    for (const link of live.connections) {
      if (connected(target, link.from, link.to)) continue;
      changes.push({
        key: `disconnect ${link.from} ${link.to}`,
        on: link.to,
        label: 'Disconnecting',
        delay: 2,
        apply: () => {
          live.connections = live.connections.filter((other) => !sameLink(link, other));
          return true;
        },
      });
    }
    return changes;
  }

  private finishChanges() {
    if (this.pending.length === 0) return;
    const changes = this.differences();
    const before = Object.keys(this.live.parts).length;
    this.pending = this.pending.filter((item) => {
      if (this.time < item.readyAt) return true;
      const change = changes.find((candidate) => candidate.key === item.key);
      return change ? !change.apply() : false;
    });
    // A new part starts with its data in the default place, so moving the data is planned once it is there.
    if (Object.keys(this.live.parts).length > before) this.schedule();
  }

  private closeSecond() {
    const breaches = this.time > this.excusedUntil ? this.breaches() : [];
    this.seconds.push({ metrics: this.metrics, breaches });
    // An excused moment does not solve anything, so whatever users felt before it stays open.
    const kept = this.time <= this.excusedUntil ? this.felt : [];
    this.updateComplaints(new Set([...kept, ...this.feelings(breaches)]));
  }

  private updateComplaints(feeling: Set<string>) {
    const at = Math.round(this.time) + COMPLAINT_DELAY;
    for (const kind of feeling) if (!this.felt.has(kind)) this.reports.push({ at, kind, solved: false });
    for (const kind of this.felt) if (!feeling.has(kind)) this.reports.push({ at, kind, solved: true });
    this.felt = feeling;

    while (this.reports.length > 0 && this.reports[0].at <= this.time) {
      const { at: reportedAt, kind, solved } = this.reports.shift()!;
      const open = this.complaints.find((complaint) => complaint.kind === kind && complaint.solvedAt === null);
      if (solved && open) open.solvedAt = reportedAt;
      if (!solved && !open) this.complaints.push({ kind, text: this.complaintTexts[kind], at: reportedAt, solvedAt: null });
    }
  }
}
