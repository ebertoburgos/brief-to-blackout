import { useLayoutEffect, useRef } from 'react';
import { Backdrop } from '../../ui/Backdrop';
import { useNarrow } from '../../ui/device';
import { StatusMark } from '../../ui/Icon';
import { Path } from '../../ui/Path';
import { difficultyNames, type LevelInfo, type Scenario } from '../../scenarios/format';
import { attemptsOn, bestAttempt, starsOn, type Progress } from '../../storage/progress';
import { Stars } from '../debrief/Debrief';
import './level-map.css';

/** Column and row of a level. The path runs right, then left, then right again. */
function placeOf(index: number) {
  const row = Math.floor(index / 4);
  const step = index % 4;
  return { column: row % 2 === 1 ? 3 - step : step, row };
}

/** A line through the first levels of the map, where each place is 100 wide and 100 high. */
function trail(count: number) {
  const line = Array.from({ length: count }, (_, index) => {
    const { column, row } = placeOf(index);
    const [x, y] = [column * 100 + 50, row * 100 + 50];
    if (index === 0 || placeOf(index - 1).row === row) return `${index === 0 ? 'M' : 'L'}${x} ${y}`;
    const bend = x === 350 ? 410 : -10;
    return `C${bend} ${y - 100} ${bend} ${y} ${x} ${y}`;
  });
  return line.join('');
}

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
  scenario: Scenario;
  /** The level whose details are shown. */
  selected: LevelInfo;
  /** The first level that is not passed yet. */
  next?: LevelInfo;
  /** The selected level is waiting where the player left it. */
  started: boolean;
  progress: Progress;
  onShow: (level: LevelInfo) => void;
  onPlay: () => void;
  onStartOver: () => void;
  onScenarios: () => void;
  onMenu: () => void;
}

export function LevelMap({ scenario, selected, next, started, progress, onShow, onPlay, onStartOver, onScenarios, onMenu }: Props) {
  const { levels } = scenario;
  const best = bestAttempt(attemptsOn(progress, scenario.id, selected.id));
  const allEarned = starsOn(progress, scenario.id, levels.map((level) => level.id));
  const allStars = levels.length * 3;
  const narrow = useNarrow();
  const shown = useRef<HTMLLIElement>(null);
  // On a phone the details open inside the list, and closing the ones above moves everything up.
  useLayoutEffect(() => {
    if (narrow) shown.current?.scrollIntoView({ block: 'nearest' });
  }, [narrow, selected]);

  const details = (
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
      {selected.load ? (
        <>
          {best && (
            <p className="best">
              Your best score is {best.score < 0 ? `−${-best.score}` : best.score}.
            </p>
          )}
          <button type="button" className="primary" onClick={onPlay}>
            {started ? `Continue level ${selected.number}` : best ? 'Play again' : `Play level ${selected.number}`}
          </button>
          {started && (
            <button type="button" className="start-over" onClick={onStartOver}>
              Start it again
            </button>
          )}
        </>
      ) : (
        <p className="notice">This level is still being built. When it is ready, you can play it without finishing the ones before it.</p>
      )}
    </section>
  );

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
            current={scenario.name}
          />
          <h1>Choose a level</h1>
        </div>
        <div className="total">
          <span>
            <strong>{allEarned}</strong> of {allStars} stars
          </span>
          <progress max={allStars} value={allEarned} aria-label="Stars earned" />
        </div>
      </header>

      <nav aria-label="Levels">
        <svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">
          <path d={trail(levels.length)} />
        </svg>
        <ol>
          {levels.map((level, index) => {
            const { column, row } = placeOf(index);
            const live = level.load !== undefined;
            const stars = starsOn(progress, scenario.id, [level.id]);
            const passed = live && stars > 0;
            const look = !live ? '' : passed ? 'live passed' : level === next ? 'live next' : 'live';
            const tried = attemptsOn(progress, scenario.id, level.id).length > 0;
            return (
              <li key={level.number} ref={level === selected ? shown : undefined} style={{ gridColumn: column + 1, gridRow: row + 1 }}>
                <button
                  type="button"
                  className={look}
                  aria-current={level === selected ? 'true' : undefined}
                  onClick={() => onShow(level)}
                >
                  <span className="node">
                    {level.number}
                    {passed && <StatusMark status="good" />}
                  </span>
                  <strong>{level.name}</strong>
                  <Difficulty level={level.difficulty} />
                  {tried ? <Stars count={stars} /> : level === next ? <small className="up-next">Play this next</small> : !live && <small>Being built</small>}
                </button>
                {narrow && level === selected && details}
              </li>
            );
          })}
        </ol>
      </nav>

      {!narrow && details}
    </main>
  );
}
