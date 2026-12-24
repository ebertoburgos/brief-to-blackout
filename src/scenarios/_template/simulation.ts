import { largerSize, serverSizes } from '../../components/server';
import { configure, connected, type Design } from '../../engine/design';
import { Recent, served, slowdown } from '../../engine/flow';
import type { RunPlan } from '../../engine/plan';
import { Run, TICKS_PER_SECOND, type Fix, type Problem } from '../../engine/run';
import { TIMEOUT_MS } from '../../engine/signal';
import { kit, limits, serverSize, type TicketMetrics } from './kit';

const PEAK_REQUESTS = 500;
const RUSH = { rampSeconds: 20, seconds: 60, times: 2.5 };

/** How the traffic of this scenario behaves. The engine calls these methods ten times for each second of the run. */
export class TicketRun extends Run<TicketMetrics> {
  /** What users say when they notice something. `feelings` picks from these. */
  protected readonly complaintTexts = {
    errors: '“It says sold out, and then it says error.”',
    slow: '“I have been looking at a white page for a minute.”',
  };

  private waitingRoom = false;
  private recentErrors = new Recent(3 * TICKS_PER_SECOND);

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** Answers the fixes that have an `action`. */
  act(action: string) {
    if (action === 'waitingRoom') this.waitingRoom = true;
  }

  /** What the player sees when something goes wrong. Only show what monitoring watches. */
  get problems(): Problem[] {
    const { serverLoad } = this.metrics;
    if (!this.active('rush') || serverLoad < 0.75 || !this.watching('serverLoad')) return [];
    const full = serverLoad >= 1;
    return [
      {
        kind: 'rush',
        on: 'app',
        title: full ? 'The server cannot keep up' : 'The server is getting busy',
        detail: 'A famous band has announced a concert.',
        failing: full,
        secondsLeft: null,
        fixes: [{ name: 'Open a waiting room', cost: 'Instant, free', used: this.waitingRoom, action: 'waitingRoom' }, ...this.resize()],
      },
    ];
  }

  private resize(): Fix[] {
    const size = serverSize(this.target);
    const bigger = largerSize[size];
    if (!bigger) return [];
    const extra = serverSizes.price[bigger] - serverSizes.price[size];
    return [
      {
        name: `Resize the server to ${bigger}`,
        cost: `5 s, $${extra.toFixed(2)} more per hour`,
        used: false,
        change: (design) => configure(design, 'app', { size: bigger }),
      },
    ];
  }

  /** Changes things that build up over time, such as stored data or a server that restarts. */
  protected advance() {}

  /** Works out the traffic of this moment from the live design. */
  protected measure(): TicketMetrics {
    let requests = PEAK_REQUESTS * Math.min(1, 0.4 + (0.6 * this.time) / 45);
    const rush = this.active('rush');
    if (rush && this.time < rush.at + RUSH.seconds) {
      requests *= 1 + (RUSH.times - 1) * Math.min(1, (this.time - rush.at) / RUSH.rampSeconds);
    }
    if (this.waitingRoom) requests = Math.min(requests, 800);
    const serverLoad = requests / serverSizes.requestsPerSecond[serverSize(this.live)];
    const reached = connected(this.live, 'visitors', 'app');
    return {
      requests,
      speedMs: reached ? Math.min(TIMEOUT_MS, 60 * slowdown(serverLoad)) : TIMEOUT_MS,
      errorRate: this.recentErrors.add(reached ? 1 - served(serverLoad) : 1),
      serverLoad,
    };
  }

  /** Decides how each problem ended. `follow` is enough for a problem that hurts while its cause is there. */
  protected judge() {
    this.follow('rush', this.metrics.serverLoad >= 1, RUSH.seconds);
  }

  /** The ids of the targets that are broken now. */
  protected breaches() {
    const { speedMs, errorRate } = this.metrics;
    return [speedMs > limits.speedMs && 'speed', errorRate > limits.errorRate && 'errors'].filter((breach) => breach !== false);
  }

  /** What users notice, given the broken targets. */
  protected feelings(breaches: string[]) {
    return [breaches.includes('errors') && 'errors', breaches.includes('speed') && 'slow'].filter((feeling) => feeling !== false);
  }
}
