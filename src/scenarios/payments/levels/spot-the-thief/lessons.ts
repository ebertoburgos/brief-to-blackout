import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { asksWhenInDoubt, get, hasFacts, usesModel, usesRules } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesRules(firstDesign) && !usesModel(firstDesign))
    return {
      missed: 'Nobody looked at the payments.',
      explanation: 'Without any check, thieves come back, and tell others. A few simple rules find more than half of them on the first day, long before you have a model.',
      interview: 'Which five rules would you write on your first day, without any data?',
    };
  if (!usesRules(firstDesign))
    return {
      missed: 'You left everything to the model.',
      explanation:
        'A model finds patterns that no person would think of. It cannot say why, it learns only from what has already happened, and it takes weeks to change. Rules are simple, and that is their strength: a person can read them, explain them, and add one within a minute.',
      interview: 'The model says yes, and a rule says no. Who wins, and why?',
    };
  if (!score.requirements.honest || failed('christmas') || !asksWhenInDoubt(firstDesign))
    return {
      missed: 'Honest shoppers were treated like thieves.',
      explanation:
        'Thieves are rare, so even a very good check flags ten honest people for each thief. That is why “refuse when in doubt” does so much harm. Ask for a second proof instead. It costs an honest person ten seconds, and it stops nearly every thief.',
      interview: 'A refused shopper never comes back. How would you compare that cost with the cost of a stolen $50?',
    };
  if (failed('newTrick'))
    return {
      missed: 'A new trick worked for too long.',
      explanation:
        'Your model has only seen the tricks of the past. When a new one appears, write a rule at once, to stop the damage. Then collect examples, and teach the model. After a while, you can delete the rule again.',
      interview: 'After three years, you have 400 rules. How do you find out which ones are still useful?',
    };
  if (failed('slowModel') || !score.requirements.quick)
    return {
      missed: 'Payments waited for the model.',
      explanation: 'A decision that comes after the shopper has left is worth nothing. Give the model a time limit, and have an answer ready for when it does not make it. Here, that is the rules.',
      interview: 'How would you use a slow and very good model, if it cannot answer during the payment?',
    };
  if (failed('stale') || (usesModel(firstDesign) && !hasFacts(firstDesign) && !score.requirements.stolen))
    return {
      missed: 'You decided with old facts.',
      explanation:
        'A stolen card is used many times within minutes, before its owner notices. So the most useful fact is what a card did just now. That needs a stream with room for the busiest hour, and all payments of one card in the same partition.',
      interview: 'What should your check do if it knows that its facts are half an hour old?',
    };
  if (!score.requirements.explain && get(firstDesign, 'rules', 'reason') === 'none')
    return {
      missed: 'You could not say why you refused somebody.',
      explanation: 'People accept a no more easily if there is a reason, and in many countries they have a right to it. Save the reason at the moment of the decision. A week later, the facts have changed.',
      interview: 'How much of the reason would you tell a shopper, if the shopper might be a thief?',
    };
  return {
    missed: 'Nothing. The thieves are looking for an easier company.',
    explanation:
      'You combined two checks that fail in different ways, and gave honest people a way through. You cannot stop every thief. You can make it not worth their time. In the next level, one of them does not come through the shop.',
    interview: 'If you had to give up one of the two, the rules or the model, which would it be after a year?',
  };
}
