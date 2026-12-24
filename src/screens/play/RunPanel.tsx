import { app, delays, signals, spacePrice, type ComponentKind, type Signal, type Size } from '../../components/catalog';
import { StatusMark } from '../../components/Icon';
import type { Design, Settings } from '../../design/design';
import type { Effect } from './readings';
import type { Action, Complaint, Problem } from '../../simulation/simulation';

interface Fix {
  name: string;
  cost: string;
  onApply: () => void;
  used: boolean;
}

interface Props {
  problem: Problem;
  design: Design;
  /** Settings that are already being changed. */
  changing: string[];
  canAct: (action: Action) => boolean;
  onAct: (action: Action) => void;
  onConfigure: <K extends keyof Settings>(kind: K, change: Partial<Settings[K]>) => void;
  onSelect: (kind: ComponentKind) => void;
}

const nextSize: Record<Size, Size | null> = { S: 'M', M: 'L', L: null };
const nextSpace = { 10: 20, 20: 50, 50: null } as const;

export function ProblemCard({ problem, design, changing, canAct, onAct, onConfigure, onSelect }: Props) {
  const { app: server, database } = design.settings;
  const { size } = server;
  const { space } = database;
  const resizing = changing.includes('app.size');
  const growing = changing.includes('database.space');
  const bigger = nextSize[size];
  const roomier = nextSpace[space];
  const fixes: Fix[] = [];

  if (problem.kind === 'restart') {
    fixes.push({ name: 'Restart it now', cost: 'Viewers wait 2 s, free', onApply: () => onAct('restartNow'), used: !canAct('restartNow') });
  }
  if (problem.kind === 'popularVideo') {
    fixes.push({ name: 'Lower video quality', cost: 'Instant, free', onApply: () => onAct('limitQuality'), used: !canAct('limitQuality') });
    if (resizing) fixes.push({ name: `Resize the server to ${size}`, cost: '', onApply: () => {}, used: true });
    else if (bigger) {
      fixes.push({
        name: `Resize the server to ${bigger}`,
        cost: `${delays.resizeServer} s, $${(app.price[bigger] - app.price[size]).toFixed(2)} more per hour`,
        onApply: () => onConfigure('app', { size: bigger }),
        used: false,
      });
    }
  }
  if (problem.kind === 'fullDatabase') {
    if (growing) fixes.push({ name: `Grow it to ${space} GB`, cost: '', onApply: () => {}, used: true });
    else if (roomier) {
      fixes.push({
        name: `Grow it to ${roomier} GB`,
        cost: `${delays.setting} s, $${(spacePrice[roomier] - spacePrice[space]).toFixed(2)} more per hour`,
        onApply: () => onConfigure('database', { space: roomier }),
        used: false,
      });
    }
    fixes.push({ name: 'Archive old history', cost: '25 s, free', onApply: () => onAct('archiveHistory'), used: !canAct('archiveHistory') });
  }

  return (
    <section className={`panel problem ${problem.failing ? 'failing' : ''}`} role="alert">
      <h2>
        <StatusMark status={problem.failing ? 'bad' : 'warning'} /> {problem.title}
      </h2>
      <p>{problem.detail}</p>
      {problem.secondsLeft !== null && <p className="muted">At this rate, trouble in {problem.secondsLeft} s.</p>}
      {fixes.map((fix) => (
        <button key={fix.name} type="button" className="fix" disabled={fix.used} onClick={fix.onApply}>
          <strong>{fix.name}</strong>
          <small>{fix.used ? 'On its way' : fix.cost}</small>
        </button>
      ))}
      {problem.kind === 'restart' && (
        <p className="muted">With two servers, viewers would not notice a restart. You unlock a second server in level 2.</p>
      )}
      <button type="button" className="link" onClick={() => onSelect(problem.on)}>
        Open its settings
      </button>
    </section>
  );
}

export function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

interface EffectProps {
  effects: Effect[];
  canWatchMore: boolean;
  onWatch: (signal: Signal) => void;
  onSelect: (kind: ComponentKind) => void;
}

/** Viewers often feel several things at once, with one cause. One card covers them all. */
export function EffectCard({ effects, canWatchMore, onWatch, onSelect }: EffectProps) {
  const clues = new Map(effects.flatMap((effect) => effect.clues).map((clue) => [clue.signal, clue]));
  const question = effects.find((effect) => effect.question)?.question;
  return (
    <section className="panel problem failing" role="alert">
      <h2>
        <StatusMark status="bad" /> {effects.length === 1 ? effects[0].title : 'Viewers are having trouble'}
      </h2>
      {effects.map((effect) => (
        <p key={effect.kind}>{effect.detail}</p>
      ))}
      <p>The cause is in the components behind them. Check these:</p>
      <ul className="clues">
        {[...clues.values()].map(({ signal, reading }) => (
          <li key={signal}>
            <button type="button" className="link" onClick={() => onSelect(signals[signal].on)}>
              {signals[signal].name}
            </button>
            {reading.status === 'unknown' && canWatchMore ? (
              <button type="button" className="watch" onClick={() => onWatch(signal)}>
                Watch it
              </button>
            ) : (
              <span>{reading.text}</span>
            )}
            <StatusMark status={reading.status} />
          </li>
        ))}
      </ul>
      {question ? (
        <p>
          {question}{' '}
          <button type="button" className="link" onClick={() => onSelect('app')}>
            Open the server
          </button>
        </p>
      ) : (
        <p className="muted">If these are all fine, ask yourself whether each component suits its job.</p>
      )}
    </section>
  );
}

export function Complaints({ complaints, time }: { complaints: Complaint[]; time: number }) {
  const open = complaints.filter((complaint) => complaint.solvedAt === null);
  const solved = complaints.filter((complaint) => complaint.solvedAt !== null).slice(-3);
  return (
    <section className="panel" aria-label="User complaints">
      <h2>User complaints</h2>
      <p className="muted">Viewers notice trouble, and fixes, about 15 seconds late.</p>
      <ul className="complaints" aria-live="polite">
        {open.length === 0 && <li>{complaints.length === 0 ? 'None so far.' : 'Nobody is complaining now.'}</li>}
        {open
          .slice()
          .reverse()
          .map((complaint) => (
            <li key={`${complaint.kind}${complaint.at}`} className="open">
              {complaint.text}
              <small>
                <StatusMark status="bad" /> Still happening, for {Math.max(1, Math.floor(time - complaint.at))} s
              </small>
            </li>
          ))}
        {solved.reverse().map((complaint) => (
          <li key={`${complaint.kind}${complaint.at}`} className="solved">
            {complaint.text}
            <small>
              <StatusMark status="good" /> Solved at {clock(complaint.solvedAt!)}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}
