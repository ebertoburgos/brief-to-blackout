import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, isNear } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  const split = get(firstDesign, 'index', 'split');
  if (split === 'driver')
    return {
      missed: 'Every search had to ask every machine.',
      explanation:
        'Dividing by driver spreads the taxis evenly, but it separates neighbours. Divide data by what your most frequent question asks for. Here that is a place, so taxis in the same streets belong on the same machine.',
      interview: 'You double the machines, and searches do not get any faster. Why?',
    };
  if (split === 'city')
    return {
      missed: 'The machine of the largest city was full, while others had little to do.',
      explanation:
        'Cities differ too much in size to be a fair share. Small areas of a few streets can be spread over machines, and a busy one can move or be divided. Grids of small cells, such as geohashes, are made for this.',
      interview: 'How small would you make the areas? What gets worse when they are too small?',
    };
  if (!isNear(firstDesign))
    return {
      missed: 'Riders on other continents waited for their messages to travel.',
      explanation:
        'A message to another continent and back takes about 150 milliseconds, and one ride needs several. A taxi service is easy to divide, because hardly any ride leaves its city. So keep each city in the data centre next to it.',
      interview: 'Which data has to be the same everywhere, and which can stay in one region?',
    };
  if (!score.requirements.near || failed('border'))
    return {
      missed: 'Riders near a border did not find the taxi across the street.',
      explanation: 'Any grid has edges, and somebody always stands next to one. Search the rider’s own area and its neighbours, then compare the real distances.',
      interview: 'A rider stands on the corner of four areas. How many machines does your search ask?',
    };
  if (failed('airport'))
    return {
      missed: 'One small area got more taxis than its machine could handle.',
      explanation:
        'An even split on an average day is not even on a special day. This is a hot spot, and more machines do not help, because the work stays in one place. Divide the hot area again.',
      interview: 'How would your system notice a hot area by itself, and when would it join small areas again?',
    };
  if (failed('indexStop'))
    return {
      missed: 'A machine stopped, and its taxis were gone for too long.',
      explanation:
        'Positions live in memory and are lost with their machine. That is acceptable here, because every phone sends a new one within 4 seconds. A copy closes even that gap, for twice the price. A backup never helps: old positions are wrong.',
      interview: 'Which data do you copy, which do you back up, and which do you simply wait for?',
    };
  if (failed('release'))
    return {
      missed: 'A careless release reached all cities at once.',
      explanation:
        'With fifty cities, you have a natural way to be careful. Release to one small city, compare its numbers with yesterday, and go on. Somebody should also read the code, whoever or whatever wrote it.',
      interview: 'What do you compare between the first city and the others, before you go on?',
    };
  if (failed('carnival') || failed('centre') || !score.requirements.errors || !score.requirements.speed)
    return {
      missed: 'Your service had no room for an unusual day.',
      explanation: 'With fifty cities, something special happens somewhere every day. Keep some room, know which work you can do less often, and know where the cities of a lost data centre go.',
      interview: 'One of three data centres stops. How much room do the other two need?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'Taxis are divided by place, searches look across borders, and each city works near its own riders. So far, a ride has been one step. In the next level, it becomes eight.',
    interview: 'You add a fifty-first city tomorrow. What do you have to change?',
  };
}
