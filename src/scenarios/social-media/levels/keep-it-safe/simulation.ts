import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import { asksPeople, DOUBTFUL, filters, get, hasDesk, hearsObjections, kit, limits, limitsEach, PER_PERSON, type SafetyMetrics } from './kit';

const REQUESTS = 6000;
const FILTER_MS = 220;
/** How long a harmful post stays if only reports of other people can stop it. */
const REPORTED_MINUTES = 45;
/** Good posts that are removed if every doubt counts against them, and if a person decides. */
const MISTAKES = { remove: 0.03, ask: 0.002 };
/** Minutes that the pile of a desk grows each second, when it has twice the work it can do. */
const PILE_SPEED = 1.2;
const LONGEST_PILE = 90;

/** Machines are quick and make mistakes, people are careful and slow. Every mistake hurts somebody. */
export class SafetyRun extends IncidentRun<SafetyMetrics> {
  /** Minutes of waiting at the review desk. */
  private pile = 0;

  protected readonly complaintTexts = {
    speed: '“I press ‘post’, and nothing happens.”',
    harm: '“My daughter saw this. It has been there for an hour!”',
    wrong: '“You removed a photo of my cat. A cat!”',
    appeal: '“A machine deleted ten years of my posts, and nobody answers me.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    spam: {
      on: 'app',
      title: '50,000 new accounts offer free phones',
      detail: 'They were all made last night. Each of them posts the same trick every few seconds, and your review desk is drowning in it.',
      seenBy: ['reviewLoad', 'harm'],
      warning: 14,
      exposed: () => !limitsEach(this.live),
      detour: { name: 'Block the word “free”', seconds: 12, result: 'They write “fr3e” now, and the free concert in the park is gone.' },
      stopgap: { name: 'Close the accounts that were reported', seconds: 3, holds: 20, result: 'Those are closed. The next 50,000 are ready.' },
      answers: [{ action: 'phoneNumber', name: 'Ask new accounts for a phone number before their first post', seconds: 8 }],
      changes: () => setting(this.target, 'gateway', { perUser: 'limited' }, 'Limit how much each account can post'),
    },
    newTrick: {
      on: 'filter',
      title: 'Your filter does not recognise a new kind of post',
      detail: 'A terrible picture is going around. Each copy has a slightly different colour, and to your filter it looks like a holiday photo.',
      seenBy: ['harm'],
      warning: 14,
      detour: { name: 'Make the filter stricter about everything', seconds: 12, result: 'Real holiday photos disappear now. The picture still gets through.' },
      answers: [{ action: 'fingerprint', name: 'Look for pictures that are nearly the same as one that was removed', seconds: 8 }],
    },
    filterStops: {
      on: 'filter',
      title: 'Your content filter does not answer',
      detail: () =>
        get(this.live, 'filter', 'down') === 'hold'
          ? 'Its machines are overloaded. New posts wait for it, so nobody can publish anything.'
          : 'Its machines are overloaded. New posts go out without anybody looking at them.',
      seenBy: ['harm', 'speed', 'reviewLoad'],
      warning: 12,
      exposed: () => filters(this.live),
      detour: { name: 'Restart it until it works', seconds: 14, result: 'Each time it starts, everything that waited arrives at once.' },
      answers: [{ action: 'simpleFilter', name: 'Use a small filter that only knows the worst things', seconds: 7 }],
    },
    massReport: {
      on: 'review',
      title: '10,000 people report one journalist',
      detail: 'They agreed on it in a chat group. She has done nothing wrong, and with so many reports, her posts are removed one after the other.',
      seenBy: ['wrong', 'reviewLoad'],
      warning: 14,
      detour: { name: 'Close her account until it is clear', seconds: 10, result: 'That is exactly what the group wanted. They are looking for the next one.' },
      answers: [{ action: 'weighReports', name: 'Count a report less if that person was often wrong before', seconds: 8 }],
    },
    carelessRule: {
      on: 'filter',
      title: 'Your filter removes photographers and cooks',
      detail: 'An AI assistant wrote a new rule against violence, and nobody tried it on normal posts. It removes everything with “shoot”, “beat” or “knife”.',
      seenBy: ['wrong'],
      warning: 14,
      detour: { name: 'Explain the rule to everybody', seconds: 10, result: 'They understand it now, and are even angrier.' },
      answers: [{ action: 'oldRules', name: 'Go back to the rules of yesterday, and bring the posts back', seconds: 7 }],
    },
    otherLanguage: {
      on: 'review',
      title: 'Nobody at your desk can read these posts',
      detail: 'In another country, people are told to attack their neighbours. Your filter never learned the language, and your people do not speak it.',
      seenBy: ['harm'],
      warning: 16,
      detour: { name: 'Use a translation program', seconds: 12, result: 'It translates a threat as “a warm visit tonight”.' },
      answers: [{ action: 'localPeople', name: 'Ask partners there who speak it, and show their list first', seconds: 9 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get reviewLoad() {
    const { live } = this;
    if (!hasDesk(live)) return 0;
    let work = asksPeople(live) ? 1 : 0.4;
    if (hearsObjections(live)) work += filters(live) && get(live, 'filter', 'doubt') === 'remove' ? 0.3 : 0.05;
    if (this.striking('spam')) work += 1.2;
    if (this.striking('massReport')) work += 0.3;
    return (DOUBTFUL * work) / (get<number>(live, 'review', 'count') * PER_PERSON);
  }

  protected advance() {
    const change = (this.reviewLoad - 1) * PILE_SPEED;
    this.pile = Math.min(LONGEST_PILE, Math.max(0, this.pile + (change * (change < 0 ? 3 : 1)) / TICKS_PER_SECOND));
  }

  protected measure(): SafetyMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.6 + this.time / 75);
    const looks = filters(live);
    const down = this.striking('filterStops');
    const holds = down && get(live, 'filter', 'down') === 'hold';
    const before = looks && get(live, 'filter', 'when') === 'before';

    const requests = REQUESTS * busy * (this.striking('spam') ? 1.2 : 1);
    const serverLoad = requests / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const full = databaseLoad(kit, live, 'database', { reads: 250 * busy, writes: 50, searches: 5 });

    const waits = this.pile * (get(live, 'review', 'first') === 'harm' ? 0.2 : 1);
    let harmMinutes = !looks ? REPORTED_MINUTES : before ? 0.5 : 4;
    // What the filter doubts stays online until somebody has decided.
    if (looks && get(live, 'filter', 'doubt') === 'ask') harmMinutes += asksPeople(live) ? 2 + waits : REPORTED_MINUTES;
    if (this.striking('newTrick') || this.striking('otherLanguage') || (down && !holds)) harmMinutes += REPORTED_MINUTES;

    let wrong = looks ? MISTAKES[get<'remove' | 'ask'>(live, 'filter', 'doubt')] : 0.001;
    if (this.striking('massReport')) wrong += 0.01;
    if (this.striking('carelessRule')) wrong += 0.05;

    return {
      requests,
      speedMs: holds ? TIMEOUT_MS : Math.min(TIMEOUT_MS, 40 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(full)) + (before && !down ? FILTER_MS : 0)),
      errorRate: 0,
      harmMinutes,
      wrong,
      reviewLoad: this.reviewLoad,
      serverLoad,
    };
  }

  protected breaches() {
    const { speedMs, harmMinutes, wrong } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      harmMinutes > limits.harmMinutes && 'harm',
      wrong > limits.wrong && 'wrong',
      // Once, somebody asks why their post was removed.
      this.time > 15 && this.time < 30 && !hearsObjections(this.live) && 'appeal',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
