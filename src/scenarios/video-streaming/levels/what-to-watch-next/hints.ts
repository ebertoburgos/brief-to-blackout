import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { adviceFrom, get, MACHINES, sameFacts, usesRegistry, usesVectors } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'twoVersions') return 'The same fact is worked out in two places. What if they do not agree?';
  if (problem === 'worseModel') return 'Do you have to know why it is worse before you use the old one again?';
  if (problem === 'slowModel') return 'A page has 100 ms for everything. What could you do with a smaller model, or with more machines?';
  if (problem === 'oldModel') return 'When did your model last learn something?';
  if (problem === 'newcomers') return 'You know nothing about somebody who is new. What do you know about everybody else?';
  if (problem === 'oldIndex') return 'There is a new model. Who told the index?';
  if (!connected(design, 'lake', 'training')) return 'Your data lake knows what everybody watched and skipped. Who learns from that?';
  if (!has(design, 'model')) return 'You have a model. Who asks it what to show?';
  if (adviceFrom(design) === undefined)
    return get(design, 'model', 'when') === 'night' ? 'The lists are made at night. Where are they until somebody opens a page?' : 'Follow a home page. Can it reach the model, and can the model reach what was learned?';
  if (adviceFrom(design) === 'live' && !usesVectors(design)) return 'Look at your estimate. Does the model have to look at all 100,000 videos for each page?';
  if (adviceFrom(design) === 'live' && get<number>(design, 'model', 'count') < MACHINES[2]) return 'One machine does 200 pages a second. How many pages are there?';
  if (!usesRegistry(design)) return 'Last night’s model is bad. Where is the one of the night before?';
  if (!sameFacts(design)) return 'Training knows what somebody “watched lately”. The home page needs the same fact. Who makes sure that they mean the same?';
  if (get(design, 'training', 'often') === 'season') return 'People watch different things every week. How often does your model learn?';
  if (get(design, 'models', 'rollout') === 'all') return 'A new model looks fine on paper. How many people should be the first to find out whether it is?';
  return 'A model can be wrong without any error. Which number would show you that?';
}
