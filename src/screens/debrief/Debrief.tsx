import { useState } from 'react';
import { FIRST_RUN } from '../../engine/plan';
import type { Moment } from '../../engine/run';
import { POINTS, maxScore, starLevels, type Score } from '../../engine/score';
import type { Status } from '../../engine/signal';
import { Backdrop } from '../../ui/Backdrop';
import { useTouch } from '../../ui/device';
import { StatusMark } from '../../ui/Icon';
import { Moves, type Move } from '../../ui/Moves';
import type { Attempt } from '../../storage/progress';
import type { FinishedRun } from '../play/Play';
import { useClock } from '../play/RunPanel';
import type { Place } from '../GameMenu';
import { useLevel } from '../open-level';
import { TopBar } from '../TopBar';
import type { Brief } from '../understand/Understand';
import './debrief.css';

const outcomeStatus: Record<Moment['outcome'], Status> = { handled: 'good', late: 'warning', missed: 'bad' };
const outcomeText: Record<Moment['outcome'], string> = {
  handled: 'You were ready for it.',
  late: 'It hurt before you fixed it.',
  missed: 'It was not fixed in time.',
};

interface Props {
  finished: FinishedRun;
  score: Score;
  brief: Brief;
  attempts: Attempt[];
  onAgain: () => void;
  onReplay: () => void;
  /** Opens the next level. Missing when that one is still being built. */
  onNext?: () => void;
  onGo: (place: Place) => void;
}

export function Stars({ count }: { count: number }) {
  return (
    <span className="stars" role="img" aria-label={`${count} of 3 stars`}>
      {'★'.repeat(count)}
      {'☆'.repeat(3 - count)}
    </span>
  );
}

const runName = (code: string) => (code === FIRST_RUN ? 'Standard run' : `Surprise run ${code}`);

function summary({ total, stars }: Score, starLevels: number[]) {
  if (stars === 3) return 'Passed with all three stars.';
  const missing = starLevels[stars] - total;
  if (stars === 0) return `${missing} more points to pass.`;
  return `Passed. ${missing} more for ${stars === 1 ? 'two' : 'three'} stars.`;
}

