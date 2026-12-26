import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, hasFacts, PAYMENTS, PER_MODEL, streamRoom, usesModel, usesRules } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'newTrick') return 'Your model learns from the past. Which of your checks can a person change within a minute?';
  if (problem === 'slowModel') return 'A good answer that comes too late, or a decent one in time? How long can you wait?';
  if (problem === 'stale') return 'More arrives than you can count. What can grow, or what can you leave out for an hour?';
  if (problem === 'christmas') return 'You are not sure about thousands of people. Is “no” the only thing that you can say to them?';
  if (problem === 'badModel') return 'What changed an hour ago, and for how many people?';
  if (problem === 'lateComplaints') return 'If complaints take six weeks, which week can you judge today?';
  if (!has(design, 'app') || !has(design, 'database')) return 'Payments still have to work. Which two parts do you know from the first levels?';
  if (!usesRules(design) && !usesModel(design)) return 'A payment comes in. Who could say that something about it is odd?';
  if (usesRules(design) && get(design, 'rules', 'doubt') === 'refuse') return 'Look at the estimate again. Of eleven people that you flag, how many are thieves?';
  if (!usesRules(design)) return 'Your model says no, and somebody asks why. Could you answer?';
  if (get(design, 'rules', 'reason') === 'none') return 'Ask the client what support tells somebody who was refused.';
  if (!usesModel(design)) return 'Your rules find a bit more than half of the thieves. What could find a pattern that no person would write down?';
  if (get(design, 'model', 'late') === 'wait') return 'You have 100 ms. What happens to a payment when the model needs 400?';
  if (get<number>(design, 'model', 'count') * PER_MODEL <= PAYMENTS) return 'How many payments per second can your model servers look at?';
  if (hasFacts(design) && streamRoom(design) <= PAYMENTS) return 'Compare the partitions and machines of your stream with 500 payments per second. Which one is the limit?';
  if (hasFacts(design) && get(design, 'stream', 'key') === 'shop') return 'To count what one card did, all of its payments should arrive in the same place. Do they?';
  if (!has(design, 'monitoring')) return 'How would you notice that you refuse too many honest people? They do not come back to tell you.';
  return 'Your design covers what I would check. What does it do on the strangest shopping day of the year?';
}
