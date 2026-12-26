import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { corrects, get, PER_ROADS, routes, sameFacts, usesRegistry, usesRoads } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'bridge') return 'Your map is wrong in one place. Who knows better, and how do they tell it?';
  if (problem === 'newModel') return 'Yesterday, the promises were good. What was different yesterday?';
  if (problem === 'snow') return 'No data can tell you how long it takes today. How do you make a promise when you are not sure?';
  if (problem === 'release') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'slowModel') return 'You already have a time from the route engine. How long is a better one worth waiting for?';
  if (problem === 'towers') return 'A taxi cannot cross the river in four seconds. How could you notice that?';
  if (!usesRoads(design)) return 'A straight line goes through houses and rivers. What knows the streets?';
  if (get(design, 'app', 'nearby') === 'all') return 'You ask the way for 200 taxis. How many of them have a chance to be the first?';
  if (get<number>(design, 'roads', 'count') * PER_ROADS <= routes(design)) return 'Compare the routes in your estimate with what one machine of the route engine does.';
  if (get(design, 'roads', 'traffic') === 'limits') return 'The sign says 50. How fast do cars drive there at five in the afternoon, and who could tell you?';
  if (!corrects(design)) return 'The route engine is wrong in the same way every Monday. What could learn that from two years of trips?';
  if (!sameFacts(design)) return 'Your model learned “slow” from one piece of code, and hears “slow” from another. Do both mean the same?';
  if (get(design, 'app', 'match') === 'nearest') return 'Two riders, two taxis. The first one gets the nearest, and the second one waits twelve minutes. Is there a better way to share them?';
  if (!usesRegistry(design)) return 'Tomorrow’s model is worse than today’s. How do you get today’s back?';
  if (get(design, 'model', 'late') === 'wait') return 'What do riders see when your model is slow?';
  return 'Your model knows the last two years. What could happen tomorrow that never happened in them?';
}
