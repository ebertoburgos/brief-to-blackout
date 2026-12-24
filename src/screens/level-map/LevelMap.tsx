import { Backdrop } from '../../components/Backdrop';
import { StatusMark } from '../../components/Icon';
import { Path } from '../../components/Path';
import { difficultyNames } from '../../scenarios/format';
import video from '../../scenarios/video-streaming';
import { MAX_SCORE } from '../../scoring/score';
import { bestAttempt, type Attempt } from '../../storage/progress';
import { Stars } from '../debrief/Debrief';
import './level-map.css';

const { levels } = video;

/** Columns and rows of the path. It runs right, then left, then right again. */
const places = levels.map((_, index) => {
  const row = Math.floor(index / 4);
  const step = index % 4;
  return { column: row === 1 ? 3 - step : step, row };
});

function Difficulty({ level }: { level: number }) {
  return (
    <span className="difficulty">
      <span className="bars" aria-hidden="true">
        {difficultyNames.map((name, index) => (
          <i key={name} className={index < level ? 'on' : ''} />
        ))}
      </span>
      {difficultyNames[level - 1]}
    </span>
  );
}

interface Props {
  attempts: Attempt[];
  /** The id of the level whose details are shown. */
  shown: string;
  onShow: (level: string) => void;
  onPlay: () => void;
  onScenarios: () => void;
  onMenu: () => void;
}

export function LevelMap({ attempts, shown, onShow, onPlay, onScenarios, onMenu }: Props) {
  const selected = levels.find((level) => level.id === shown) ?? levels[0];
  const best = bestAttempt(attempts);
  const stars = best?.stars ?? 0;
  const allStars = levels.length * 3;

  return (
    <main className="level-map">
      <Backdrop />
      <header>
        <div>
          <Path
            steps={[
              { name: 'Main menu', onClick: onMenu },
              { name: 'Scenarios', onClick: onScenarios },
            ]}
            current="Video streaming"
          />
          <h1>Choose a level</h1>
        </div>
        <div className="total">
          <span>
            <strong>{stars}</strong> of {allStars} stars
          </span>
          <progress max={allStars} value={stars} aria-label="Stars earned" />
        </div>
      </header>

      <nav aria-label="Levels">
        <svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">
          <path d="M50 50H350C410 50 410 150 350 150H50C-10 150 -10 250 50 250H250" />
        </svg>
        <ol>
          {levels.map((level, index) => {
            const { column, row } = places[index];
            const live = Boolean(level.playable);
            const passed = live && stars > 0;
            return (
              <li key={level.number} style={{ gridColumn: column + 1, gridRow: row + 1 }}>
                <button
                  type="button"
                  className={live ? 'live' : ''}
                  aria-current={level === selected ? 'true' : undefined}
                  onClick={() => onShow(level.id)}
                >
                  <span className="node">
                    {level.number}
                    {passed && <StatusMark status="good" />}
                  </span>
                  <strong>{level.name}</strong>
                  <Difficulty level={level.difficulty} />
                  {live ? <Stars count={stars} /> : <small>Being built</small>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section aria-live="polite">
        <p className="chapter">{selected.chapter}</p>
        <h2>
          Level {selected.number}: {selected.name}
        </h2>
        <Difficulty level={selected.difficulty} />
        <p>{selected.situation}</p>
        <h3>What you will practise</h3>
        <p>{selected.teaches}</p>
        <h3>New components</h3>
        <p>{selected.unlocks.join(', ') || 'None. You get new settings for the components you have.'}</p>
        {selected.playable ? (
          <>
            {best && (
              <p className="best">
                Your best score is {best.score} of {MAX_SCORE}.
              </p>
            )}
            <button type="button" className="primary" onClick={onPlay}>
              {best ? 'Play again' : 'Play level 1'}
            </button>
          </>
        ) : (
          <p className="notice">This level is still being built. When it is ready, you can play it without finishing the ones before it.</p>
        )}
      </section>
    </main>
  );
}
