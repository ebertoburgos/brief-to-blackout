import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { adviceFrom, usesRegistry, usesVectors } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  const from = adviceFrom(firstDesign);
  if (from === undefined)
    return {
      missed: 'Everybody saw the same popular videos.',
      explanation:
        'A recommendation needs a whole chain: data about the past, a job that learns from it, a place for the model, and machines that ask it. If one link is missing, you are back to a list of popular videos.',
      interview: 'Which steps lie between “people watch videos” and “this page shows the right ones”?',
    };
  if (from === 'live' && !usesVectors(firstDesign))
    return {
      missed: 'The model looked at every video, for every page.',
      explanation:
        'Work in two steps. First find a few hundred candidates in a cheap way, for example in a vector index. Then let the slow and careful model put only those in order. Nearly all large recommendation systems work like this.',
      interview: 'You have 100,000 videos and 100 ms. How do you choose ten?',
    };
  if (!usesRegistry(firstDesign) || failed('worseModel'))
    return {
      missed: 'A worse model stayed in use for too long.',
      explanation:
        'Models get worse without any error message. Keep each of them, test a new one against the current one, start with a few people, and be able to go back in seconds. It is the same as releasing code, because a model is a release.',
      interview: 'How do you find out that a new model is worse, and how fast can you go back?',
    };
  if (failed('twoVersions'))
    return {
      missed: 'Training and the home page used different facts.',
      explanation:
        'If two pieces of code work out the same fact, they will differ one day. An AI assistant that rewrites one of them does not know about the other. A feature store works out each fact once and gives it to both.',
      interview: 'What is training-serving skew, and how do you prevent it?',
    };
  if (failed('slowModel') || !score.requirements.speed || !score.requirements.errors)
    return {
      missed: 'The model was too slow for the page that waited for it.',
      explanation:
        'A page has a fixed amount of time. Give the model its own limit, and show something simpler when it takes longer. Better answers that come too late are worse than good ones in time.',
      interview: 'Your new model is 2% better and three times as slow. Do you use it?',
    };
  if (failed('oldModel'))
    return {
      missed: 'Your model had learned from a world that no longer exists.',
      explanation: 'What people like changes all the time, so a model gets a little worse each day. Watch how often people click, train again regularly, and look for sudden changes.',
      interview: 'How often should a model learn again, and how would you decide?',
    };
  if (failed('newcomers'))
    return {
      missed: 'New viewers got nothing, because you knew nothing about them.',
      explanation: 'This is called a cold start. Begin with what is popular in their country and language, mix in some variety, and use their first clicks right away.',
      interview: 'What do you recommend to somebody who has just signed up?',
    };
  if (failed('oldIndex'))
    return {
      missed: 'The index and the model did not belong together.',
      explanation: 'Vectors only make sense to the model that made them. Treat a model and its index as one release: build them together, switch them together, and go back together.',
      interview: 'What has to change at the same moment when you release a new model?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'You chose a few candidates first, used the same facts everywhere, and could always go back. You have now built every part of the platform. In the last level, all of it has to hold at once.',
    interview: 'What do you measure to know that recommendations help people, and not only that they click?',
  };
}
