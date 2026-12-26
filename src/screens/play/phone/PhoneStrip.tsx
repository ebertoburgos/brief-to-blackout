import type { Reading } from '../../../engine/signal';
import { Icon, StatusMark } from '../../../ui/Icon';

interface Props {
  /** What to do now, while building. */
  step?: string;
  /** What monitoring says about each target, during a run. */
  readings: Reading[];
  cost: number;
  budget: number;
  /** Shows the mission, with every step and target. */
  onOpen: () => void;
}

function Standing({ readings }: { readings: Reading[] }) {
  const broken = readings.filter(({ status }) => status === 'bad').length;
  const seen = readings.filter(({ status }) => status !== 'unknown').length;
  if (seen === 0)
    return (
      <>
        <StatusMark status="unknown" /> You cannot see your targets
      </>
    );
  return broken > 0 ? (
    <>
      <StatusMark status="bad" /> {broken} of {readings.length} targets broken
    </>
  ) : (
    <>
      <StatusMark status="good" /> {seen === readings.length ? 'All targets fine' : `${seen} of ${readings.length} targets seen, and fine`}
    </>
  );
}

/** One line that keeps the next step, or the state of the targets, in view on a phone, together with the cost. */
export function PhoneStrip({ step, readings, cost, budget, onOpen }: Props) {
  return (
    <button type="button" className="phone-strip" onClick={onOpen}>
      <span className="phone-now">
        {step ? (
          <>
            <Icon name="next" size={18} /> <span>{step}</span>
          </>
        ) : (
          <Standing readings={readings} />
        )}
      </span>
      <span className={cost > budget ? 'phone-cost over-budget' : 'phone-cost'}>
        ${cost.toFixed(2)}
        <small>{cost > budget ? 'over' : 'of'} ${budget.toFixed(2)}/h</small>
      </span>
    </button>
  );
}
