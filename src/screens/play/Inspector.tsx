import {
  app as appSpec,
  componentInfo,
  databaseSpaces,
  databaseTypes,
  signals,
  signalSlots,
  spacePrice,
  type ComponentKind,
  type DatabaseSpace,
  type Signal,
  type Size,
} from '../../components/catalog';
import { Icon } from '../../components/Icon';
import { connected, holdsData, type AppSettings, type Design, type Settings } from '../../design/design';

interface Props {
  design: Design;
  selected: ComponentKind;
  running: boolean;
  estimate: number | null;
  onConfigure: <K extends keyof Settings>(kind: K, change: Partial<Settings[K]>) => void;
  onChooseDatabase: () => void;
  onRemove: (kind: ComponentKind) => void;
}

function Sizes({ value, prices, onChange }: { value: Size; prices: Record<Size, number>; onChange: (size: Size) => void }) {
  return (
    <fieldset className="sizes">
      <legend>Size</legend>
      {(['S', 'M', 'L'] as const).map((size) => (
        <button key={size} type="button" aria-pressed={size === value} onClick={() => onChange(size)}>
          {size}
          <small>${prices[size].toFixed(2)}</small>
        </button>
      ))}
    </fieldset>
  );
}

export function Inspector({ design, selected, running, estimate, onConfigure, onChooseDatabase, onRemove }: Props) {
  const { app, database, monitoring } = design.settings;
  const canUse = { storage: connected(design, 'app', 'storage'), database: connected(design, 'app', 'database') };
  const locked = running && holdsData(design, selected);

  return (
    <section className="panel" aria-label="Settings">
      <h2>
        <Icon name={selected} /> {componentInfo[selected].name}
      </h2>
      <p className="muted">{componentInfo[selected].summary}</p>

      {selected === 'app' && (
        <>
          <Sizes value={app.size} prices={appSpec.price} onChange={(size) => onConfigure('app', { size })} />
          <p className="locked">
            <strong>1 server</strong>
            <small>Running several copies unlocks in level 2</small>
          </p>
          <dl className="facts">
            <dt>Handles</dt>
            <dd>{appSpec.requestsPerSecond[app.size].toLocaleString('en')} requests per second</dd>
            {estimate !== null && (
              <>
                <dt>You expect</dt>
                <dd>{estimate.toLocaleString('en')} per second</dd>
              </>
            )}
            <dt>Network</dt>
            <dd>{appSpec.networkMbps[app.size]} Mbps</dd>
            <dt>Disk</dt>
            <dd>{appSpec.diskGb[app.size]} GB</dd>
          </dl>
          <label>
            Keep videos
            <select
              value={app.videos}
              onChange={(event) => onConfigure('app', { videos: event.target.value as AppSettings['videos'] })}
            >
              <option value="disk">On this server’s disk</option>
              {canUse.storage && <option value="storage">In file storage</option>}
              {canUse.database && <option value="database">In the database</option>}
            </select>
          </label>
          <label>
            Keep accounts and history
            <select
              value={app.accounts}
              onChange={(event) => onConfigure('app', { accounts: event.target.value as AppSettings['accounts'] })}
            >
              <option value="disk">On this server’s disk</option>
              {canUse.database && <option value="database">In the database</option>}
            </select>
          </label>
        </>
      )}

      {selected === 'database' && (
        <>
          <p>
            Type: <strong>{database.type ? databaseTypes[database.type].name : 'Not chosen'}</strong>{' '}
            <button type="button" className="link" onClick={onChooseDatabase}>
              {database.type ? 'Change' : 'Choose'}
            </button>
          </p>
          {database.type && (
            <Sizes
              value={database.size}
              prices={databaseTypes[database.type].price}
              onChange={(size) => onConfigure('database', { size })}
            />
          )}
          <label>
            Space
            <select
              value={database.space}
              onChange={(event) => onConfigure('database', { space: Number(event.target.value) as DatabaseSpace })}
            >
              {databaseSpaces.map((space) => (
                <option key={space} value={space}>
                  {space} GB{spacePrice[space] > 0 && `, $${spacePrice[space].toFixed(2)} more per hour`}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">Accounts and history use about 4 GB today.</p>
        </>
      )}

      {selected === 'monitoring' && (
        <fieldset className="signals">
          <legend>
            Watch {monitoring.signals.length} of {signalSlots}
          </legend>
          {(Object.keys(signals) as Signal[]).map((signal) => {
            const on = monitoring.signals.includes(signal);
            return (
              <label key={signal}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && monitoring.signals.length === signalSlots}
                  onChange={() =>
                    onConfigure('monitoring', {
                      signals: on ? monitoring.signals.filter((other) => other !== signal) : [...monitoring.signals, signal],
                    })
                  }
                />
                {signals[signal].name}
              </label>
            );
          })}
          <p className="muted">These become your dashboard when you press Run. Anything you leave out stays dark.</p>
        </fieldset>
      )}

      {selected !== 'viewers' && (
        <button type="button" className="link danger" disabled={locked} onClick={() => onRemove(selected)}>
          Remove
        </button>
      )}
      {locked && <p className="muted">It holds data. Move the data before removing it.</p>}
    </section>
  );
}
