import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Canvas } from '../../canvas/Canvas';
import type { ComponentKind, Placeable, Signal } from '../../components/catalog';
import { signals } from '../../components/catalog';
import { Icon, StatusMark } from '../../components/Icon';
import {
  checkWiring,
  configure,
  connect,
  disconnect,
  has,
  holdsData,
  hourlyCost,
  move,
  place,
  remove,
  type Design,
  type Position,
  type Settings,
} from '../../design/design';
import { levelOne } from '../../levels/level-1';
import { levelOneScenario } from '../../simulation/scenario';
import { Simulation, TICKS_PER_SECOND, type Action } from '../../simulation/simulation';
import { Targets } from '../Targets';
import { TopBar } from '../TopBar';
import { knownTargets, type Brief } from '../understand/Understand';
import { DatabaseChooser } from './DatabaseChooser';
import { Guide, guideMessage } from './Guide';
import { nextHint } from './hints';
import { Inspector } from './Inspector';
import { readSignal, readTargets, viewDesign } from './readings';
import { clock, Complaints, ProblemCard } from './RunPanel';
import { Tray } from './Tray';
import './play.css';

interface History {
  past: Design[];
  now: Design;
  future: Design[];
}
type HistoryAction = { type: 'change'; to: Design } | { type: 'undo' } | { type: 'redo' };

function history(state: History, action: HistoryAction): History {
  if (action.type === 'change') {
    if (action.to === state.now) return state;
    return { past: [...state.past.slice(-49), state.now], now: action.to, future: [] };
  }
  if (action.type === 'undo') {
    const previous = state.past.at(-1);
    return previous ? { past: state.past.slice(0, -1), now: previous, future: [state.now, ...state.future] } : state;
  }
  const [next, ...future] = state.future;
  return next ? { past: [...state.past, state.now], now: next, future } : state;
}

export interface FinishedRun {
  simulation: Simulation;
  firstDesign: Design;
  hints: number;
}

interface Props {
  startDesign: Design;
  brief: Brief;
  code: string;
  showGuide: boolean;
  onGuideDone: () => void;
  onFinish: (run: FinishedRun) => void;
  onLeave: () => void;
}

const defaultSpots: Record<Placeable, Position> = {
  app: { x: 220, y: 120 },
  database: { x: 440, y: 200 },
  storage: { x: 440, y: 40 },
  monitoring: { x: 220, y: 280 },
};

