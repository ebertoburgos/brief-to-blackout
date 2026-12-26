import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { corrects, get, sameFacts, usesRegistry, usesRoads } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesRoads(firstDesign))
    return {
      missed: 'You promised taxis through houses and rivers.',
      explanation:
        'A straight line is quick to work out, and often wrong. A route engine knows the streets, the one-way signs and the bridges. Use the straight line only to choose a few taxis that are worth asking about.',
      interview: 'When is a rough answer good enough, and when do you need the exact one?',
    };
  if (get(firstDesign, 'app', 'nearby') === 'all' || !score.requirements.speed || !score.requirements.errors)
    return {
      missed: 'You asked the way for far too many taxis.',
      explanation:
        'Work in two steps: a cheap one that throws away nearly everything, and an exact one for the few that are left. Search engines and recommendations work the same way.',
      interview: 'How do you make sure that the cheap step does not throw away the best one?',
    };
  if (!corrects(firstDesign) || !score.requirements.right)
    return {
      missed: sameFacts(firstDesign) || !corrects(firstDesign) ? 'Your promises were off by more than two minutes.' : 'Your model got other facts than the ones it learned from.',
      explanation:
        'A route engine knows the streets, but not the school that ends at four, or how long it takes to find a door. A model can learn that difference from past trips. It needs the same facts when it learns and when it answers, which is what a feature store is for.',
      interview: 'Why let a model correct the route engine, and not work out everything by itself?',
    };
  if (!score.requirements.wait)
    return {
      missed: 'Each rider got the nearest taxi, and together they waited longer.',
      explanation:
        'The best choice for one person can be bad for the next. Collect the requests of two seconds, and share the taxis among all of them at once. Nobody notices the two seconds, and everybody waits less.',
      interview: 'What happens to a rider in a quiet street, if you only look at the average?',
    };
  if (!usesRegistry(firstDesign) || failed('newModel'))
    return {
      missed: 'A worse model reached everybody, and there was no quick way back.',
      explanation: 'Each new model is a release. Compare it with the one that is running, give it to one city first, and keep the old one ready. A registry remembers which model that was.',
      interview: 'Which number tells you that a new model is worse, and how soon do you know?',
    };
  if (failed('snow'))
    return {
      missed: 'Your model met something that it had never seen.',
      explanation:
        'A model only knows its past, and it does not say when it is lost. Compare its promises with what really happens, and when they drift apart, fall back to something simple with a wide margin.',
      interview: 'How does your system notice that today is unlike any day it has learned from?',
    };
  if (failed('bridge') || failed('towers'))
    return {
      missed: 'What your system believed about the streets was not true.',
      explanation:
        'Maps get old, and positions are never exact. No data can mean an empty street, or a closed one. Let people correct the map quickly, and check if a position makes sense before you use it.',
      interview: 'No taxi has used a street for an hour. What do you conclude?',
    };
  if (failed('release'))
    return {
      missed: 'A careless release swapped two numbers that look alike.',
      explanation:
        'North and east are both just numbers, so nothing breaks. Give each its own type, so they cannot be swapped by accident, and test with real places: is this address really in the city?',
      interview: 'Which values in your system could be swapped without any error?',
    };
  if (failed('slowModel'))
    return {
      missed: 'Riders waited for a better answer than they needed.',
      explanation: 'You already had a good time from the route engine. Give the model a time limit, and show the simpler answer when it is late.',
      interview: 'Which parts of your answer could arrive later, or not at all?',
    };
  return {
    missed: 'Nothing. You handled all four problems.',
    explanation:
      'You choose a few taxis quickly, ask the way for those, and let a model correct the rest. Your system now knows where everybody is, and where they are going. Other people would like to know that too.',
    interview: 'How do you find out if riders trust your promises?',
  };
}
