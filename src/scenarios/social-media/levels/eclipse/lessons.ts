import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, isFrozen, readyFor, servesFrom, shedsExtras, usesCdn } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (get(firstDesign, 'app', 'scale') === 'auto' && (failed('shadow') || failed('nextCountry')))
    return {
      missed: 'Automatic scaling came after the crowd.',
      explanation:
        'It has to notice the load, ask for servers, and wait until they have started. The eclipse is over by then. When you know the minute, start the servers before it. Automatic scaling is for days that you do not know.',
      interview: 'For which kind of traffic is automatic scaling too slow, and what do you do then?',
    };
  if (failed('shadow') || (readyFor(firstDesign) < 20 && !shedsExtras(firstDesign)))
    return {
      missed: usesCdn(firstDesign) ? 'There were not enough servers when it got dark.' : 'Your own servers were busy with photos when it got dark.',
      explanation:
        'You need the capacity for the worst minute, or a plan for what goes first. Suggestions and counters are 40% of all requests, and nobody misses them during an eclipse. Large networks practise such a switch weeks before.',
      interview: 'Your service gets twice as much as it can handle. What do you switch off, and in which order?',
    };
  if (!score.requirements.region || failed('region') || servesFrom(firstDesign) === 'one')
    return {
      missed: 'Everything you had was in one place.',
      explanation:
        'A region can lose its power, its network or its cooling. With a second region that has the servers and a fresh copy of the data, you move people within seconds. Without one, you start from last night’s copy.',
      interview: 'A whole region fails. What do your users notice, and what data is lost?',
    };
  if (failed('newFeature') || !isFrozen(firstDesign))
    return {
      missed: 'Somebody could change the app on the busiest day of the year.',
      explanation:
        'Most failures begin with a change. Stop all releases before a big day, and keep the last good version ready. An assistant writes a feature in ten minutes, but it has never seen five million phones ask at once.',
      interview: 'When do you forbid releases, and who may still make an exception?',
    };
  if (failed('photos') || failed('builderStops'))
    return {
      missed: 'Photos arrived when nobody was looking anymore.',
      explanation:
        'One post becomes two hundred entries, so writing grows much faster than reading. Keep a post in the queue until it is finished, and decide who gets it first. Close friends now, and everybody else later, is a promise that you can keep.',
      interview: 'Your queue grows faster than you can empty it. Which jobs may wait?',
    };
  if (failed('wrongHour'))
    return {
      missed: 'Your app did not know what time it was.',
      explanation:
        'A time without its time zone is only half a time. As long as everybody lives in the same zone, the tests pass. Save every moment in one time for the whole world, called UTC, and turn it into local time only when you show it.',
      interview: 'Two people in different time zones post at the same moment. What do you save, and what does each of them see?',
    };
  if (failed('robots'))
    return {
      missed: 'Robots came on the one day when you had no room for them.',
      explanation: 'Attackers know your calendar as well as you do. Agree with a company that filters traffic before you need it, because a contract takes longer than an attack.',
      interview: 'What do you prepare against a flood of requests, and what can you only do while it happens?',
    };
  return {
    missed: 'Nothing. Five million people looked up together, and your network showed it to everybody else.',
    explanation:
      'You prepared for the minute you knew, and had an answer for those you did not. You began with 2,000 people in one town. The parts are the same as then. You just know now what each of them does when it gets busy.',
    interview: 'Explain how you would build a social network for five million people, and begin with what you would leave out.',
  };
}
