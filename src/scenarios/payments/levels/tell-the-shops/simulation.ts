import { SENDER_PRICE } from '../../../../components/payments';
import { addMachines } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { get, keepsMessages, kit, leavesNothingOut, limits, MESSAGES, ownLines, PER_SENDER, routes, SENDERS, usesFeed, usesQueue, type MessageMetrics } from './kit';

const LONGEST = 1200;
/** What each message costs while it carries far too much. */
const HUGE = 5;
/** Seconds of work that may pile up. The rest is no longer news. */
const COMING_BACK = 1100;

/** Your own part is easy. The hard part is that 5,000 other systems are in it as well. */
export class MessageRun extends IncidentRun<MessageMetrics> {
  /** Messages that wait for the sender. */
  private waiting = 0;

  protected readonly complaintTexts = {
    soon: '“The customer is standing here. Did she pay, or not?”',
    none: '“The money is there, and you never told us. The customer is furious.”',
    true: '“We sent a lawnmower, and nobody had paid for it.”',
    days: '“We had no power on Sunday. All your messages of that day are gone.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    shopDown: {
      on: 'shops',
      title: 'Your largest shop does not answer',
      detail: 'Each call to it waits for 20 seconds, and then you try again. All other shops stand in the same line behind it.',
      seenBy: ['delay', 'senderLoad'],
      warning: 8,
      exposed: () => !ownLines(this.live),
      detour: { name: 'Call it more often', seconds: 12, result: 'It does not answer more often. The line behind it is longer now.' },
      answers: [{ action: 'setAside', name: 'Set the messages for that shop aside, and send them when it is back', seconds: 12 }],
      changes: () => setting(this.target, 'webhook', { lines: 'each' }, 'Give each shop a line of its own'),
    },
    release: {
      on: 'webhook',
      title: 'Each message is suddenly 300 times larger',
      detail: 'A shop asked for the name of the buyer. An AI assistant added it, together with everything that this buyer has ever bought. Your sender is busy with old orders.',
      seenBy: ['senderLoad', 'delay'],
      warning: 6,
      hurts: () => this.metrics.delay > limits.delay,
      detour: { name: 'Ask shops to read faster', seconds: 10, result: 'They have asked you to write less.' },
      answers: [{ action: 'smallAgain', name: 'Go back a version, and add only the name', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'webhook', SENDERS, 'machines', SENDER_PRICE),
    },
    falsePaid: {
      on: 'shops',
      title: 'Somebody tells shops that orders are paid',
      detail: 'The messages look exactly like yours, and they are not from you. Shops believe them, and send out cameras that nobody has paid for.',
      seenBy: ['mistakes'],
      warning: 8,
      exposed: () => get(this.live, 'webhook', 'sign') === 'none',
      detour: { name: 'Keep the addresses of the shops secret', seconds: 10, result: 'The addresses can be guessed, and the thief already has them.' },
      stopgap: { name: 'Warn all shops by email', seconds: 3, holds: 20, result: 'They are careful for a moment. Then the next hundred orders come in.' },
      answers: [{ action: 'askBack', name: 'Let shops ask you about an order before they send it', seconds: 13 }],
      changes: () => setting(this.target, 'webhook', { sign: 'signed' }, 'Sign each message, so that nobody else can write one'),
    },
    refundFirst: {
      on: 'webhook',
      title: '“Refunded” arrives before “paid”',
      detail: 'The first message had to be sent twice, and the second one was faster. The shop thinks that the order was refunded and then paid, so it sends the goods.',
      seenBy: ['mistakes'],
      warning: 12,
      exposed: () => get(this.live, 'webhook', 'label') === 'none',
      detour: { name: 'Wait a second between two messages', seconds: 10, result: 'A shop that needs three tries takes longer than a second.' },
      answers: [{ action: 'askState', name: 'Tell shops to look up the order, instead of believing the last message', seconds: 12 }],
      changes: () => setting(this.target, 'webhook', { label: 'number' }, 'Number each message, and each change of a payment'),
    },
    comeBack: {
      on: 'shops',
      title: 'A shop is back, with a whole night to catch up on',
      detail: '288,000 messages have waited for it, and all of them go out at once. The shop falls over again, and your sender has no time for anybody else.',
      seenBy: ['delay', 'senderLoad'],
      warning: 8,
      hurts: () => this.metrics.delay > limits.delay,
      detour: { name: 'Send them again, a little later', seconds: 10, result: 'A little later, it falls over again.' },
      answers: [{ action: 'steadyPace', name: 'Send what is old at a steady pace, behind what is new', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'webhook', SENDERS, 'machines', SENDER_PRICE),
    },
    neverLeft: {
      on: 'payments',
      title: 'Some payments never became a message',
      detail: 'A server saves a payment, and then writes the message. When it stops between the two, the payment is there, and nobody will ever hear of it.',
      seenBy: ['lost'],
      warning: 12,
      exposed: () => !leavesNothingOut(this.live),
      detour: { name: 'Restart the servers', seconds: 10, result: 'That is one more moment in which they stop between the two.' },
      answers: [{ action: 'findMissing', name: 'Compare payments with messages every minute, and send what is missing', seconds: 13 }],
      changes: () => (usesQueue(this.live) && !usesFeed(this.live) ? setting(this.target, 'queue', { save: 'together' }, 'Save the message together with the payment') : []),
    },
    senderStops: {
      on: 'webhook',
      title: 'Half of your sender was restarted',
      detail: 'The messages that it was working on had been handed over already. Nobody else has a copy.',
      seenBy: ['lost', 'senderLoad'],
      warning: 11,
      exposed: () => !keepsMessages(this.live),
      detour: { name: 'Restart the other half as well', seconds: 10, result: 'Now both halves have forgotten what they were doing.' },
      answers: [{ action: 'sendAgain', name: 'Send everything of the last ten minutes again', seconds: 13 }],
      changes: () => (usesQueue(this.live) ? setting(this.target, 'queue', { remove: 'finished' }, 'Remove a message when the shop has answered') : []),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get arriving() {
    return MESSAGES * Math.min(0.94, 0.6 + this.time / 75) + (this.striking('comeBack') ? COMING_BACK : 0);
  }
  private get room() {
    return (get<number>(this.live, 'webhook', 'count') * PER_SENDER) / (this.striking('release') ? HUGE : 1);
  }

  protected advance() {
    this.waiting = Math.max(0, this.waiting + (this.arriving - this.room) / TICKS_PER_SECOND);
    // Without the cause, what is old makes way for what is new.
    if (this.solved('release') || this.solved('comeBack')) this.waiting = Math.min(this.waiting, this.room * 8);
  }

  protected measure(): MessageMetrics {
    const { live, arriving, room } = this;
    const load = arriving / room;
    const twice = routes(live).length > 1 && get(live, 'webhook', 'label') === 'none';
    const reaches = routes(live).length > 0;
    return {
      requests: arriving,
      // A sender that is called during the payment makes the shopper wait as well.
      speedMs: 200,
      errorRate: 0,
      delay: Math.min(LONGEST, (reaches ? 1 : LONGEST) + 0.5 * Math.min(10, slowdown(load)) + this.waiting / room + (this.striking('shopDown') ? 60 + 10 * this.strikingFor('shopDown') : 0)),
      lost: (this.striking('neverLeft') ? 30 : 0) + (this.striking('senderStops') ? 90 : 0) + (reaches ? 0 : MESSAGES * 60),
      mistakes: (this.striking('falsePaid') ? 40 : 0) + (this.striking('refundFirst') ? 12 : 0) + (twice ? 25 : 0),
      senderLoad: Math.max(load, this.waiting > 0 ? 1 : 0),
    };
  }

  protected breaches() {
    const { delay, lost, mistakes } = this.metrics;
    return [
      delay > limits.delay && 'soon',
      lost > 0 && 'none',
      mistakes > 0 && 'true',
      // Once, a shop comes back after two days without power.
      this.time > 12 && this.time < 26 && get(this.live, 'webhook', 'retry') === 'three' && 'days',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
