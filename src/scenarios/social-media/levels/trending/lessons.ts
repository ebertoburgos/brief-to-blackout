import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, makesLists, PER_MACHINE, readers, WORDS } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!makesLists(firstDesign))
    return {
      missed: 'Nobody counted what people were writing.',
      explanation:
        'Put every word into a stream, let a group of machines count it, and save only the finished list. The app then reads ten lines, instead of asking millions of posts.',
      interview: 'Which work can you do once, before anybody asks for the result?',
    };
  if (!score.requirements.new || failed('goodMorning'))
    return {
      missed: 'Your list showed what is always large.',
      explanation:
        'What people use most is the same every day. Trending means that something grows: compare the last hour with what is normal for this subject, at this time of day.',
      interview: 'How do you define “trending” so that “good morning” never is?',
    };
  if (!score.requirements.honest || failed('robots'))
    return {
      missed: 'Somebody bought a place on your list with a few hundred accounts.',
      explanation:
        'As soon as a number matters, somebody will push it. Count different people instead of posts, and give new accounts less weight. A machine can estimate how many different people there are with very little memory.',
      interview: 'Which number in your product would somebody pay to change?',
    };
  if (readers(firstDesign) * PER_MACHINE < WORDS || failed('hotSubject'))
    return {
      missed: 'One machine had far more to do than the others.',
      explanation:
        'Each partition is read by one machine, so the number of partitions and the way you divide the words set the limit. Divide by something that is never popular, such as the person, and add up the partial counts.',
      interview: 'You double the number of machines and nothing gets faster. What do you look at?',
    };
  if (failed('hungryCode') || (get(firstDesign, 'processor', 'memory') === 'exact' && !score.requirements.age))
    return {
      missed: 'Counters for rare subjects filled up the memory.',
      explanation:
        'Nearly all subjects are used by a handful of people, and never get on the list. Count popular ones exactly, and rare ones roughly, with a sketch such as count-min. Always ask what code forgets, not only what it remembers.',
      interview: 'What in your system grows with every new thing it sees, and when does it shrink?',
    };
  if (failed('quake'))
    return {
      missed: 'On the day when everybody needed the list, it was too late.',
      explanation:
        'For a list of ten subjects, one word in ten tells you nearly as much as all of them. Have such a switch ready, because news comes without a warning.',
      interview: 'Which of your results may be a little less exact, if they are quick instead?',
    };
  if (!score.requirements.place)
    return {
      missed: 'People in small countries never saw their own news.',
      explanation: 'One list for everybody is a list for the largest group. Count for each country, and combine only where it makes sense.',
      interview: 'Who disappears when you add up all your users?',
    };
  if (failed('rumour'))
    return {
      missed: 'Your list made a false alarm larger.',
      explanation:
        'A list does not only show what people talk about, it also decides what they talk about next. For warnings that can hurt people, ask somebody who knows, and show what they say.',
      interview: 'Where does the output of your system come back as its input?',
    };
  return {
    missed: 'Nothing. Your list was quick, new and honest.',
    explanation:
      'You counted people instead of posts, looked at growth instead of size, and forgot what nobody needs. There is one night when all of this happens at once, and it is coming.',
    interview: 'Which things in your system would you rather estimate than count?',
  };
}
