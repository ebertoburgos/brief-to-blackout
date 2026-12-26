import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { databaseLoad } from '../../network';
import { get, kit, limits, makesLists, readers, WORDS, type TrendMetrics } from './kit';

/** What one machine can do at most. The number that the player gets leaves some room. */
const FULL_SPEED = 7000;
const HOT_SHARE = 0.35;
const QUAKE = 2.2;
/** Counting every subject exactly takes 5 GB, and one machine has half of one. */
const EXACT_GB = 5;
const ROUGH_GB = 0.6;
const MACHINE_GB = 0.5;
const NEVER = 1000;

/** Counting is easy. Counting what matters, before it is over, is not. */
export class TrendRun extends IncidentRun<TrendMetrics> {
  /** Seconds of work that the busiest machine still has waiting. */
  private behind = 0;

  protected readonly complaintTexts = {
    age: '“The earth shook ten minutes ago, and your list still talks about football.”',
    new: '“Trending: good morning. Really?”',
    honest: '“Who are all these people that love the same face cream since noon?”',
    place: '“Why do I see an election on the other side of the world, and not our own?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    robots: {
      on: 'processor',
      title: 'Somebody has bought a place on your list',
      detail: 'Two hundred accounts write the name of a face cream, hundreds of times a minute. In a moment, it will be at the top.',
      seenBy: ['pushed'],
      warning: 14,
      exposed: () => makesLists(this.live) && get(this.live, 'processor', 'counted') === 'posts',
      detour: { name: 'Forbid the name of that cream', seconds: 11, result: 'They have changed one letter. People who really talk about it are gone.' },
      stopgap: { name: 'Take it off the list by hand', seconds: 2, holds: 18, result: 'It is off. The next brand has paid already.' },
      answers: [],
      changes: () => setting(this.target, 'processor', { counted: 'people' }, 'Count how many different people use a word'),
    },
    hotSubject: {
      on: 'stream',
      title: 'One partition is far ahead of the others',
      detail: 'A third of all words are about one wedding, and they all go to the same partition. One machine is drowning while the others wait.',
      seenBy: ['processorLoad', 'listAge'],
      exposed: () => makesLists(this.live) && get(this.live, 'stream', 'key') === 'subject',
      hurts: () => this.metrics.listAge > limits.listAge,
      detour: { name: 'Add machines to the processor', seconds: 10, result: 'They have nothing to do. One partition is always read by one machine.' },
      answers: [],
      changes: () => setting(this.target, 'stream', { key: 'person' }, 'Divide the words by person, and add up the counts afterwards'),
    },
    quake: {
      on: 'processor',
      title: 'An earthquake, and everybody writes about it',
      detail: 'There are more than twice as many words as usual. This is the moment when people need your list most.',
      seenBy: ['processorLoad', 'listAge'],
      warning: 8,
      exposed: () => makesLists(this.live),
      hurts: () => this.metrics.listAge > limits.listAge,
      detour: { name: 'Throw away what is waiting, and start again from now', seconds: 10, result: 'The list has forgotten the earthquake, and it is falling behind again.' },
      answers: [{ action: 'sample', name: 'Count one word in ten, and multiply', seconds: 6 }],
    },
    hungryCode: {
      on: 'processor',
      title: 'The processor is running out of memory',
      detail: 'A developer released code from an AI assistant. It counts every link and every number as a subject of its own, and never forgets one.',
      seenBy: ['memory', 'listAge'],
      warning: 16,
      exposed: () => makesLists(this.live),
      detour: { name: 'Restart the machines', seconds: 11, result: 'They are empty for a moment. Then the memory fills up in the same way.' },
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 8 }],
    },
    goodMorning: {
      on: 'processor',
      title: '“Good morning” is trending again',
      detail: 'It is the most used subject on earth, as it was yesterday, and the day before. People have stopped looking at your list.',
      seenBy: ['everyday'],
      warning: 10,
      exposed: () => makesLists(this.live) && get(this.live, 'processor', 'list') === 'most',
      detour: { name: 'Make a list of forbidden greetings', seconds: 11, result: 'It is lunch time. Now “enjoy your meal” is trending.' },
      answers: [],
      changes: () => setting(this.target, 'processor', { list: 'growth' }, 'Compare each subject with a normal day'),
    },
    rumour: {
      on: 'app',
      title: 'A false alarm is at the top of the list',
      detail: '“The dam is breaking.” It is not. But people see it on your list, pass it on, and so it rises further.',
      seenBy: ['pushed', 'listAge'],
      warning: 16,
      detour: { name: 'Wait until it goes down by itself', seconds: 11, result: 'It is on your list, so everybody writes about it.' },
      answers: [{ action: 'addFacts', name: 'Take it off the list, and show what the fire service says', seconds: 7 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get arriving() {
    const quake = this.striking('quake') ? QUAKE : this.solved('quake') ? 0.25 : 1;
    return WORDS * Math.min(1, 0.6 + this.time / 75) * quake;
  }
  /** The load of the busiest machine. */
  private busiest() {
    const hot = this.striking('hotSubject') ? HOT_SHARE : 0;
    return (this.arriving * (hot + (1 - hot) / readers(this.live))) / FULL_SPEED;
  }
  private get memory() {
    const { live } = this;
    const needed = get(live, 'processor', 'memory') === 'exact' ? EXACT_GB : ROUGH_GB;
    // Whatever has been counted since midnight stays, so it grows during the day.
    const day = get(live, 'processor', 'memory') === 'exact' ? Math.min(1, 0.7 + this.time / 200) : 1;
    const extra = this.striking('hungryCode') ? 1 + this.strikingFor('hungryCode') : 0;
    return (needed * day + extra * 2) / (readers(live) * MACHINE_GB);
  }

  protected advance() {
    if (!makesLists(this.live)) return;
    // Out of memory, the machines stop and start again and again.
    const change = this.memory > 1 ? 1.5 : this.busiest() - 1;
    this.behind = Math.min(NEVER, Math.max(0, this.behind + (change * (change < 0 ? 12 : 8)) / TICKS_PER_SECOND));
  }

  protected measure(): TrendMetrics {
    const { live } = this;
    const makes = makesLists(live);
    const each = get(live, 'processor', 'place') === 'each';
    const listsLoad = makes ? databaseLoad(kit, live, 'lists', { reads: 700, writes: each ? 400 : 40 }) : 0;
    const chosen = get(live, 'processor', 'list') === 'growth' ? 0.05 : 0.6;
    return {
      requests: 6000,
      speedMs: 100,
      errorRate: 0,
      listAge: !makes || listsLoad >= 1 ? NEVER : 5 + this.behind,
      everyday: makes ? chosen : 0,
      pushed: (this.striking('robots') ? 0.3 : 0) + (this.striking('rumour') ? 0.1 : 0),
      processorLoad: makes ? this.busiest() : 0,
      memory: makes ? this.memory : 0,
      listsLoad,
    };
  }

  protected breaches() {
    const { listAge, everyday, pushed } = this.metrics;
    return [
      listAge > limits.listAge && 'age',
      (everyday > limits.everyday || !makesLists(this.live)) && 'new',
      (pushed > limits.pushed || !makesLists(this.live)) && 'honest',
      // Once, there is an election in a small country.
      this.time > 15 && this.time < 30 && get(this.live, 'processor', 'place') === 'one' && 'place',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return makesLists(this.live) ? breaches : breaches.filter((breach) => breach === 'age');
  }
}
