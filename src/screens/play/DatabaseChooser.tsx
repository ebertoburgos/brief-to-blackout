import { useState } from 'react';
import { databaseTypes, type DatabaseType } from '../../components/catalog';
import { Dialog } from '../../components/Dialog';

interface Props {
  current: DatabaseType | null;
  running: boolean;
  /** Support searches are only described if the player asked about them. */
  knowsSearch: boolean;
  onChoose: (type: DatabaseType) => void;
  onClose: () => void;
}

export function DatabaseChooser({ current, running, knowsSearch, onChoose, onClose }: Props) {
  const [picked, setPicked] = useState(current);

  return (
    <Dialog title="Choose a database for accounts and watch history" className="chooser" onClose={onClose}>
      <div className="chooser-body">
        <section>
          <h3>What this data has to do</h3>
          <dl>
            <dt>Writes</dt>
            <dd>Save where each viewer stopped, a few times a second</dd>
            <dt>Reads</dt>
            <dd>Load one account when someone opens a page</dd>
            <dt>Searches</dt>
            <dd>{knowsSearch ? 'Support looks up accounts by email, plan or last payment' : 'You did not ask who else uses the data'}</dd>
            <dt>Amount</dt>
            <dd>About 4 GB today</dd>
          </dl>
        </section>
        {(Object.keys(databaseTypes) as DatabaseType[]).map((type) => {
          const info = databaseTypes[type];
          return (
            <button key={type} type="button" className="option" aria-pressed={picked === type} onClick={() => setPicked(type)}>
              <strong>{info.name}</strong>
              <span className="good">Good at</span>
              {info.goodAt}
              <span className="struggles">Struggles with</span>
              {info.strugglesWith}
              <small>${info.price.S.toFixed(2)} per hour, size S</small>
            </button>
          );
        })}
      </div>
      <footer>
        <p className="muted">
          {running ? 'Moving to another type takes 60 seconds.' : 'You can pick any of them. The run shows whether it copes.'}
        </p>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!picked} onClick={() => picked && onChoose(picked)}>
          Use this database
        </button>
      </footer>
    </Dialog>
  );
}