export function Play({ startDesign, brief, code, showGuide, onGuideDone, onFinish, onLeave }: Props) {
  const [{ past, now: design, future }, dispatch] = useReducer(history, { past: [], now: startDesign, future: [] });
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [firstDesign, setFirstDesign] = useState(startDesign);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [frame, redraw] = useReducer((count: number) => count + 1, 0);
  const [selected, setSelected] = useState<ComponentKind | null>(null);
  const [armed, setArmed] = useState<Placeable | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [openedServer, setOpenedServer] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);
  const running = simulation !== null;

  const change = (to: Design) => {
    if (to === design) return;
    dispatch({ type: 'change', to });
    simulation?.request(to);
  };
  const select = useCallback((kind: ComponentKind | null) => {
    setSelected(kind);
    if (kind === 'app') setOpenedServer(true);
  }, []);
  const add = (kind: Placeable, position: Position) => {
    setArmed(null);
    if (has(design, kind)) return;
    change(place(design, kind, position));
    if (kind !== 'app') setSelected(kind);
    if (kind === 'database') setChoosing(true);
  };
  const removeComponent = (kind: ComponentKind) => {
    if (running && holdsData(design, kind)) return;
    change(remove(design, kind));
    setSelected(null);
  };
  const setUp = <K extends keyof Settings>(kind: K, settings: Partial<Settings[K]>) => change(configure(design, kind, settings));

  // The simulation advances by whole steps, so a slow computer changes how smooth it looks but never the result.
  const finish = useRef(onFinish);
  finish.current = onFinish;
  useEffect(() => {
    if (!simulation || paused) return;
    let previous = performance.now();
    let owed = 0;
    let request = 0;
    const loop = (time: number) => {
      // A hidden tab stops this loop. The cap keeps the run from jumping ahead when the player returns.
      owed += (Math.min(time - previous, 250) / 1000) * speed * TICKS_PER_SECOND;
      previous = time;
      const steps = Math.floor(owed);
      owed -= steps;
      for (let step = 0; step < steps; step++) simulation.step();
      if (steps > 0) redraw();
      if (simulation.finished) finish.current({ simulation, firstDesign, hints: hints.length });
      else request = requestAnimationFrame(loop);
    };
    request = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(request);
  }, [simulation, paused, speed, firstDesign, hints.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('input, select, button, dialog')) return;
      if (event.key === 'Escape') setArmed(null);
      if (event.key === ' ' && running) {
        event.preventDefault();
        setPaused((value) => !value);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !running) {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running]);

  const message = showGuide && !running ? guideMessage(design, openedServer) : null;
  const guideFinished = showGuide && !running && message === null;
  useEffect(() => {
    if (guideFinished) onGuideDone();
  }, [guideFinished, onGuideDone]);

  // `frame` changes whenever the simulation has moved on.
  const views = useMemo(() => viewDesign(design, simulation), [design, simulation, frame]);
  const check = checkWiring(design);
  const cost = hourlyCost(design);
  const problems = simulation?.problems ?? [];
  const watched = simulation
    ? (Object.keys(signals) as Signal[]).filter((signal) => simulation.watching(signal))
    : design.settings.monitoring.signals;
  const lastComplaint = simulation?.complaints.at(-1);
  const blind = running && watched.length === 0;

  const start = () => {
    setFirstDesign(design);
    setSelected(null);
    setArmed(null);
    setSimulation(new Simulation(design, levelOneScenario(code)));
  };
  const act = (action: Action) => {
    simulation?.act(action);
    redraw();
  };
  const takeHint = () => {
    const hint = nextHint(design);
    setHintOpen(true);
    if (hints.at(-1) !== hint) setHints([...hints, hint]);
  };

  return (
    <div className="screen">
      <TopBar stage={running ? 'Run' : 'Build'} onLeave={onLeave}>
        <button type="button" onClick={takeHint}>
          Hint −25
        </button>
        <span className={cost > levelOne.budget ? 'over-budget' : ''}>
          ${cost.toFixed(2)} of ${levelOne.budget.toFixed(2)} per hour
          {cost > levelOne.budget && ', over budget'}
        </span>
        {!running && (
          <button type="button" className="primary run" disabled={check.blocking} title={check.text} onClick={start}>
            Run
          </button>
        )}
      </TopBar>

      <Targets known={knownTargets(brief)} estimate={brief.estimate} readings={simulation ? readTargets(simulation) : undefined}>
        {running ? (
          <section className="watching" aria-label="Watching">
            <h2>Watching</h2>
            {blind && <p className="nothing">Nothing</p>}
            {watched.map((signal) => {
              const reading = readSignal(signal, simulation.metrics);
              return (
                <p key={signal}>
                  <span>
                    {signals[signal].name}
                    <small>{reading.text}</small>
                  </span>
                  <StatusMark status={reading.status} />
                </p>
              );
            })}
          </section>
        ) : (
          brief.risks.length > 0 && (
            <section className="watching" aria-label="Risks you expect">
              <h2>Risks you expect</h2>
              {levelOne.risks
                .filter((risk) => brief.risks.includes(risk.id))
                .map((risk) => (
                  <p key={risk.id}>{risk.text}</p>
                ))}
            </section>
          )
        )}
      </Targets>

      <main className="canvas-area">
        <Canvas
          design={design}
          views={views}
          running={running}
          paused={paused}
          selected={selected}
          armed={armed}
          onSelect={select}
          onPlace={add}
          onMove={(kind, position) => change(move(design, kind, position))}
          onConnect={(from, to) => change(connect(design, from, to))}
          onDisconnect={(from, to) => change(disconnect(design, from, to))}
          onRemove={removeComponent}
        />
        {message && <Guide message={message} onSkip={onGuideDone} />}
        {hintOpen && (
          <p className="hint" role="status">
            Hint: {hints.at(-1)}{' '}
            <button type="button" className="link" onClick={() => setHintOpen(false)}>
              Hide
            </button>
          </p>
        )}
        <div className="canvas-foot">
          {running ? (
            <>
              {lastComplaint && !blind && simulation.time - lastComplaint.at < 10 && <p className="toast">{lastComplaint.text}</p>}
              <div className="timeline">
                <button type="button" aria-label={paused ? 'Continue' : 'Pause'} onClick={() => setPaused(!paused)}>
                  <Icon name={paused ? 'play' : 'pause'} />
                </button>
                {[1, 2, 3].map((value) => (
                  <button key={value} type="button" aria-pressed={speed === value} onClick={() => setSpeed(value)}>
                    {value}×
                  </button>
                ))}
                <progress value={simulation.time} max={simulation.scenario.duration} aria-label="Progress of the run" />
                <span className="time">
                  {clock(simulation.time)} of {clock(simulation.scenario.duration)}
                </span>
              </div>
            </>
          ) : (
            <div className="build-tools">
              <button type="button" aria-label="Undo" disabled={past.length === 0} onClick={() => dispatch({ type: 'undo' })}>
                <Icon name="undo" />
              </button>
              <button type="button" aria-label="Redo" disabled={future.length === 0} onClick={() => dispatch({ type: 'redo' })}>
                <Icon name="redo" />
              </button>
              <StatusMark status={check.blocking || check.text !== 'Everything is connected' ? 'warning' : 'good'} />
              <span>{check.text}</span>
            </div>
          )}
        </div>
      </main>

      <aside className="side" aria-label="Details">
        {problems.map((problem) => (
          <ProblemCard
            key={problem.kind}
            problem={problem}
            design={design}
            changing={simulation!.pending.map((item) => item.key)}
            canAct={(action) => simulation!.canAct(action)}
            onAct={act}
            onConfigure={setUp}
            onSelect={select}
          />
        ))}
        {selected && has(design, selected) && (
          <Inspector
            design={design}
            selected={selected}
            running={running}
            estimate={brief.estimate}
            onConfigure={setUp}
            onChooseDatabase={() => setChoosing(true)}
            onRemove={removeComponent}
          />
        )}
        {running && (blind || (!selected && problems.length === 0)) && <Complaints complaints={simulation.complaints} />}
        {!running && !selected && <p className="muted">Select a component to see its settings.</p>}
      </aside>

      <Tray design={design} armed={armed} onArm={setArmed} onPlaceNow={(kind) => add(kind, defaultSpots[kind])} />

      {choosing && has(design, 'database') && (
        <DatabaseChooser
          current={design.settings.database.type}
          running={running}
          knowsSearch={brief.asked.includes('records')}
          onChoose={(type) => {
            setUp('database', { type });
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}
