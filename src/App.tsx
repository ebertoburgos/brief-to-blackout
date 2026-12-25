import { useCallback, useEffect, useRef, useState } from 'react';
import { openingDesign } from './engine/carry';
import type { Design } from './engine/design';
import type { Level } from './engine/level';
import { FIRST_RUN, newRunCode } from './engine/plan';
import { scoreRun, type Score } from './engine/score';
import { addressOf, pageTitle, routeFrom, type Route } from './routes';
import { firstPlayable, scenarios } from './scenarios';
import type { LevelInfo, Scenario } from './scenarios/format';
import { Debrief } from './screens/debrief/Debrief';
import { Finale } from './screens/finale/Finale';
import type { Place } from './screens/GameMenu';
import { LevelMap } from './screens/level-map/LevelMap';
import { LoadingLevel } from './screens/LoadingLevel';
import { OpenLevelContext, type OpenLevel } from './screens/open-level';
import { Play, type FinishedRun } from './screens/play/Play';
import { Scenarios } from './screens/scenarios/Scenarios';
import { standing } from './screens/scenarios/standing';
import { nextUp } from './screens/title/next-up';
import { Title } from './screens/title/Title';
import { emptyBrief, Understand, type Brief } from './screens/understand/Understand';
import { clearDraft, hasDraft, lastDraft, loadDraft, saveDraft } from './storage/draft';
import { addAttempt, attemptsOn, changeSettings, clearAttempts, designFrom, loadProgress, starsOn, type Attempt, type Progress, type Settings } from './storage/progress';

type Screen =
  | { name: 'title' }
  | { name: 'scenarios' }
  | { name: 'map'; scenario: Scenario; info: LevelInfo }
  | { name: 'loading'; scenario: Scenario; info: LevelInfo; code: string; failed?: boolean }
  | { name: 'understand'; open: OpenLevel }
  | { name: 'play'; open: OpenLevel; design: Design; code: string; hints?: string[]; opened?: string[]; notice?: string }
  | { name: 'finale'; open: OpenLevel; run: FinishedRun; score: Score; earlier: Attempt[] }
  | { name: 'debrief'; open: OpenLevel; run: FinishedRun; score: Score };

const none: string[] = [];

/** A surprise run skips the client, so the player starts with every answer. */
const fullBrief = (level: Level): Brief => ({
  asked: level.questions.map((question) => question.id),
  estimate: level.estimate.answer,
  risks: [],
  skipped: true,
});

function screenFor(route: Route): Screen {
  if (route.page === 'title' || route.page === 'scenarios') return { name: route.page };
  const scenario = scenarios.find(({ id }) => id === route.scenario)!;
  const info = scenario.levels.find(({ id }) => id === route.level)!;
  return route.page === 'map' ? { name: 'map', scenario, info } : { name: 'loading', scenario, info, code: route.code };
}

function routeOf(screen: Screen): Route {
  if (screen.name === 'title' || screen.name === 'scenarios') return { page: screen.name };
  const { scenario, info } = 'open' in screen ? screen.open : screen;
  const place = { scenario: scenario.id, level: info.id };
  switch (screen.name) {
    case 'map':
      return { page: 'map', ...place };
    case 'understand':
      return { page: 'level', ...place, code: FIRST_RUN };
    case 'loading':
    case 'play':
      return { page: 'level', ...place, code: screen.code };
    case 'finale':
    case 'debrief':
      return { page: 'level', ...place, code: screen.run.run.plan.code };
  }
}

/** Keeps the address bar and the screen the same, so links can be shared and Back works. */
function useAddress(screen: Screen, onOpen: (screen: Screen) => void): number {
  const [leaveRequests, setLeaveRequests] = useState(0);
  const route = routeOf(screen);
  const address = addressOf(route);
  const title = pageTitle(route);
  const lastScreen = useRef<Screen['name'] | null>(null);

  useEffect(() => {
    // Looking at another level on the map is not a step that Back should return to.
    const isStep = lastScreen.current !== null && !(lastScreen.current === 'map' && screen.name === 'map');
    lastScreen.current = screen.name;
    document.title = title;
    if (location.hash !== address) history[isStep ? 'pushState' : 'replaceState'](null, '', address);
  }, [screen.name, address, title]);

  useEffect(() => {
    const onMove = () => {
      if (location.hash === address) return;
      if (screen.name === 'play') {
        history.pushState(null, '', address);
        setLeaveRequests((count) => count + 1);
      } else onOpen(screenFor(routeFrom(location.hash)));
    };
    addEventListener('popstate', onMove);
    return () => removeEventListener('popstate', onMove);
  }, [screen.name, address, onOpen]);

  return leaveRequests;
}

