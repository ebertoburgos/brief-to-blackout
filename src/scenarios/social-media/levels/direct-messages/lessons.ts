import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { keepsLines, wakesPhones } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!keepsLines(firstDesign))
    return {
      missed: 'Phones kept asking for news, and nearly always there was none.',
      explanation:
        'If a phone asks every 30 seconds, messages are late and your servers are busy saying “nothing new”. Keep one line open to each phone, and send a message the moment it is there. WebSockets do this.',
      interview: 'When is it fine that a phone asks, and when does it need an open line?',
    };
  if (firstDesign.parts.messages.settings.type !== 'wideColumn')
    return {
      missed: 'Your message database could not keep up with the writing.',
      explanation:
        'Chats are written without a pause, and read one chat at a time, newest first. A wide-column database keeps all messages of one chat together in order, and takes in many writes.',
      interview: 'How are your messages written and read, and which database follows from that?',
    };
  if (!score.requirements.kept)
    return {
      missed: 'A message was lost after the sender had seen “sent”.',
      explanation: 'Say “sent” only after the message is saved in a safe place. It takes a few milliseconds longer, and then your promise is true.',
      interview: 'What exactly do you promise with one tick, and what with two?',
    };
  if (!score.requirements.order || failed('wrongClock'))
    return {
      missed: 'People saw messages twice, or in the wrong order.',
      explanation:
        'Clocks of phones differ, and phones send a message again if they get no answer. Give each message an ID on the phone, so a repeat is noticed, and a number within its chat on the server, so everybody sees the same order.',
      interview: 'Why does one order for each chat suffice, and why would one order for all messages be a problem?',
    };
  if (!wakesPhones(firstDesign) || !score.requirements.asleep)
    return {
      missed: 'Phones that were asleep did not hear of their messages.',
      explanation:
        'A phone in a pocket closes its lines to save the battery. Only the company that makes it can wake it up. Put these notifications in a queue, because that company is not always quick.',
      interview: 'The person you write to is offline. Which way does your message take?',
    };
  if (failed('brokenLines'))
    return {
      missed: 'All phones came back in the same second.',
      explanation:
        'When a machine with 100,000 open lines stops, its phones return at once, fail together, and try again together. Let each phone wait for a different, growing time. That is called backoff with jitter.',
      interview: 'What do your clients do in the first ten seconds after you restart a server?',
    };
  if (failed('worm'))
    return {
      missed: 'A dangerous message spread from friend to friend.',
      explanation:
        'People trust messages of their friends, so a stolen account is worth more than a new one. Locking accounts is slower than the link. Block what all these messages share, and check links before people open them.',
      interview: 'Something harmful doubles every ten seconds. What do you stop: the accounts, the messages or the link?',
    };
  if (failed('hugeGroup'))
    return {
      missed: 'One group kept your connection servers busy.',
      explanation: 'A group multiplies each message by its members. Set a limit, or treat very large groups like a feed that phones fetch when somebody looks.',
      interview: 'How does your design for two people change for a group of 50,000?',
    };
  if (failed('everyLetter'))
    return {
      missed: 'Your database saved what nobody needs a second later.',
      explanation: 'Not everything is a message. “Is typing” and “online” may get lost, so pass them on and forget them. An AI assistant does not know that unless you tell it.',
      interview: 'Which information in a chat app has no value after five seconds?',
    };
  return {
    missed: 'Nothing. Every message arrived once, in order, and in time.',
    explanation:
      'You keep a line to each phone, save before you promise, and give each chat its own order. Your network now has messages, photos and names of millions of people. In the next level, somebody else wants them.',
    interview: 'What changes if nobody, not even you, may be able to read the messages?',
  };
}
