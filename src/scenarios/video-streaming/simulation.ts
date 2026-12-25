import { ADD_SPACE_SECONDS, databaseSizes, databaseTypes, moreSpace, spacePrice } from '../../components/database';
import { largerSize, RESIZE_SERVER_SECONDS, serverSizes } from '../../components/server';
import { configure, connected, has, type Design } from '../../engine/design';
import { Recent, served, slowdown } from '../../engine/flow';
import type { RunPlan } from '../../engine/plan';
import { Run, TICKS_PER_SECOND, type Fix, type Notice, type Problem } from '../../engine/run';
import { TIMEOUT_MS } from '../../engine/signal';
import { kit, limits, videoSettings, type VideoMetrics } from './kit';

export const PEAK_REQUESTS = 20;

const SHARE = { browse: 0.55, save: 0.2, search: 0.05, video: 0.2 };
const DATABASE_WORK = { browse: 1, save: 1, video: 40 };
const VIDEO_LIBRARY_GB = 8;
const RESTART_WARNING = 20;
const RESTART_SECONDS = 2;
const REUPLOAD_SECONDS = 40;
const SPIKE = { rampSeconds: 20, seconds: 60, extraMbps: 300 };
const LOG_FLOOD = { seconds: 60, gbPerSecond: 0.15 };
const ARCHIVE = { seconds: 25, freesGb: 5 };

/** A video site with one server: its traffic, and the three problems that can hit it. */
export class VideoRun extends Run<VideoMetrics> {
  dataLost = false;

  protected readonly complaintTexts = {
    lost: '“Everything I saved is gone. Is this a joke?”',
    save: '“It forgot where I stopped watching.”',
    video: '“The film keeps freezing.”',
    errors: '“I keep getting an error page.”',
    slow: '“Why is everything so slow tonight?”',
    search: '“I have been on hold with support for ages.”',
  };

  private databaseGb = 4;
  private restartAt: number | null = null;
  private downUntil = -1;
  private filesMissingUntil = -1;
  private accountsMissingUntil = -1;
  private qualityLimited = false;
  private archiveReadyAt: number | null = null;
  private recentErrors = new Recent(3 * TICKS_PER_SECOND);

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  act(action: string) {
    if (action === 'restartNow' && this.restartAt !== null) this.restartAt = this.time;
    if (action === 'limitQuality') this.qualityLimited = true;
    if (action === 'archiveHistory' && this.archiveReadyAt === null) this.archiveReadyAt = this.time + ARCHIVE.seconds;
  }

  get notices(): Notice[] {
    const notices: Notice[] = [];
    if (this.time < this.downUntil) {
      notices.push({
        title: 'The server is restarting',
        text: `Everyone waits until it is back in ${Math.ceil(this.downUntil - this.time)} s. This is not held against you.`,
        status: 'warning',
        excused: true,
      });
    } else if (this.time <= this.excusedUntil) {
      notices.push({
        title: 'The server has just restarted',
        text: 'Some requests still fail while viewers connect again. Errors stop in a moment, and this is not held against you.',
        status: 'warning',
        excused: true,
      });
    }
    if (this.restoring) {
      notices.push({
        title: 'The restart wiped the disk',
        text: `The team is restoring what was lost, for ${Math.ceil(this.missingUntil - this.time)} more seconds. Until then, some requests fail. Keep data somewhere safer to stop this from happening again.`,
        status: 'bad',
      });
    }
    return notices;
  }

  /** When everything that was lost is back. */
  private get missingUntil() {
    const { videos, accounts } = videoSettings(this.live).app;
    return Math.max(videos === 'disk' ? this.filesMissingUntil : -1, accounts === 'disk' ? this.accountsMissingUntil : -1);
  }
  private get restoring() {
    return this.time < this.missingUntil;
  }