/** The levels that can be replayed without their client, because the player has passed them. */
function passedLevels(progress: Progress): { scenario: Scenario; info: LevelInfo }[] {
  return scenarios.flatMap((scenario) =>
    scenario.levels.filter(({ id, load }) => load && starsOn(progress, scenario.id, [id]) > 0).map((info) => ({ scenario, info })),
  );
}

/** The design a level opens with, which can be the one the player passed the level before with. */
function firstDesignFor({ scenario, info, level }: OpenLevel): { design: Design; notice?: string } {
  const before = scenario.levels[scenario.levels.indexOf(info) - 1];
  const own = before && designFrom(loadProgress(), scenario.id, before.id);
  const design = openingDesign(level, own);
  return { design, notice: own && design === level.start ? 'Your design from the level before does not fit here, so this level starts with a ready-made one.' : undefined };
}

export function App() {
  const [screen, setScreen] = useState<Screen>(() => screenFor(routeFrom(location.hash)));
  const [brief, setBrief] = useState(emptyBrief);
  const [progress, setProgress] = useState(loadProgress);
  const leaveRequests = useAddress(screen, setScreen);

  useEffect(() => {
    if (screen.name !== 'loading' || screen.failed) return;
    const { scenario, info, code } = screen;
    let left = false;
    info.load!().then(
      ({ default: level }) => {
        if (left) return;
        const open = { scenario, info, level };
        const draft = loadDraft({ scenario: scenario.id, level: info.id, code }, level);
        setBrief(draft?.brief ?? (code === FIRST_RUN ? emptyBrief : fullBrief(level)));
        if (draft?.design) setScreen({ name: 'play', open, design: draft.design, code, hints: draft.hints, opened: draft.opened, notice: 'Your design is back as you left it.' });
        else setScreen(code === FIRST_RUN ? { name: 'understand', open } : { name: 'play', open, ...firstDesignFor(open), code });
      },
      () => !left && setScreen({ ...screen, failed: true }),
    );
    return () => {
      left = true;
    };
  }, [screen]);

  useEffect(() => {
    // Only looking at a level does not start it.
    if (screen.name !== 'understand' || (brief.asked.length === 0 && brief.estimate === null && brief.risks.length === 0)) return;
    const { scenario, info } = screen.open;
    saveDraft({ scenario: scenario.id, level: info.id, code: FIRST_RUN, brief, hints: [] });
  }, [screen, brief]);

  const change = useCallback((part: Partial<Settings>) => setProgress(changeSettings(part)), []);
  const finishGuide = useCallback(() => change({ guideDone: true }), [change]);
  const showMap = (scenario: Scenario, info = standing(progress, scenario).next ?? firstPlayable(scenario) ?? scenario.levels[0]) =>
    setScreen({ name: 'map', scenario, info });
  /** Opens a level where the player left it, or from the beginning. */
  const openLevel = (scenario: Scenario, info: LevelInfo, code = FIRST_RUN, again = false) => {
    if (again) clearDraft({ scenario: scenario.id, level: info.id, code });
    setScreen({ name: 'loading', scenario, info, code });
  };

  switch (screen.name) {
    case 'title': {
      const passed = passedLevels(progress);
      return (
        <Title
          progress={progress}
          next={nextUp(progress, scenarios, lastDraft())}
          canSurprise={passed.length > 0}
          onContinue={({ scenario, info, code }) => openLevel(scenario, info, code)}
          onStart={() => setScreen({ name: 'scenarios' })}
          onSurprise={() => {
            const { scenario, info } = passed[Math.floor(Math.random() * passed.length)];
            openLevel(scenario, info, newRunCode());
          }}
          onChange={change}
          onClear={() => {
            clearDraft();
            setProgress(clearAttempts());
          }}
        />
      );
    }
    case 'scenarios':
      return <Scenarios progress={progress} onChoose={(scenario) => showMap(scenario)} onLeave={() => setScreen({ name: 'title' })} />;
    case 'map':
      return (
        <LevelMap
          scenario={screen.scenario}
          selected={screen.info}
          next={standing(progress, screen.scenario).next}
          started={hasDraft({ scenario: screen.scenario.id, level: screen.info.id, code: FIRST_RUN })}
          progress={progress}
          onShow={(info) => showMap(screen.scenario, info)}
          onScenarios={() => setScreen({ name: 'scenarios' })}
          onMenu={() => setScreen({ name: 'title' })}
          onPlay={() => openLevel(screen.scenario, screen.info)}
          onStartOver={() => openLevel(screen.scenario, screen.info, FIRST_RUN, true)}
        />
      );
    case 'loading':
      return (
        <LoadingLevel
          failed={screen.failed}
          onRetry={() => setScreen({ ...screen, failed: false })}
          onLeave={() => showMap(screen.scenario, screen.info)}
        />
      );
  }

  const { open } = screen;
  const { scenario, info, level } = open;
  const attempts = attemptsOn(progress, scenario.id, info.id);
  const go = (place: Place) => {
    if (place === 'map') showMap(scenario, info);
    else setScreen(screenFor({ page: place }));
  };
  const finishRun = (finished: FinishedRun) => {
    const { run, firstDesign, hints, opened } = finished;
    const score = scoreRun(level, run, firstDesign, hints);
    const attempt = {
      code: run.plan.code,
      score: score.total,
      stars: score.stars,
      cost: run.averageCost,
      slowestMs: Math.round(Math.max(...run.seconds.map((second) => second.metrics.speedMs))),
    };
    const place = { scenario: scenario.id, level: info.id, code: run.plan.code };
    // After a loss the design waits, so that the player can improve it later.
    if (score.stars > 0) clearDraft(place);
    else saveDraft({ ...place, brief, design: run.target, hints: [], opened });
    setProgress(addAttempt(scenario.id, info.id, attempt, run.target));
    setScreen({ name: 'finale', open, run: finished, score, earlier: attempts });
  };
  const playAgain = ({ run, opened }: FinishedRun, code: string) => setScreen({ name: 'play', open, design: run.target, code, opened });

  const next = scenario.levels[scenario.levels.indexOf(info) + 1];
  const onNext = next?.load && (() => openLevel(scenario, next));

  const inside = () => {
    switch (screen.name) {
      case 'understand':
        return (
          <Understand
            brief={brief}
            onChange={setBrief}
            onDone={() => setScreen({ name: 'play', open, ...firstDesignFor(open), code: FIRST_RUN })}
            onGo={go}
            onRestart={() => openLevel(scenario, info, FIRST_RUN, true)}
          />
        );
      case 'play':
        return (
          <Play
            startDesign={screen.design}
            brief={brief}
            code={screen.code}
            usedHints={screen.hints ?? none}
            seen={screen.opened ?? none}
            notice={screen.notice}
            showGuide={!progress.settings.guideDone}
            pauseOnProblem={progress.settings.pauseOnProblem}
            onGuideDone={finishGuide}
            onFinish={finishRun}
            leaveRequests={leaveRequests}
            onGo={go}
            onRestart={() => openLevel(scenario, info, screen.code, true)}
          />
        );
      case 'finale': {
        const { run, score, earlier } = screen;
        return (
          <Finale
            finished={run}
            score={score}
            earlier={earlier}
            onDebrief={() => setScreen({ name: 'debrief', open, run, score })}
            onRetry={() => playAgain(run, run.run.plan.code)}
            onNext={onNext}
            onGo={go}
          />
        );
      }
      case 'debrief': {
        const { run, score } = screen;
        return (
          <Debrief
            finished={run}
            score={score}
            brief={brief}
            attempts={attempts}
            onAgain={() => playAgain(run, run.run.plan.code)}
            onReplay={() => playAgain(run, newRunCode())}
            onNext={onNext}
            onGo={go}
          />
        );
      }
    }
  };
  return <OpenLevelContext value={open}>{inside()}</OpenLevelContext>;
}
