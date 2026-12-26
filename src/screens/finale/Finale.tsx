import { useEffect, useState, type CSSProperties } from 'react';
import { Backdrop } from '../../ui/Backdrop';
import { StatusMark } from '../../ui/Icon';
import { useTouch } from '../../ui/device';
import { Moves, type Move } from '../../ui/Moves';
import { maxScore, starLevels, type Score } from '../../engine/score';
import { bestAttempt, type Attempt } from '../../storage/progress';
import type { Place } from '../GameMenu';
import { useLevel } from '../open-level';
import type { FinishedRun } from '../play/Play';
import { clock } from '../play/RunPanel';
import './finale.css';

const COUNT_FROM_MS = 900;
const COUNT_FOR_MS = 2200;
const END_MS = COUNT_FROM_MS + COUNT_FOR_MS + 500;

const praise = [
  { title: 'Level passed!', client: '“A few bumps, but we are live. Thank you!”' },
  { title: 'Great work!', client: '“Hardly anyone noticed the trouble. Impressive.”' },
  { title: 'Outstanding!', client: '“Things went wrong? Really? Nobody here noticed.”' },
];

const outcomes = {
  handled: { status: 'good', text: 'handled in time' },
  late: { status: 'warning', text: 'fixed late' },
  missed: { status: 'bad', text: 'missed' },
} as const;

interface Props {
  finished: FinishedRun;
  score: Score;
  /** Attempts before this one, oldest first. */
  earlier: Attempt[];
  onDebrief: () => void;
  onRetry: () => void;
  /** Opens the next level. Missing when there is none. */
  onNext?: () => void;
  onGo: (place: Place) => void;
}

/** Milliseconds since the screen opened. It jumps to the end when skipped, or when the player prefers less motion. */
function useShow(): [elapsed: number, skip: () => void] {
  const [elapsed, setElapsed] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? END_MS : 0));
  const done = elapsed >= END_MS;

  useEffect(() => {
    if (done) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      setElapsed((value) => Math.max(value, now - start));
      frame = requestAnimationFrame(next);
    });
    const onKey = (event: KeyboardEvent) => {
      if (![' ', 'Enter', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      setElapsed(END_MS);
    };
    addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('keydown', onKey);
    };
  }, [done]);

  return [elapsed, () => setElapsed(END_MS)];
}

export function Finale(props: Props) {
  const [elapsed, skip] = useShow();
  const touch = useTouch();
  const part = Math.min(1, Math.max(0, (elapsed - COUNT_FROM_MS) / COUNT_FOR_MS));
  const shownScore = Math.round(props.score.total * (1 - (1 - part) ** 2));
  const done = elapsed >= END_MS;
  const Ending = props.score.stars > 0 ? Win : Loss;
  return (
    <div className="finale-screen" onClick={done ? undefined : skip}>
      <Backdrop mood={props.score.stars > 0 ? 'lit' : 'dark'} />
      <Ending {...props} shownScore={shownScore} done={done} />
      {!done && <p className="skip muted">{touch ? 'Tap to skip' : 'Click or press Space to skip'}</p>}
    </div>
  );
}

type EndingProps = Props & { shownScore: number; done: boolean };

function Win(props: EndingProps) {
  const { finished, score, earlier, shownScore, done } = props;
  const { run } = finished;
  const level = useLevel();
  const { title, client } = praise[score.stars - 1];
  const best = bestAttempt(earlier);
  return (
    <main className="finale won">
      <Confetti pieces={score.stars * 45} />
      <h1>{title}</h1>
      <div className="big-stars" role="img" aria-label={`${score.stars} of 3 stars`}>
        {starLevels(level).map((points) => (
          <span key={points} className={score.total >= points && shownScore >= points ? 'earned' : ''}>
            ★
          </span>
        ))}
      </div>
      <p className="points">
        <strong>{shownScore}</strong> of {maxScore(level)}
        {done && best && score.total > best.score && <span className="record">New best</span>}
      </p>
      <div className={done ? 'after shown' : 'after'}>
        <p className="quote">{client}</p>
        <ul>
          {run.moments.map(({ kind, outcome }) => (
            <li key={kind}>
              <StatusMark status={outcomes[outcome].status} />
              {level.problems[kind]}: {outcomes[outcome].text}
            </li>
          ))}
        </ul>
        <Moves {...endingMoves(props, 'See the debrief', 'Play again')} disabled={!done} />
      </div>
    </main>
  );
}

