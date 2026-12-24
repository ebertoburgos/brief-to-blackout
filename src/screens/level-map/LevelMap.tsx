import { useState } from 'react';
import { levels } from '../../levels/levels';
import type { Attempt } from '../../storage/progress';
import { Stars } from '../debrief/Debrief';
import './level-map.css';

export function LevelMap({ attempts, onPlay }: { attempts: Attempt[]; onPlay: () => void }) {
  const [selected, setSelected] = useState(levels[0]);
  const best = attempts.reduce<Attempt | null>((top, attempt) => (top && top.score >= attempt.score ? top : attempt), null);
  const playable = selected.number === 1;

  return (
    <main className="level-map">
      <nav aria-label="Levels">
        <h1>Brief to Blackout</h1>
        <ol>
          {levels.map((level) => (
            <li key={level.number}>
              <button type="button" aria-current={level === selected ? 'true' : undefined} onClick={() => setSelected(level)}>
                <span className="number">{level.number}</span>
                {level.name}
                {level.number === 1 ? best && <Stars count={best.stars} /> : <small>Later</small>}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section aria-live="polite">
        <h2>
          Level {selected.number}: {selected.name}
        </h2>
        <p className="situation">{selected.situation}</p>
        <h3>What it teaches</h3>
        <p>{selected.teaches}</p>
        <h3>New components</h3>
        {selected.unlocks.length > 0 ? (
          <ul>
            {selected.unlocks.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        ) : (
          <p>None. You get new settings for the components you have.</p>
        )}
        {playable ? (
          <>
            {best && <p className="best">Your best score is {best.score} of 800.</p>}
            <button type="button" className="primary" onClick={onPlay}>
              Meet the client
            </button>
          </>
        ) : (
          <p className="notice">This level is not playable yet.</p>
        )}
      </section>
    </main>
  );
}
