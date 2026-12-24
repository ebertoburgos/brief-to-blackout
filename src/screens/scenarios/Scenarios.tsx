import { Backdrop } from '../../ui/Backdrop';
import { Icon } from '../../ui/Icon';
import { Path } from '../../ui/Path';
import { firstPlayable, scenarios } from '../../scenarios';
import type { Scenario } from '../../scenarios/format';
import { starsOn, type Progress } from '../../storage/progress';
import './scenarios.css';

interface Props {
  progress: Progress;
  onChoose: (scenario: Scenario) => void;
  onLeave: () => void;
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
          const { id, icon, name, need, challenge, levels } = scenario;
          const playable = firstPlayable(scenario) !== undefined;
          const stars = starsOn(progress, id, levels.map((level) => level.id));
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
                  <span>
                    {levels.filter((level) => level.load).length} of {levels.length} levels ready
                    <br />
                    {stars} of {levels.length * 3} stars
                  </span>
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
