import { Backdrop } from '../../components/Backdrop';
import { Icon } from '../../components/Icon';
import { Path } from '../../components/Path';
import { isPlayable, scenarios } from '../../scenarios';
import './scenarios.css';

interface Props {
  stars: number;
  onChoose: () => void;
  onLeave: () => void;
}

export function Scenarios({ stars, onChoose, onLeave }: Props) {
  return (
    <main className="scenarios">
      <Backdrop />
      <Path steps={[{ name: 'Main menu', onClick: onLeave }]} current="Scenarios" />
      <h1>Who do you want to work for?</h1>
      <p className="muted">Each client needs a different kind of system. Choose one to see its levels.</p>
      <ul>
        {scenarios.map((scenario) => {
          const { id, icon, name, need, challenge, levels } = scenario;
          const playable = isPlayable(scenario);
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
                    {levels.filter((level) => level.playable).length} of {levels.length} levels ready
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
                <button type="button" className="card" onClick={onChoose}>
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
