import { Backdrop } from '../../ui/Backdrop';
import { Icon } from '../../ui/Icon';
import { Path } from '../../ui/Path';
import { firstPlayable, scenarios } from '../../scenarios';
import type { Scenario } from '../../scenarios/format';
import type { Progress } from '../../storage/progress';
import { standing } from './standing';
import './scenarios.css';

interface Props {
  progress: Progress;
  onChoose: (scenario: Scenario) => void;
  onLeave: () => void;
}

function Standing({ progress, scenario }: { progress: Progress; scenario: Scenario }) {
  const { levels, difficulty, played, passed, stars, next } = standing(progress, scenario);
  const missing = levels * 3 - stars;
  return (
    <>
      <span className="offer">
        <strong>{levels === 1 ? '1 level' : `${levels} levels`}</strong>
        <span className="muted">{difficulty}</span>
      </span>
      {played ? (
        <span className="standing">
          <span className="bar" aria-hidden="true">
            <span style={{ width: `${(passed / levels) * 100}%` }} />
          </span>
          <span className="offer">
            <span>
              {passed} of {levels} passed
            </span>
            <span>
              {stars} of {levels * 3} stars
            </span>
          </span>
          <span className="muted">
            {next
              ? `Next: level ${next.number}, ${next.name}`
              : missing > 0
                ? `Still to earn: ${missing} ${missing === 1 ? 'star' : 'stars'}`
                : 'Every star earned'}
          </span>
        </span>
      ) : (
        <span className="muted">Not played yet</span>
      )}
    </>
  );
}

export function Scenarios({ progress, onChoose, onLeave }: Props) {
  return (
    <main className="scenarios">
      <Backdrop />
      <Path steps={[{ name: 'Main menu', onClick: onLeave }]} current="Scenarios" />
      <h1>Who do you want to work for?</h1>
      <p className="muted">Each client needs a different kind of system. Choose one to see its levels.</p>
      <ul>
        {scenarios.map((scenario) => {
          const { id, icon, name, need, challenge } = scenario;
          const playable = firstPlayable(scenario) !== undefined;
          const card = (
            <>
              <span className="picture">
                <Icon name={icon} size={56} />
              </span>
              <strong className="name">{name}</strong>
              <span>{need}</span>
              <span className="muted">{challenge}</span>
              {playable ? (
                <span className="card-end">
                  <Standing progress={progress} scenario={scenario} />
                  <span className="choose">See the levels</span>
                </span>
              ) : (
                <span className="card-end muted">Coming later</span>
              )}
            </>
          );
          return (
            <li key={id}>
              {playable ? (
                <button type="button" className="card" onClick={() => onChoose(scenario)}>
                  {card}
                </button>
              ) : (
                <div className="card later">{card}</div>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
