import { Icon } from './Icon';

export interface Move {
  icon: 'retry' | 'shuffle' | 'levels' | 'scenarios' | 'home';
  name: string;
  onClick: () => void;
}

interface Props {
  main: { name: string; onClick: () => void };
  others: Move[];
  disabled?: boolean;
}

/** What the player can do after a level: one big button, and a row of round ones. */
export function Moves({ main, others, disabled }: Props) {
  return (
    <nav className="moves" aria-label="What next">
      <button type="button" className="primary main-move" disabled={disabled} onClick={main.onClick}>
        {main.name}
      </button>
      <div>
        {others.map(({ icon, name, onClick }) => (
          <button key={name} type="button" className="round-move" disabled={disabled} onClick={onClick}>
            <span>
              <Icon name={icon} size={22} />
            </span>
            {name}
          </button>
        ))}
      </div>
    </nav>
  );
}