export function Debrief({ finished, score, brief, attempts, onAgain, onReplay, onNext, onGo }: Props) {
  const level = useLevel();
  const timeOf = useClock();
  const touch = useTouch();
  const { run, firstDesign } = finished;
  const { duration, code } = run.plan;
  const [open, setOpen] = useState<Moment | null>(null);
  const [explained, setExplained] = useState(false);
  const passed = score.stars > 0;
  /** New problems only help a player who has passed the level with the standard ones. */
  const canSurprise = passed || attempts.some((attempt) => attempt.stars > 0);
  const lesson = level.lesson(run, firstDesign, score);
  const real = level.risks.filter((risk) => risk.problem);
  const foreseen = real.filter((risk) => brief.risks.includes(risk.id)).length;
  const unasked = level.questions.filter((question) => question.reveals && !brief.asked.includes(question.id));
  const at = open && run.seconds[Math.min(Math.ceil(open.at) + 2, run.seconds.length) - 1];

  const levelMap: Move = { icon: 'levels', name: 'Levels', onClick: () => onGo('map') };
  const improve: Move = { icon: 'retry', name: 'Play again', onClick: onAgain };
  const moves = {
    main: passed
      ? onNext
        ? { name: 'Next level', onClick: onNext }
        : { ...levelMap, name: 'Choose next level' }
      : { ...improve, name: 'Fix it and try again' },
    others: [
      ...(passed ? [improve] : []),
      ...(passed && !onNext ? [] : [levelMap]),
      ...(canSurprise ? [{ icon: 'shuffle', name: 'Surprise run', onClick: onReplay } as const] : []),
      { icon: 'scenarios', name: 'Scenarios', onClick: () => onGo('scenarios') },
      { icon: 'home', name: 'Main menu', onClick: () => onGo('title') },
    ] satisfies Move[],
  };

  // Neighbouring broken seconds are drawn as one stretch.
  const broken: { from: number; to: number }[] = [];
  run.seconds.forEach((second, index) => {
    if (second.breaches.length === 0) return;
    const last = broken.at(-1);
    if (last?.to === index) last.to = index + 1;
    else broken.push({ from: index, to: index + 1 });
  });

  const group = (title: string, lines: Score['lines']) => (
    <section className="panel">
      <h2>{title}</h2>
      {lines.length === 0 && <p className="muted">Nothing.</p>}
      <ul className="lines">
        {lines.map((line) => (
          <li key={line.text}>
            <span>{line.text}</span>
            {line.points === 0 ? (
              <span className="muted zero">0 of {POINTS}</span>
            ) : (
              <strong className={line.points > 0 ? 'gain' : 'loss'}>
                {line.points > 0 ? '+' : '−'}
                {Math.abs(line.points)}
              </strong>
            )}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="debrief-screen">
      <Backdrop mood="calm" />
      <TopBar stage="Debrief" onGo={onGo} />
      <main className="debrief">
        <header>
          <div>
            <Stars count={score.stars} />
            <h1>
              {score.total < 0 ? `−${-score.total}` : score.total} <small>of {maxScore(level)}</small>
            </h1>
            <p>{summary(score, starLevels(level))}</p>
          </div>
          <Moves {...moves} quiet={!passed && !explained} />
        </header>

        <section className="panel wide lesson">
          <h2>What to learn from this run</h2>
          {!brief.skipped && (
            <p>
              {brief.risks.length > 0 ? `You foresaw ${foreseen} of the ${real.length} problems.` : 'You did not name any risks before you built.'}
            </p>
          )}
          {unasked.length > 0 && <p>You never asked: “{unasked.map((question) => question.text).join('” or “')}”</p>}
          {explained || passed ? (
            <>
              <p>
                <strong>{lesson.missed}</strong> {lesson.explanation}
              </p>
              <p className="interview">
                <small>An interviewer would ask</small>
                {lesson.interview}
              </p>
            </>
          ) : (
            <>
              <p>Do you want to find the cause yourself first? Your run and your points below have the clues.</p>
              <button type="button" className="primary" onClick={() => setExplained(true)}>
                Show me the cause
              </button>
            </>
          )}
        </section>

        <section className="panel wide">
          <h2>Your run</h2>
          <div className="run-line">
            {broken.map(({ from, to }) => (
              <span key={from} className="broken" style={{ left: `${(from / duration) * 100}%`, width: `${((to - from) / duration) * 100}%` }} />
            ))}
            {run.moments.map((moment) => (
              <button
                key={moment.kind}
                type="button"
                style={{ left: `${(moment.at / duration) * 100}%` }}
                aria-label={`${timeOf(moment.at)} ${level.problems[moment.kind]}`}
                aria-pressed={open?.kind === moment.kind}
                onClick={() => setOpen(moment)}
              >
                <StatusMark status={outcomeStatus[moment.outcome]} />
              </button>
            ))}
          </div>
          <p className="run-scale muted">
            <span>{timeOf(0)}</span>
            <span>{broken.length > 0 ? 'Red stretches had a broken target. ' : ''}{touch ? 'Tap' : 'Click'} a mark to see what happened.</span>
            <span>{timeOf(duration)}</span>
          </p>
          {open && at && (
            <p role="status">
              <strong>
                {timeOf(open.at)} {level.problems[open.kind]}.
              </strong>{' '}
              {outcomeText[open.outcome]} {level.describe(at.metrics)}
            </p>
          )}
        </section>

        {group(
          'What earned points',
          score.lines.filter((line) => line.points > 0),
        )}
        {group(
          'What you missed',
          score.lines.filter((line) => line.points <= 0),
        )}

        <section className="panel">
          <h2>Your attempts</h2>
          <table className="attempts">
            <thead>
              <tr>
                <th>Run</th>
                <th>Score</th>
                <th>Cost per hour</th>
                <th>Slowest second</th>
              </tr>
            </thead>
            <tbody>
              {attempts
                .slice(-5)
                .reverse()
                .map((attempt, index) => (
                  <tr key={attempts.length - index}>
                    <td>
                      {runName(attempt.code)}
                      {index === 0 && ' (this run)'}
                    </td>
                    <td>{attempt.score}</td>
                    <td>${attempt.cost.toFixed(2)}</td>
                    <td>{attempt.slowestMs.toLocaleString('en')} ms</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="muted">
            {passed ? '“Play again”' : '“Fix it and try again”'} repeats {code === FIRST_RUN ? 'the standard run' : `run ${code}`} exactly.
            {canSurprise && ' “Surprise run” changes the order and timing.'}
          </p>
        </section>
      </main>
    </div>
  );
}
