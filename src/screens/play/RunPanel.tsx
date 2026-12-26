import { has, partsOf, type Design } from '../../engine/design';
import type { Complaint, Fix, Notice, Problem } from '../../engine/run';
import type { Gap } from '../../engine/wiring';
import { StatusMark } from '../../ui/Icon';
import { useLevel } from '../open-level';
import type { Effect } from './readings';

interface Props {
  problem: Problem;
  design: Design;
  onAct: (action: string) => void;
  onChange: (change: (design: Design) => Design) => void;
  onSelect: (id: string) => void;
}

/** The part that a problem is about, or another one of the same kind. The design may have neither. */
const partFor = (design: Design, id: string): string | undefined => (has(design, id) ? id : partsOf(design, id)[0]);

export function ProblemCard({ problem, design, onAct, onChange, onSelect }: Props) {
  const place = partFor(design, problem.on);
  const apply = ({ action, change }: Fix) => {
    if (action) onAct(action);
    if (change) onChange(change);
  };
  return (
    <section className={`panel problem ${problem.failing ? 'failing' : ''}`} role="alert">
      <h2>
        <StatusMark status={problem.failing ? 'bad' : 'warning'} /> {problem.title}
      </h2>
      <p>{problem.detail}</p>
      {problem.secondsLeft !== null && <p className="muted">At this rate, trouble in {problem.secondsLeft} s.</p>}
      {problem.fixes.map((fix) => (
        <button key={fix.name} type="button" className="fix" disabled={fix.used} onClick={() => apply(fix)}>
          <strong>{fix.name}</strong>
          <small>{!fix.used ? fix.cost : fix.status ?? (fix.wrong && problem.note ? 'Did not help' : 'On its way')}</small>
        </button>
      ))}
      {problem.note && <p className="muted">{problem.note}</p>}
      {place && (
        <button type="button" className="link" onClick={() => onSelect(place)}>
          Open its settings
        </button>
      )}
    </section>
  );
}

export function NoticeCard({ notice }: { notice: Notice }) {
  return (
    <section className={`panel problem ${notice.status === 'bad' ? 'failing' : ''}`} role="status">
      <h2>
        <StatusMark status={notice.status} /> {notice.title}
      </h2>
      <p>{notice.text}</p>
    </section>
  );
}

export function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Says when something happens: the time of day if this level has one, or the time since the start. */
export const useClock = () => useLevel().clock ?? clock;

interface EffectProps {
  design: Design;
  /** Something that cannot work yet. It has to be connected before any load is worth a look. */
  gap?: Gap;
  effects: Effect[];
  canWatchMore: boolean;
  onWatch: (signal: string) => void;
  /** Opens the settings of a part. */
  onSelect: (id: string) => void;
}

/** Users often feel several things at once, with one cause. One card covers them all. */
export function EffectCard({ design, gap, effects, canWatchMore, onWatch, onSelect }: EffectProps) {
  const { kit, users } = useLevel();
  const clues = new Map(effects.flatMap((effect) => effect.clues).map((clue) => [clue.signal, clue]));
  const question = effects.find((effect) => effect.question)?.question;
  const place = question && partFor(design, question.on);
  return (
    <section className="panel problem failing" role="alert">
      <h2>
        <StatusMark status="bad" /> {effects.length === 1 ? effects[0].title : `${capital(users.many)} are having trouble`}
      </h2>
      {effects.map((effect) => (
        <p key={effect.target}>{effect.detail}</p>
      ))}
      {gap ? (
        <p>
          <strong>{gap.text}</strong>{' '}
          <button type="button" className="link" onClick={() => onSelect(gap.on)}>
            Show it
          </button>
        </p>
      ) : (
        <>
          <p>The cause is in the components behind them. Check these:</p>
          <ul className="clues">
            {[...clues.values()].map(({ signal, reading }) => (
              <li key={signal}>
                <button type="button" className="link" onClick={() => onSelect(partsOf(design, kit.signals[signal].on)[0])}>
                  {kit.signals[signal].name}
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
              {question.text}{' '}
              {place && (
                <button type="button" className="link" onClick={() => onSelect(place)}>
                  Open its settings
                </button>
              )}
            </p>
          ) : (
            <p className="muted">If these are all fine, ask yourself whether each component suits its job.</p>
          )}
        </>
      )}
    </section>
  );
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** Sits right above the problem, so that the player reads one thing in one place. */
export function PausedCard({ reason, onContinue }: { reason: string; onContinue: () => void }) {
  return (
    <section className="paused-card" role="status">
      <p>
        <strong>Paused.</strong> {reason}
      </p>
      <button type="button" className="primary" onClick={onContinue}>
        Continue
      </button>
    </section>
  );
}

interface ComplaintsProps {
  complaints: Complaint[];
  time: number;
  /** Places monitoring. Missing when the player has it already. */
  onAddMonitoring?: () => void;
}

export function Complaints({ complaints, time, onAddMonitoring }: ComplaintsProps) {
  const { users } = useLevel();
  const timeOf = useClock();
  const open = complaints.filter((complaint) => complaint.solvedAt === null);
  const solved = complaints.filter((complaint) => complaint.solvedAt !== null).slice(-3);
  return (
    <section className="panel" aria-label="User complaints">
      <h2>User complaints</h2>
      <p className="muted">{capital(users.many)} notice trouble, and fixes, about 15 seconds late.</p>
      {onAddMonitoring && (
        <div className="no-monitoring">
          <p>Without monitoring, complaints are all you have.</p>
          <button type="button" onClick={onAddMonitoring}>
            Add monitoring
          </button>
        </div>
      )}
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
              <StatusMark status="good" /> Solved at {timeOf(complaint.solvedAt!)}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}
