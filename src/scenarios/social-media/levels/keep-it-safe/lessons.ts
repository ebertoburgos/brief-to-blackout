import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { filters } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!filters(firstDesign))
    return {
      missed: 'You waited until people reported what they had already seen.',
      explanation:
        'With two million posts a day, only a machine can look at all of them. Let it decide the clear cases, and give people the ones where it is not sure.',
      interview: 'Which decisions do you give to a machine, and which ones never?',
    };
  if (!score.requirements.wrong)
    return {
      missed: 'Your filter removed far too many good posts.',
      explanation:
        'If a machine removes a post whenever it has a doubt, a small share of mistakes is thousands of people a day. Choose two limits: remove when it is very sure, and ask a person in between.',
      interview: 'Your filter is right 97% of the time. How many of your two million posts does it get wrong?',
    };
  if (!score.requirements.harm)
    return {
      missed: 'Harmful posts waited in a long line.',
      explanation:
        'Work out how many people you need, and then decide what they see first. Sort by how much harm a post can do and how many people see it, not by when it arrived.',
      interview: 'Your team can only do half of its work today. Which half?',
    };
  if (!score.requirements.appeal)
    return {
      missed: 'People whose post was removed by mistake had nobody to ask.',
      explanation:
        'Every system that decides about people makes mistakes. Tell them what happened and why, and let another person look again. Their answers also show you where your filter is wrong.',
      interview: 'Your system decided against somebody. How do they find out, and what can they do?',
    };
  if (failed('spam'))
    return {
      missed: 'Thousands of new accounts kept your desk busy.',
      explanation:
        'Closing accounts one by one is a race that you lose, because new ones cost nothing. Make each account a little expensive: a phone number, a slow start, and a limit on posts.',
      interview: 'What does it cost somebody to make a thousand accounts on your service?',
    };
  if (failed('filterStops'))
    return {
      missed: 'The filter failed, and you had no plan for that.',
      explanation:
        'Decide beforehand what happens when a guard is gone: let everything in, or nothing. For the worst things, a small and simple filter that always works is a good third way.',
      interview: 'For each check in your system: if it fails, is the door open or closed?',
    };
  if (failed('newTrick'))
    return {
      missed: 'A picture that people had removed came back again and again.',
      explanation:
        'Making a filter stricter about everything hurts everybody else. Keep a fingerprint of each picture that was removed, one that stays the same if the colours change a little, and compare new ones with it.',
      interview: 'How does a decision of one person help with the next thousand copies?',
    };
  if (failed('massReport'))
    return {
      missed: 'A group used your own rules to silence somebody.',
      explanation:
        'A number of reports says how many people clicked, not who is right. Weigh each report by how often that person was right before, and look at people who all report at the same moment.',
      interview: 'Which feature of your product could be used as a weapon?',
    };
  if (failed('carelessRule'))
    return {
      missed: 'A careless rule removed good posts all over the network.',
      explanation: 'A rule is code. Try it on the posts of yesterday first, count what it would have removed, and let a person read some of them.',
      interview: 'How do you test a rule before it can delete anything?',
    };
  if (failed('otherLanguage'))
    return {
      missed: 'Nobody could read a warning that was there for hours.',
      explanation:
        'A filter knows the languages it learned, and people know the places they live in. Before you open in a country, make sure that somebody there can read what is written.',
      interview: 'Your service opens in ten new countries. What has to be there on the first day besides servers?',
    };
  return {
    missed: 'Nothing. The worst is gone quickly, and the cats are still there.',
    explanation:
      'You let machines do the clear cases, gave the difficult ones to people, and made sure that mistakes can be repaired. Next, everybody wants to know what the whole network is talking about.',
    interview: 'Is it worse to remove something good, or to leave something bad? Who decides that?',
  };
}