  get problems(): Problem[] {
    const found: Problem[] = [];
    const { networkLoad, spaceUsedGb, spaceGb } = this.metrics;
    if (this.restartAt !== null && this.watching('memory')) {
      found.push({
        kind: 'restart',
        on: 'app',
        title: 'Server memory is leaking',
        detail: this.restartWarning(),
        failing: false,
        secondsLeft: Math.ceil(this.restartAt - this.time),
        fixes: [{ name: 'Restart it now', cost: 'Viewers wait 2 s, free', used: false, action: 'restartNow' }],
        note: 'With two servers, viewers would not notice a restart. You unlock a second server in level 2.',
      });
    }
    if (this.active('popularVideo') && networkLoad > 0.7 && this.watching('network')) {
      const full = networkLoad >= 1;
      found.push({
        kind: 'popularVideo',
        on: 'app',
        title: full ? 'Server network is full' : 'Server network is filling up',
        detail: 'Many people are watching the same new film through your server.',
        failing: full,
        secondsLeft: null,
        fixes: [
          { name: 'Lower video quality', cost: 'Instant, free', used: this.qualityLimited, action: 'limitQuality' },
          ...this.resizeServer(),
        ],
      });
    }
    const flood = this.active('fullDatabase');
    const storesAccounts = videoSettings(this.live).app.accounts === 'database';
    if (flood && spaceUsedGb / spaceGb > 0.5 && this.watching('space') && storesAccounts) {
      const full = spaceUsedGb >= spaceGb;
      const growing = this.time < flood.at + LOG_FLOOD.seconds;
      if (full || growing) {
        found.push({
          kind: 'fullDatabase',
          on: 'database',
          title: full ? 'The database is full' : 'The database is filling up',
          detail: full ? 'Nothing new can be saved.' : 'Watch history is growing much faster than usual.',
          failing: full,
          secondsLeft: full ? null : Math.max(0, Math.ceil((spaceGb - spaceUsedGb) / LOG_FLOOD.gbPerSecond)),
          fixes: [
            ...this.growDatabase(),
            { name: 'Archive old history', cost: '25 s, free', used: this.archiveReadyAt !== null, action: 'archiveHistory' },
          ],
        });
      }
    }
    return found;
  }

  private resizeServer(): Fix[] {
    const { size } = videoSettings(this.target).app;
    if (this.pending.some((item) => item.key === 'app.size')) return [{ name: `Resize the server to ${size}`, cost: '', used: true }];
    const bigger = largerSize[size];
    if (!bigger) return [];
    const extra = serverSizes.price[bigger] - serverSizes.price[size];
    return [
      {
        name: `Resize the server to ${bigger}`,
        cost: `${RESIZE_SERVER_SECONDS} s, $${extra.toFixed(2)} more per hour`,
        used: false,
        change: (design) => configure(design, 'app', { size: bigger }),
      },
    ];
  }

  private growDatabase(): Fix[] {
    const { space } = videoSettings(this.target).database;
    if (this.pending.some((item) => item.key === 'database.space')) return [{ name: `Grow it to ${space} GB`, cost: '', used: true }];
    const more = moreSpace[space];
    if (!more) return [];
    return [
      {
        name: `Grow it to ${more} GB`,
        cost: `${ADD_SPACE_SECONDS} s, $${(spacePrice[more] - spacePrice[space]).toFixed(2)} more per hour`,
        used: false,
        change: (design) => configure(design, 'database', { space: more }),
      },
    ];
  }

  private restartWarning() {
    const { videos, accounts } = videoSettings(this.live).app;
    const onDisk = [videos === 'disk' && 'videos', accounts === 'disk' && 'accounts'].filter(Boolean).join(' and ');
    return onDisk
      ? `The server restarts when memory runs out, and that wipes its disk. Your ${onDisk} are on that disk.`
      : 'The server restarts when memory runs out. Your videos and accounts are kept elsewhere, so nothing will be lost.';
  }

  protected advance() {
    const restart = this.event('restart');
    if (restart && restart.outcome === 'waiting' && restart.hurtAt === null && this.restartAt === null && this.time >= restart.at) {
      this.restartAt = restart.at + RESTART_WARNING;
    }
    if (restart && this.restartAt !== null && this.time >= this.restartAt) {
      const { videos, accounts } = videoSettings(this.live).app;
      this.restartAt = null;
      this.downUntil = this.time + RESTART_SECONDS;
      // Level 1 has no second server, so the restart itself is not held against the player.
      this.excusedUntil = this.downUntil + 4;
      if (videos === 'disk') this.filesMissingUntil = this.time + REUPLOAD_SECONDS;
      if (accounts === 'disk') {
        this.accountsMissingUntil = this.time + REUPLOAD_SECONDS;
        this.databaseGb = 1;
      }
      if (videos === 'disk' || accounts === 'disk') {
        this.dataLost = true;
        this.failed.add('kept');
        restart.hurtAt = this.time;
      } else restart.outcome = 'handled';
    }

    const perTick = 1 / TICKS_PER_SECOND;
    const flood = this.active('fullDatabase');
    const flooding = flood && this.time < flood.at + LOG_FLOOD.seconds;
    this.databaseGb += perTick * (flooding ? LOG_FLOOD.gbPerSecond : 0.004);
    if (this.archiveReadyAt !== null && this.time >= this.archiveReadyAt) {
      this.databaseGb = Math.max(2, this.databaseGb - ARCHIVE.freesGb);
      this.archiveReadyAt = null;
    }
    const room = this.space() - (this.videosShareSpace() ? VIDEO_LIBRARY_GB : 0);
    this.databaseGb = Math.min(this.databaseGb, Math.max(room, 0));
  }

  private space() {
    const { app, database } = videoSettings(this.live);
    return app.accounts === 'database' ? database.space : serverSizes.diskGb[app.size];
  }
  private videosShareSpace() {
    const { videos, accounts } = videoSettings(this.live).app;
    return videos === accounts;
  }

