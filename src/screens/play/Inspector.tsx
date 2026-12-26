import type { Choice, Connection, Field, Kit, Settings, Way } from '../../engine/component';
import { nameOf, typeOf, type Design } from '../../engine/design';
import { gaps, isUsed, takesNoLines } from '../../engine/wiring';
import { Icon, StatusMark } from '../../ui/Icon';

interface Props {
  kit: Kit;
  design: Design;
  /** The id of the part whose settings are shown. */
  selected: string;
  running: boolean;
  estimate: number | null;
  onConfigure: (id: string, change: Settings) => void;
  /** Opens the dialog that compares the choices of a field. */
  onCompare: () => void;
  onDisconnect: (from: string, to: string) => void;
  onRemove: (id: string) => void;
  /** Starts a line from this component, for players who cannot easily pull one from its dot. */
  onLink?: () => void;
}

const comesFirst = ({ type }: Field) => type === 'compare' || type === 'buttons';

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** The settings of one component. Everything here is drawn from the description of its type. */
export function Inspector({ kit, design, selected, running, estimate, onConfigure, onCompare, onDisconnect, onRemove, onLink }: Props) {
  const type = typeOf(kit, design, selected);
  const { kind, settings } = design.parts[selected];
  const locked = running && Boolean(kit.holdsData?.(design, selected));
  const fields = type.fields.filter((field) => field.shown?.(settings) ?? true);
  const facts = type.facts?.(settings, estimate);
  const lines = design.connections.filter(({ from, to }) => from === selected || to === selected);
  const missing = gaps(kit, design).filter(({ on }) => on === selected);
  const kindOf = (id: string) => design.parts[id].kind;
  const leadsTo = (way: Way) => (line: Connection) => way.from === kindOf(line.from) && way.to === kindOf(line.to);
  const purpose = (line: Connection) => kit.ways?.find((way) => leadsTo(way)(line))?.carries ?? '';
  /** The lines that would do something here, and are not drawn yet. */
  const open = (kit.ways ?? []).filter((way) => (way.from === kind || way.to === kind) && !lines.some(leadsTo(way)));
  const change = (key: string, value: Settings[string]) => onConfigure(selected, { [key]: value });

  const control = (field: Field) => {
    const value = settings[field.key];
    switch (field.type) {
      case 'compare':
        return (
          <p key={field.key}>
            {field.label}: <strong>{field.choices.find((choice) => choice.value === value)?.name ?? 'Not chosen'}</strong>{' '}
            <button type="button" className="link" onClick={onCompare}>
              {value === null ? 'Choose' : 'Change'}
            </button>
          </p>
        );
      case 'buttons':
        return (
          <fieldset key={field.key} className="sizes">
            <legend>{field.label}</legend>
            {field.choices(settings).map((choice) => (
              <button key={choice.value} type="button" aria-pressed={choice.value === value} onClick={() => change(field.key, choice.value)}>
                {choice.name}
                {choice.note && <small>{choice.note}</small>}
              </button>
            ))}
          </fieldset>
        );
      case 'select':
        return (
          <Select
            key={field.key}
            label={field.label}
            value={value as Choice['value']}
            choices={field.choices(settings, design, selected)}
            onChange={(next) => change(field.key, next)}
          />
        );
      case 'signals':
        return (
          <Signals
            key={field.key}
            kit={kit}
            label={field.label}
            slots={field.slots}
            watched={value as string[]}
            onChange={(signals) => change(field.key, signals)}
          />
        );
    }
  };

  return (
    <section className="panel inspector" aria-label="Settings">
      <h2>
        <Icon name={type.icon} /> {nameOf(kit, design, selected)}
      </h2>
      <p className="muted">{type.summary}</p>
      {missing.map(({ text }) => (
        <p key={text} className="missing">
          <StatusMark status="warning" /> <span>{text}</span>
        </p>
      ))}
      {onLink && !takesNoLines(kit, design, selected) && (
        <button type="button" className={missing.length > 0 ? 'primary link-button' : 'link-button'} onClick={onLink}>
          Connect to another component
        </button>
      )}
      {fields.filter(comesFirst).map(control)}
      {type.locked && (
        <p className="locked">
          <strong>{type.locked.name}</strong>
          <small>{type.locked.note}</small>
        </p>
      )}
      {facts && (
        <dl className="facts">
          {facts.map(({ name, value }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {fields.filter((field) => !comesFirst(field)).map(control)}
      {type.note && <p className="muted">{type.note}</p>}
      {takesNoLines(kit, design, selected) && <p className="muted">It needs no lines. {type.alone}</p>}
      {(lines.length > 0 || open.length > 0) && (
        <div className="lines">
          <h3>Lines</h3>
          <ul>
            {lines.map((line) => {
              const end = line.from === selected ? `To ${nameOf(kit, design, line.to)}` : `From ${nameOf(kit, design, line.from)}`;
              return (
                <li key={`${line.from}-${line.to}`}>
                  <span>
                    {end}
                    <small>{isUsed(kit, design, line) ? capital(purpose(line)) : 'Does nothing in this level'}</small>
                  </span>
                  <button type="button" className="link" aria-label={`Remove the line: ${end}`} onClick={() => onDisconnect(line.from, line.to)}>
                    Remove line
                  </button>
                </li>
              );
            })}
            {open.map((way) => (
              <li key={`${way.from}-${way.to}`} className="open">
                <span>
                  {way.from === kind ? `Can go to ${kit.components[way.to].name}` : `Can come from ${kit.components[way.from].name}`}
                  <small>{capital(way.carries)}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!type.fixed && (
        <button type="button" className="link danger" disabled={locked} onClick={() => onRemove(selected)}>
          Remove {type.name.toLowerCase()}
        </button>
      )}
      {locked && <p className="muted">The running system uses it. Remove its lines first if you no longer need it.</p>}
    </section>
  );
}

interface SelectProps {
  label: string;
  value: Choice['value'];
  choices: Choice[];
  onChange: (value: Choice['value']) => void;
}

function Select({ label, value, choices, onChange }: SelectProps) {
  return (
    <label>
      {label}
      {/* A select only knows texts, so the choice is looked up to get a number back. */}
      <select value={value} onChange={(event) => onChange(choices.find((choice) => String(choice.value) === event.target.value)!.value)}>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.name}
          </option>
        ))}
      </select>
    </label>
  );
}

interface SignalsProps {
  kit: Kit;
  label: string;
  slots: number;
  watched: string[];
  onChange: (signals: string[]) => void;
}

function Signals({ kit, label, slots, watched, onChange }: SignalsProps) {
  return (
    <fieldset className="signals">
      <legend>
        {label} {watched.length} of {slots}
      </legend>
      {Object.entries(kit.signals).map(([id, signal]) => {
        const on = watched.includes(id);
        return (
          <label key={id}>
            <input
              type="checkbox"
              checked={on}
              disabled={!on && watched.length === slots}
              onChange={() => onChange(on ? watched.filter((other) => other !== id) : [...watched, id])}
            />
            {signal.name}
          </label>
        );
      })}
      <p className="muted">These become your dashboard when you press Run. Anything you leave out stays dark.</p>
    </fieldset>
  );
}
