import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, isFrozen, midnightServers, servesFrom, shedsExtras, usesCdn } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (get(firstDesign, 'app', 'scale') === 'auto' && (failed('midnight') || failed('nextZone')))
    return {
      missed: 'Automatic scaling came after the crowd.',
      explanation:
        'It has to notice the load, ask for servers, and wait until they have started. Midnight is over by then. When you know the minute, start the servers before it. Automatic scaling is for days that you do not know.',
      interview: 'For which kind of traffic is automatic scaling too slow, and what do you do then?',
    };
  if (failed('midnight') || (midnightServers(firstDesign) < 20 && !shedsExtras(firstDesign)))
    return {
      missed: usesCdn(firstDesign) ? 'There were not enough servers at midnight.' : 'Your own servers were busy with photos at midnight.',
      explanation:
        'You need the capacity for the worst minute, or a plan for what goes first. Suggestions and counters are 40% of all requests, and nobody misses them at midnight. Large networks practise such a switch weeks before.',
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
      missed: 'Somebody could change the app on the busiest night of the year.',
      explanation:
        'Most failures begin with a change. Stop all releases before a big night, and keep the last good version ready. An assistant writes a feature in ten minutes, but it has never seen five million phones ask at once.',
      interview: 'When do you forbid releases, and who may still make an exception?',
    };
  if (failed('wishes') || failed('builderStops'))
    return {
      missed: 'Wishes arrived when nobody was looking anymore.',
      explanation:
        'One wish becomes two hundred entries, so writing grows much faster than reading. Keep a wish in the queue until it is finished, and decide who gets it first. Close friends now, and everybody else later, is a promise that you can keep.',
      interview: 'Your queue grows faster than you can empty it. Which jobs may wait?',
    };
  if (failed('wrongYear'))
    return {
      missed: 'Since midnight, your app has lived in the wrong year.',
      explanation:
        'Weeks do not end with the year, so many languages have one symbol for the year of the week, and another for the year of the day. They agree on most days, and tests pass. Test with the last and the first days of a year.',
      interview: 'Which dates do you use when you test code that works with time?',
    };
  if (failed('robots'))
    return {
      missed: 'Robots came on the one night when you had no room for them.',
      explanation: 'Attackers know your calendar as well as you do. Agree with a company that filters traffic before you need it, because a contract takes longer than an attack.',
      interview: 'What do you prepare against a flood of requests, and what can you only do while it happens?',
    };
  return {
    missed: 'Nothing. The whole world wished each other a happy new year, and you were there.',
    explanation:
      'You prepared for the minute you knew, and had an answer for those you did not. You began with 2,000 people in one town. The parts are the same as then. You just know now what each of them does when it gets busy.',
    interview: 'Explain how you would build a social network for five million people, and begin with what you would leave out.',
  };
}
