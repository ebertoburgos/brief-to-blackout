import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { get, releases, serversLeft } from './kit';

/** Names which of the three defences against a careless release the design had. */
function aboutReleases(design: Design): string {
  const had = [
    releases(design, 'rollout') && 'go back quickly',
    releases(design, 'rollout') === 'few' && 'start with a few users',
    (releases(design, 'checks') ?? 'none') !== 'none' && 'check the code first',
  ].filter((item) => item);
  return had.length > 0 ? `Your design could ${had.join(' and ')}.` : 'Your design had none of these.';
}

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (serversLeft(firstDesign) < 10 || get(firstDesign, 'database', 'copy') !== 'other')
    return {
      missed: 'One zone failed and took too much of your system with it.',
      explanation:
        'Plan for what is left, not for what you have. If 10 servers are needed and one of three zones can fail, you need 5 in each. The same goes for the database: a copy in the same building fails together with the original.',
      interview: 'Why can three zones be cheaper than two, for the same safety?',
    };
  if (failed('zone'))
    return {
      missed: 'You survived the first failure, but stayed without a spare for too long.',
      explanation: 'After a failure, the system still works but has nothing left to lose. Replace what is gone at once, because failures often come in pairs.',
      interview: 'Your system switched to its second database at night. What has to happen before morning?',
    };
  if (!score.requirements.payments || failed('twice') || failed('lostMessage'))
    return {
      missed: 'Some payments were lost or made twice.',
      explanation:
        'Any step can stop halfway, so a message is either sent at most once and sometimes lost, or at least once and sometimes repeated. For money, choose repeated, and give every order a number so the receiver notices.',
      interview: 'How do you make sure that a customer pays exactly once?',
    };
  if (failed('flood') || failed('deleted'))
    return {
      missed: 'A careless release did more damage than any broken machine.',
      explanation: `Code from an AI assistant can look right and still be wrong for your data. There are three defences: check it before release, let a few users try it, and be able to go back within seconds. ${aboutReleases(firstDesign)}`,
      interview: 'A developer pastes in AI-written code that they do not understand. Which steps in your process would catch a problem?',
    };
  if (!score.requirements.restore)
    return {
      missed: 'Yesterday’s data was gone.',
      explanation:
        'A second database protects you from a broken machine. It does not protect you from mistakes, because it copies those at once. For that you need backups that go back further than the mistake, and you need to have tried restoring one.',
      interview: 'You already have three copies of the database. Why do you still need backups?',
    };
  if (failed('twoLeaders'))
    return {
      missed: 'Two databases accepted orders at the same time.',
      explanation:
        'Silence can mean that the other one is dead, or only that the line is cut. Let a majority of at least three decide who is in charge, so two halves can never both go on. This is called avoiding split brain.',
      interview: 'Why do groups that choose a leader usually have an odd number of members?',
    };
  if (failed('slowServer'))
    return {
      missed: 'One slow server did more harm than a dead one.',
      explanation: 'A health check that only asks “are you on?” misses the worst case. Ask for a real answer, within a time limit, and stop sending requests when it does not come.',
      interview: 'What should a health check test, and what happens if it tests too much?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation: `You planned for what is left after a failure, for messages that repeat, and for people who make mistakes. ${aboutReleases(firstDesign)} From the next level on, you follow the data that all these viewers leave behind.`,
    interview: 'Which single failure would still stop this design, and what would it cost to remove it?',
  };
}
