import { app, delays, spacePrice, type ComponentKind, type Size } from '../../components/catalog';
import { StatusMark } from '../../components/Icon';
import type { Design, Settings } from '../../design/design';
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
    fixes.push({ name: 'Restart it now', cost: '2 s, free', onApply: () => onAct('restartNow'), used: !canAct('restartNow') });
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

export function Complaints({ complaints }: { complaints: Complaint[] }) {
  return (
    <section className="panel" aria-label="User complaints">
      <h2>User complaints</h2>
      <p className="muted">They arrive about 15 seconds late.</p>
      {complaints.length === 0 && <p>None so far.</p>}
      <ul className="complaints" aria-live="polite">
        {complaints
          .slice(-4)
          .reverse()
          .map((complaint) => (
            <li key={`${complaint.at}${complaint.text}`}>
              {complaint.text}
              <small>{clock(complaint.at)}</small>
            </li>
          ))}
      </ul>
    </section>
  );
}