function Loss(props: EndingProps) {
  const { finished, score, earlier, shownScore, done } = props;
  const { run } = finished;
  const level = useLevel();
  const [pass] = starLevels(level);
  const missing = pass - score.total;
  const last = earlier.at(-1);
  const gained = last ? score.total - last.score : 0;
  const { seconds } = run;
  const healthy = seconds.filter((second) => second.breaches.length === 0).length;
  const works = score.lines.filter((line) => line.points > 0).slice(0, 3);
  return (
    <main className="finale lost">
      <h1 aria-label="Blackout">
        <span aria-hidden="true">
          Bl<i>a</i>ck<i>ou</i>t
        </span>
      </h1>
      <p className="lead">{missing <= 100 ? 'So close. You are nearly there.' : 'The system went down. That is how you find its weak spot.'}</p>
      <div className="to-pass">
        <div className="bar">
          <span style={{ width: `${(Math.max(0, shownScore) / pass) * 100}%` }} />
        </div>
        <p>
          <span>
            <strong>{shownScore < 0 ? `−${-shownScore}` : shownScore}</strong> points
          </span>
          <span>{pass} to pass</span>
        </p>
      </div>
      <div className={done ? 'after shown' : 'after'}>
        {gained > 0 && <p className="record">{gained} points better than your last try</p>}
        <p>
          Your system was healthy for {clock(healthy)} of {clock(seconds.length)}.
        </p>
        {works.length > 0 && (
          <>
            <h2>What already works</h2>
            <ul>
              {works.map((line) => (
                <li key={line.text}>
                  <StatusMark status="good" />
                  {line.text}
                </li>
              ))}
            </ul>
          </>
        )}
        <Moves {...endingMoves(props, 'See what happened', 'Try again')} disabled={!done} />
      </div>
    </main>
  );
}

function endingMoves({ score, onDebrief, onRetry, onNext, onGo }: Props, debrief: string, retry: string) {
  // With all three stars there is little left to learn here. Otherwise the debrief comes first.
  const goOn = score.stars === 3 && onNext;
  return {
    main: goOn ? { name: 'Next level', onClick: goOn } : { name: debrief, onClick: onDebrief },
    others: [
      ...(goOn ? [{ icon: 'debrief', name: 'Debrief', onClick: onDebrief } as const] : []),
      ...(!goOn && score.stars > 0 && onNext ? [{ icon: 'next', name: 'Next level', onClick: onNext } as const] : []),
      { icon: 'retry', name: retry, onClick: onRetry },
      { icon: 'levels', name: 'Levels', onClick: () => onGo('map') },
      { icon: 'scenarios', name: 'Scenarios', onClick: () => onGo('scenarios') },
      { icon: 'home', name: 'Main menu', onClick: () => onGo('title') },
    ] satisfies Move[],
  };
}

const colours = ['var(--accent)', 'var(--warning)', 'var(--text)', 'var(--danger)'];

function Confetti({ pieces }: { pieces: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: pieces }, (_, index) => {
        // Multiplying by odd steps spreads the pieces without a visible pattern.
        const style = {
          left: `${(index * 61.8) % 100}%`,
          background: colours[index % colours.length],
          animationDelay: `${0.3 + ((index * 37) % 100) / 45}s`,
          animationDuration: `${2.4 + ((index * 53) % 100) / 50}s`,
          '--drift': `${((index * 29) % 100) - 50}px`,
          '--turn': `${360 + ((index * 71) % 100) * 9}deg`,
        } as CSSProperties;
        return <i key={index} style={style} />;
      })}
    </div>
  );
}
