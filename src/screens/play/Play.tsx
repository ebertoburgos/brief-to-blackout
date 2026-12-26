import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Settings } from '../../engine/component';
import {
  canPlace,
  configure,
  connect,
  connected,
  disconnect,
  freeSpot,
  has,
  hourlyCost,
  move,
  nameOf,
  nextId,
  place,
  remove,
  typeOf,
  type Design,
  type Position,
} from '../../engine/design';
import type { Level } from '../../engine/level';
import { checkDesign, gaps, refusal } from '../../engine/wiring';
import { TICKS_PER_SECOND, type Run } from '../../engine/run';
import { Canvas } from '../../ui/canvas/Canvas';
import { Backdrop } from '../../ui/Backdrop';
import { useNarrow, useTouch } from '../../ui/device';
import { Icon, StatusMark } from '../../ui/Icon';
import { BriefDialog } from '../BriefDialog';
import { Targets } from '../Targets';
import { Dashboard } from './Dashboard';
import type { Place } from '../GameMenu';
import { useOpenLevel } from '../open-level';
import { saveDraft } from '../../storage/draft';
import { TopBar } from '../TopBar';
import { knownTargets, type Brief } from '../understand/Understand';
import { CompareDialog } from './CompareDialog';
import { Inspector } from './Inspector';
import { readTarget, viewDesign, visibleEffects } from './readings';
import { PhoneStrip } from './phone/PhoneStrip';
import { PhoneTabs, type Panel } from './phone/PhoneTabs';
import { ToDo } from './ToDo';
import { useClock, Complaints, EffectCard, NoticeCard, PausedCard, ProblemCard } from './RunPanel';
import { Tray } from './Tray';
import './play.css';
import './phone/phone.css';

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

/** Returns what is new for the player since the last call, so a run can pause once for each thing. */
function firstNews(level: Level, run: Run, announced: Set<string>): string | null {
  const seen: [string, string][] = [
    ...run.problems.map((problem): [string, string] => [problem.kind, `${problem.title}.`]),
    ...visibleEffects(level, run).map((effect): [string, string] => [effect.target, `${effect.title}.`]),
  ];
  // Complaints are only news when monitoring did not show the trouble first.
  const heard = run.complaints.map((complaint): [string, string] => [complaint.kind, `A ${level.users.one} complained.`]);
  const news = (seen.length > 0 ? seen : heard).filter(([key]) => !announced.has(key));
  for (const [key] of news) announced.add(key);
  return news[0]?.[1] ?? null;
}

export interface FinishedRun {
  run: Run;
  firstDesign: Design;
  hints: number;
  /** The kinds of component whose settings the player has looked at. */
  opened: string[];
}

interface Props {
  startDesign: Design;
  brief: Brief;
  code: string;
  /** Hints that were used before the page was reloaded. */
  usedHints: string[];
  /** The kinds of component whose settings the player looked at before. */
  seen: string[];
  /** Something to know about the design that the level opens with. */
  notice?: string;
  showGuide: boolean;
  pauseOnProblem: boolean;
  onGuideDone: () => void;
  onFinish: (run: FinishedRun) => void;
  leaveRequests: number;
  onGo: (place: Place) => void;
  onRestart: () => void;
}