  protected measure(): VideoMetrics {
    const { live, time } = this;
    const { app, database } = videoSettings(live);
    const requests = PEAK_REQUESTS * Math.min(1, 0.4 + (0.6 * time) / 45);
    const reachesApp = has(live, 'app') && connected(live, 'viewers', 'app');
    const usesDatabase = app.accounts === 'database' && has(live, 'database') && connected(live, 'app', 'database');
    const type = databaseTypes[database.type ?? 'relational'];

    const streamsThroughServer = app.videos !== 'storage';
    let videoMbps = 4 * requests;
    const spike = this.active('popularVideo');
    if (spike) {
      const since = time - spike.at;
      if (since < SPIKE.seconds) videoMbps += SPIKE.extraMbps * Math.min(1, since / SPIKE.rampSeconds);
    }
    if (this.qualityLimited) videoMbps *= 0.6;
    const serverMbps = requests * 0.5 + (streamsThroughServer ? videoMbps : 0);
    const networkLoad = serverMbps / serverSizes.networkMbps[app.size];
    const serverLoad = requests / serverSizes.requestsPerSecond[app.size];

    let work = 0;
    if (usesDatabase) {
      work += requests * (SHARE.browse * DATABASE_WORK.browse + SHARE.save * DATABASE_WORK.save + SHARE.search * type.searchCost);
    }
    if (app.videos === 'database') work += requests * SHARE.video * DATABASE_WORK.video;
    const databaseLoad = work / databaseSizes.operationsPerSecond[database.size];

    const server = Math.max(networkLoad, serverLoad);
    const average = 40 * slowdown(server) + (usesDatabase ? 12 * slowdown(databaseLoad) : 15);
    const searchMs = Math.min(
      TIMEOUT_MS,
      usesDatabase
        ? (type.searchMs / databaseSizes.searchSpeed[database.size]) * slowdown(databaseLoad) + 40 * slowdown(server)
        : 1400 + 40 * slowdown(server),
    );

    const spaceGb = this.space();
    const spaceUsedGb = Math.min(spaceGb, this.databaseGb + (this.videosShareSpace() ? VIDEO_LIBRARY_GB : 0));
    let failed = 0;
    if (spaceUsedGb >= spaceGb) failed += SHARE.save;
    if (time < this.filesMissingUntil && app.videos === 'disk') failed += SHARE.video;
    if (time < this.accountsMissingUntil && app.accounts === 'disk') failed += 0.1;
    if (app.videos === 'storage' && !connected(live, 'app', 'storage')) failed += SHARE.video;
    if (app.accounts === 'database' && !usesDatabase) failed += SHARE.browse + SHARE.save + SHARE.search;
    let errorRate = 1 - (1 - Math.min(1, failed)) * served(server) * (usesDatabase ? served(databaseLoad) : 1);
    if (!reachesApp || time < this.downUntil) errorRate = 1;

    const restart = this.event('restart');
    const leak =
      this.restartAt !== null && restart ? Math.min(0.59, (0.59 * (time - restart.at)) / RESTART_WARNING) : 0;

    return {
      requests,
      // Viewers notice the slowest pages, so speed is the time 95% of requests stay under.
      speedMs: reachesApp ? Math.min(TIMEOUT_MS, average * 1.6) : TIMEOUT_MS,
      errorRate: this.recentErrors.add(errorRate),
      searchMs,
      serverLoad,
      networkLoad,
      memory: 0.4 + leak,
      databaseLoad,
      spaceUsedGb,
      spaceGb,
    };
  }

  protected judge() {
    const { videos, accounts } = videoSettings(this.live).app;
    this.followDamage('restart', videos !== 'disk' && accounts !== 'disk');
    this.follow('popularVideo', this.metrics.networkLoad >= 1, SPIKE.seconds);
    this.follow('fullDatabase', this.metrics.spaceUsedGb >= this.metrics.spaceGb, LOG_FLOOD.seconds);
  }

  protected breaches() {
    const { speedMs, errorRate, searchMs } = this.metrics;
    return [speedMs > limits.speedMs && 'speed', errorRate > limits.errorRate && 'errors', searchMs > limits.searchMs && 'search'].filter(
      (breach) => breach !== false,
    );
  }

  protected feelings(breaches: string[]) {
    const { networkLoad, spaceUsedGb, spaceGb } = this.metrics;
    const feeling: string[] = [];
    if (this.restoring) feeling.push('lost');
    if (breaches.includes('errors')) {
      if (spaceUsedGb >= spaceGb) feeling.push('save');
      if (networkLoad >= 1) feeling.push('video');
      if (feeling.length === 0) feeling.push('errors');
    }
    if (breaches.includes('speed')) feeling.push('slow');
    if (breaches.includes('search')) feeling.push('search');
    return feeling;
  }
}
