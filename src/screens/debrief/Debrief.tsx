import { useState } from 'react';
import { StatusMark, type Status } from '../../components/Icon';
import { levelOne } from '../../levels/level-1';
import { edgeCaseNames, MAX_SCORE, starLevels, type Score } from '../../scoring/score';
import type { Moment } from '../../simulation/simulation';
import type { Attempt } from '../../storage/progress';
import type { FinishedRun } from '../play/Play';
import { clock } from '../play/RunPanel';
import type { Place } from '../GameMenu';
import { TopBar } from '../TopBar';
import type { Brief } from '../understand/Understand';
import { mainLesson } from './lessons';
import './debrief.css';

const outcomeStatus: Record<Moment['outcome'], Status> = { handled: 'good', late: 'warning', missed: 'bad' };
const outcomeText: Record<Moment['outcome'], string> = {
  handled: 'You were ready for it.',
  late: 'Viewers noticed before you fixed it.',
  missed: 'It was not fixed in time.',
};

interface Props {
  run: FinishedRun;
  score: Score;
  brief: Brief;
  attempts: Attempt[];
  onAgain: () => void;
  onReplay: () => void;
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

function summary({ total, stars }: Score) {
  if (stars === 3) return 'Passed with all three stars.';
  const missing = starLevels[stars] - total;
  if (stars === 0) return `${missing} more points to pass.`;
  return `Passed. ${missing} more for ${stars === 1 ? 'two' : 'three'} stars.`;
}

export function Debrief({ run, score, brief, attempts, onAgain, onReplay, onGo }: Props) {
  const { simulation, firstDesign } = run;
  const { duration, code } = simulation.scenario;
  const [open, setOpen] = useState<Moment | null>(null);
  const [explained, setExplained] = useState(false);
  const passed = score.stars > 0;
  const lesson = mainLesson(simulation, firstDesign, score);
  const edgeCases = levelOne.risks.filter((risk) => 'edgeCase' in risk);
  const foreseen = edgeCases.filter((risk) => brief.risks.includes(risk.id)).length;
  const unasked = levelOne.questions.filter((question) => 'reveals' in question && !brief.asked.includes(question.id));
  const at = open && simulation.seconds[Math.min(Math.ceil(open.at) + 2, simulation.seconds.length) - 1];

  // Neighbouring broken seconds are drawn as one stretch.
  const broken: { from: number; to: number }[] = [];
  simulation.seconds.forEach((second, index) => {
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
            <strong className={line.points > 0 ? 'gain' : 'loss'}>
              {line.points > 0 ? '+' : line.points < 0 ? '−' : ''}
              {Math.abs(line.points)}
            </strong>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="debrief-screen">
      <TopBar stage="Debrief" onGo={onGo} />
      <main className="debrief">
        <header>
          <h1>
            {score.total < 0 ? `−${-score.total}` : score.total} <small>of {MAX_SCORE}</small>
          </h1>
          <Stars count={score.stars} />
          <p>{summary(score)}</p>
        </header>

        <section className="panel wide">
          <h2>Your run</h2>
          <div className="run-line">
            {broken.map(({ from, to }) => (
              <span
                key={from}
                className="broken"
                style={{ left: `${(from / duration) * 100}%`, width: `${((to - from) / duration) * 100}%` }}
              />
            ))}
            {simulation.moments.map((moment) => (
              <button
                key={moment.kind}
                type="button"
                style={{ left: `${(moment.at / duration) * 100}%` }}
                aria-label={`${clock(moment.at)} ${edgeCaseNames[moment.kind]}`}
                aria-pressed={open?.kind === moment.kind}
                onClick={() => setOpen(moment)}
              >
                <StatusMark status={outcomeStatus[moment.outcome]} />
              </button>
            ))}
          </div>
          <p className="run-scale muted">
            <span>0:00</span>
            <span>{broken.length > 0 ? 'Red stretches had a broken target. ' : ''}Click a mark to see what happened.</span>
            <span>{clock(duration)}</span>
          </p>
          {open && at && (
            <p role="status">
              <strong>
                {clock(open.at)} {edgeCaseNames[open.kind]}.
              </strong>{' '}
              {outcomeText[open.outcome]} Pages took {Math.round(at.metrics.speedMs)} ms and{' '}
              {(at.metrics.errorRate * 100).toFixed(1)}% of requests failed. The server’s network was{' '}
              {Math.round(at.metrics.networkLoad * 100)}% full and storage was{' '}
              {Math.round((at.metrics.spaceUsedGb / at.metrics.spaceGb) * 100)}% full.
            </p>
          )}
        </section>

        {group('What earned points', score.lines.filter((line) => line.points > 0))}
        {group('What cost points', score.lines.filter((line) => line.points <= 0))}

        <section className="panel">
          <h2>What to learn from this run</h2>
          <p>
            {brief.risks.length > 0
              ? `You foresaw ${foreseen} of the ${edgeCases.length} problems.`
              : 'You did not name any risks before you built.'}
          </p>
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
            <p>
              Try to find the cause yourself first, or{' '}
              <button type="button" className="link" onClick={() => setExplained(true)}>
                explain it
              </button>
            </p>
          )}
        </section>

        <section className="panel">
          <h2>Your attempts</h2>
          <table>
            <thead>
              <tr>
                <th>Run code</th>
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
                      {attempt.code}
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
            “Improve this design” repeats run {code} exactly. “Replay with surprises” changes the order and timing. Level 2 is not built yet.
          </p>
        </section>
      </main>

      <nav className="next" aria-label="What next">
        <section>
          <h2>Stay on this level</h2>
          <div>
            <button type="button" className={passed ? '' : 'primary'} onClick={onAgain}>
              Improve this design
            </button>
            <button type="button" onClick={onReplay}>
              Replay with surprises
            </button>
          </div>
        </section>
        <section>
          <h2>Go somewhere else</h2>
          <div>
            <button type="button" className={passed ? 'primary' : ''} onClick={() => onGo('map')}>
              Another level
            </button>
            <button type="button" onClick={() => onGo('scenarios')}>
              Another scenario
            </button>
            <button type="button" onClick={() => onGo('title')}>
              Main menu
            </button>
          </div>
        </section>
      </nav>
    </div>
  );
}