export function Play({ startDesign, brief, code, usedHints, seen, notice, showGuide, pauseOnProblem, onGuideDone, onFinish, leaveRequests, onGo, onRestart }: Props) {
  const { scenario, info, level } = useOpenLevel();
  const timeOf = useClock();
  const { kit } = level;
  const [{ past, now: design, future }, dispatch] = useReducer(history, { past: [], now: startDesign, future: [] });
  const [run, setRun] = useState<Run | null>(null);
  const [firstDesign, setFirstDesign] = useState(startDesign);
  const [paused, setPaused] = useState(false);
  const [pauseReason, setPauseReason] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [readingBrief, setReadingBrief] = useState(false);
  const announced = useRef(new Set<string>());
  const [speed, setSpeed] = useState(1);
  const [frame, redraw] = useReducer((count: number) => count + 1, 0);
  const [selected, setSelected] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const narrow = useNarrow();
  const touch = useTouch();
  /** What a phone shows below the board. A wide window shows everything at once and ignores it. */
  const [panel, setPanel] = useState<Panel | null>('add');
  /** The part that the next tap on the board connects. */
  const [linking, setLinking] = useState<string | null>(null);
  /** The part whose types are compared in a dialog. */
  const [comparing, setComparing] = useState<string | null>(null);
  /** The kinds of component whose settings the player has looked at. */
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(seen));
  const [hints, setHints] = useState(usedHints);
  const [hintOpen, setHintOpen] = useState(false);
  /** Why the last line could not be drawn. */
  const [refused, setRefused] = useState<string | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(notice !== undefined);
  const running = run !== null;

  const change = (to: Design) => {
    setRefused(null);
    if (to === design) return;
    dispatch({ type: 'change', to });
    run?.request(to);
  };
  const { parts } = design;
  const select = useCallback(
    (id: string | null) => {
      setSelected(id);
      setPanel(id ? 'settings' : running ? null : 'add');
      const kind = id && parts[id]?.kind;
      if (kind) setOpened((kinds) => (kinds.has(kind) ? kinds : new Set([...kinds, kind])));
    },
    [parts, running],
  );
  const add = (kind: string, position: Position) => {
    setArmed(null);
    if (!canPlace(kit, design, kind)) return;
    const id = nextId(design, kind);
    const { fields, staysClosed } = kit.components[kind];
    change(place(kit, design, kind, position));
    // On a phone the settings would cover the tray, just when the player wants to add the next component.
    if (!staysClosed && !narrow) setSelected(id);
    if (fields.some((field) => field.type === 'compare')) setComparing(id);
  };
  const canRemove = (id: string) => !typeOf(kit, design, id).fixed && !(running && kit.holdsData?.(design, id));
  const removePart = (id: string) => {
    if (!canRemove(id)) return;
    setComparing(null);
    change(remove(kit, design, id));
    select(null);
  };
  const startLine = (id: string) => {
    setRefused(null);
    setPanel(null);
    setLinking(id);
  };
  const stopLine = () => {
    setLinking(null);
    select(null);
  };
  const drawLine = (from: string, to: string) => {
    const reason = refusal(kit, design, from, to);
    const already = connected(design, from, to) || connected(design, to, from);
    change(connect(kit, design, from, to));
    setRefused(reason ?? (linking && already ? 'These two are connected already.' : null));
    // After a refusal the player can tap another component right away.
    if (linking && !reason && !already) stopLine();
  };
  const setUp = (id: string, settings: Settings) => change(configure(design, id, settings));

  useEffect(() => saveDraft({ scenario: scenario.id, level: info.id, code, brief, design, hints, opened: [...opened] }), [scenario, info, code, brief, design, hints, opened]);

  // The run advances by whole steps, so a slow computer changes how smooth it looks but never the result.
  const finish = useRef(onFinish);
  finish.current = onFinish;
  useEffect(() => {
    if (!run || paused || menuOpen || comparing) return;
    let previous = performance.now();
    let owed = 0;
    let request = 0;
    const loop = (time: number) => {
      // A hidden tab stops this loop. The cap keeps the run from jumping ahead when the player returns.
      owed += (Math.min(time - previous, 250) / 1000) * speed * TICKS_PER_SECOND;
      previous = time;
      const steps = Math.floor(owed);
      owed -= steps;
      for (let step = 0; step < steps; step++) {
        run.step();
        const news = pauseOnProblem && firstNews(level, run, announced.current);
        if (news) {
          setPauseReason(news);
          setPaused(true);
          redraw();
          return;
        }
      }
      if (steps > 0) redraw();
      if (run.finished) finish.current({ run, firstDesign, hints: hints.length, opened: [...opened] });
      else request = requestAnimationFrame(loop);
    };
    request = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(request);
  }, [level, run, paused, menuOpen, comparing, speed, firstDesign, hints.length, opened, pauseOnProblem]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('input, select, button, dialog')) return;
      if (event.key === 'Escape') {
        setArmed(null);
        setLinking(null);
      }
      if (event.key === ' ' && running) {
        event.preventDefault();
        setPauseReason(null);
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

  const guide = touch ? level.guide.map((step) => ({ ...step, text: step.touch ?? step.text })) : level.guide;
  const tip = showGuide && !running ? guide.find((step) => !step.done(design, opened)) : undefined;
  const steps = level.toDo.map((step) => ({ ...step, text: (touch && step.touch) || step.text, finished: step.done(design, opened) }));
  const current = tip ?? steps.find((step) => !step.finished);
  const pointAt = running ? undefined : current?.on;
  /** The last step is pressing Run, so it is never done before a run. */
  const openSteps = steps.slice(0, -1).filter((step) => !step.finished).length;
  // A level without tips leaves them on for the levels that have some.
  const guideFinished = showGuide && !running && level.guide.length > 0 && !tip;
  useEffect(() => {
    if (guideFinished) onGuideDone();
  }, [guideFinished, onGuideDone]);

  // `frame` changes whenever the run has moved on.
  const views = useMemo(() => viewDesign(level, design, run), [level, design, run, frame]);
  const check = checkDesign(kit, design);
  const missing = gaps(kit, design);
  const cost = hourlyCost(kit, design);
  const problems = run?.problems ?? [];
  const notices = run?.notices ?? [];
  const watched = Object.keys(kit.signals).filter((signal) => run?.watching(signal));
  const effects = run ? visibleEffects(level, run) : [];
  /** The part that watches signals, and how many it can watch. */
  const watcher = Object.keys(parts).find((id) => Array.isArray(parts[id].settings.signals));
  const chosen = watcher ? (parts[watcher].settings.signals as string[]) : [];
  const slots = Object.values(kit.components)
    .flatMap((type) => type.fields)
    .reduce((most, field) => (field.type === 'signals' ? field.slots : most), 0);
  const compared = comparing && has(design, comparing) ? typeOf(kit, design, comparing).fields.find((field) => field.type === 'compare') : undefined;
  const blind = running && watched.length === 0;
  const monitoring = Object.keys(kit.components).find((kind) => kit.components[kind].fields.some((field) => field.type === 'signals'));
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!pauseReason) return;
    // The reason for the pause is at the top.
    side.current?.scrollTo({ top: 0 });
    setPanel('problems');
    setLinking(null);
  }, [pauseReason]);
  const goOn = () => {
    setPauseReason(null);
    setPaused(false);
    setPanel(null);
  };
  const shownNotices = notices.filter((notice) => notice.excused || !blind);
  const troubles = problems.length + shownNotices.length + (problems.length === 0 && notices.length === 0 && effects.length > 0 ? 1 : 0);
  const complaining = run?.complaints.filter((complaint) => complaint.solvedAt === null).length ?? 0;
  const ready = check.fine && openSteps === 0;

  const start = () => {
    setFirstDesign(design);
    setSelected(null);
    setArmed(null);
    setNoticeOpen(false);
    setLinking(null);
    setPanel(null);
    setRun(level.createRun(design, level.plan(code)));
  };
  const act = (action: string) => {
    run?.act(action);
    redraw();
  };
  const takeHint = () => {
    const hint = level.hint(design, run);
    setHintOpen(true);
    if (hints.at(-1) !== hint) setHints([...hints, hint]);
  };

  return (
    <div
      className="screen play"
      data-panel={panel ?? undefined}
      onClick={({ detail }) => {
        // After a click with a pointer, Space belongs to the run again, and not to the button that was clicked.
        if (running && detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      }}
    >
      <Backdrop mood="calm" />
      <TopBar stage={running ? 'Run' : 'Build'} onGo={onGo} onRestart={onRestart} onMenu={setMenuOpen} leaveRequests={leaveRequests}>
        <button type="button" onClick={takeHint}>
          {hints.length === 0 ? 'Free hint' : 'Hint −25'}
        </button>
        <span className={cost > level.budget ? 'cost over-budget' : 'cost'}>
          ${cost.toFixed(2)} of ${level.budget.toFixed(2)} per hour
          {cost > level.budget && ', over budget'}
        </span>
        {!running && (
          <button type="button" className={ready ? 'primary run' : 'run'} disabled={check.blocking} title={check.text} onClick={start}>
            Run
          </button>
        )}
      </TopBar>

      {narrow && (
        <PhoneStrip
          step={running ? undefined : current?.text}
          readings={run ? level.targets.filter(({ id }) => knownTargets(level, brief).includes(id)).map((target) => readTarget(run, target)) : []}
          cost={cost}
          budget={level.budget}
          onOpen={() => setPanel(panel === 'mission' ? null : 'mission')}
        />
      )}
      <Targets
        known={knownTargets(level, brief)}
        estimate={brief.estimate}
        read={run ? (target) => readTarget(run, target) : undefined}
        onOpenBrief={() => {
          if (running) setPaused(true);
          setReadingBrief(true);
        }}
      >
        {!running && <ToDo steps={steps} tip={tip?.text ?? null} onHideTips={onGuideDone} />}
      </Targets>

      <main className="canvas-area">
        <Canvas
          kit={kit}
          design={design}
          views={views}
          running={running}
          paused={paused}
          selected={selected}
          armed={armed}
          linkingFrom={linking}
          pointAt={pointAt}
          onSelect={select}
          onPlace={add}
          onMove={(id, position) => change(move(design, id, position))}
          onConnect={drawLine}
          onDisconnect={(from, to) => change(disconnect(kit, design, from, to))}
          canRemove={canRemove}
          onRemove={removePart}
        />
        {hintOpen && (
          <p className="hint" role="status">
            Hint: {hints.at(-1)}{' '}
            <button type="button" className="link" onClick={() => setHintOpen(false)}>
              Hide
            </button>
          </p>
        )}
        <div className="canvas-foot">
          {linking && has(design, linking) && (
            <p className="toast linking" role="status">
              <span>
                Tap what <strong>{nameOf(kit, design, linking)}</strong> connects to.
              </span>
              <button type="button" onClick={stopLine}>
                Cancel
              </button>
            </p>
          )}
          {noticeOpen && (
            <p className="toast" role="status">
              {notice}{' '}
              <button type="button" className="link" onClick={() => setNoticeOpen(false)}>
                OK
              </button>
            </p>
          )}
          {refused && (
            <p className="toast" role="status">
              {refused}{' '}
              <button type="button" className="link" onClick={() => setRefused(null)}>
                OK
              </button>
            </p>
          )}
          {running ? (
            <>
              <Dashboard run={run} watched={watched} slots={slots} onChooseSignals={() => {
                  if (!watcher) return;
                  setSelected(watcher);
                  setPanel('settings');
                }} />
              <div className="timeline">
                <button
                  type="button"
                  className={paused ? 'primary' : ''}
                  aria-label={paused ? 'Continue' : 'Pause'}
                  onClick={() => {
                    setPauseReason(null);
                    setPaused(!paused);
                  }}
                >
                  <Icon name={paused ? 'play' : 'pause'} />
                </button>
                {[1, 2, 3].map((value) => (
                  <button key={value} type="button" aria-pressed={speed === value} onClick={() => setSpeed(value)}>
                    {value}×
                  </button>
                ))}
                <progress value={run.time} max={run.plan.duration} aria-label="Progress of the run" />
                <span className="time">
                  {timeOf(run.time)} {level.clock ? 'until' : 'of'} {timeOf(run.plan.duration)}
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
              {check.fine && openSteps > 0 ? (
                <span>
                  You can run this. {openSteps === 1 ? '1 step is' : `${openSteps} steps are`} still open.
                </span>
              ) : (
                <>
                  <StatusMark status={check.fine ? 'good' : 'warning'} />
                  <span>{check.text}</span>
                </>
              )}
            </div>
          )}
        </div>
      </main>

      <aside className="side" aria-label="Details" ref={side}>
        {paused && pauseReason && (
          <PausedCard
            reason={pauseReason}
            onContinue={goOn}
          />
        )}
        {problems.map((problem) => (
          <ProblemCard
            key={problem.kind}
            problem={problem}
            design={design}
            onAct={act}
            onChange={(fix) => change(fix(design))}
            onSelect={select}
          />
        ))}
        {shownNotices.map((notice) => (
          <NoticeCard key={notice.title} notice={notice} />
        ))}
        {problems.length === 0 && notices.length === 0 && effects.length > 0 && (
            <EffectCard
              design={design}
              gap={missing[0]}
              effects={effects}
              canWatchMore={watcher !== undefined && chosen.length < slots}
              onWatch={(signal) => watcher && setUp(watcher, { signals: [...chosen, signal] })}
              onSelect={select}
            />
          )}
        {selected && has(design, selected) && (
          <Inspector
            kit={kit}
            design={design}
            selected={selected}
            running={running}
            estimate={brief.estimate}
            onConfigure={setUp}
            onCompare={() => setComparing(selected)}
            onDisconnect={(from, to) => change(disconnect(kit, design, from, to))}
            onRemove={removePart}
            onLink={touch ? () => startLine(selected) : undefined}
          />
        )}
        {run && (
          <Complaints
            complaints={run.complaints}
            time={run.time}
            onAddMonitoring={
              blind && monitoring && canPlace(kit, design, monitoring)
                ? () => add(monitoring, freeSpot(design, kit.components[monitoring].spot))
                : undefined
            }
          />
        )}
        {(narrow || !running) && !selected && <p className="muted no-selection">Select a component to see its settings.</p>}
      </aside>

      <Tray touch={touch} kit={kit} design={design} armed={armed} pointAt={pointAt} explain={!running && !tip && Object.values(parts).every(({ kind }) => kit.components[kind].fixed)} onArm={setArmed} onPlaceNow={(kind) => add(kind, freeSpot(design, kit.components[kind].spot))} />

      {narrow && <PhoneTabs panel={panel} running={running} troubles={troubles} complaints={complaining} onShow={setPanel} />}

      {readingBrief && <BriefDialog brief={brief} onClose={() => setReadingBrief(false)} />}
      {comparing && compared?.type === 'compare' && (
        <CompareDialog
          field={compared}
          name={typeOf(kit, design, comparing).name.toLowerCase()}
          current={parts[comparing].settings[compared.key] as string | number | null}
          running={running}
          needs={level.needs(parts[comparing].kind, brief.asked)}
          onChoose={(value) => {
            setUp(comparing, { [compared.key]: value });
            setComparing(null);
          }}
          onClose={() => setComparing(null)}
        />
      )}
    </div>
  );
}
