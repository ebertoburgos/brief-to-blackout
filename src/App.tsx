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
import { Title } from './screens/title/Title';
import { emptyBrief, Understand, type Brief } from './screens/understand/Understand';
import { clearDraft, loadDraft, saveDraft } from './storage/draft';
import { addAttempt, attemptsOn, changeSettings, clearAttempts, designFrom, loadProgress, type Attempt, type Settings } from './storage/progress';

type Screen =
  | { name: 'title' }
  | { name: 'scenarios' }
  | { name: 'map'; scenario: Scenario; info: LevelInfo }
  | { name: 'loading'; scenario: Scenario; info: LevelInfo; code: string; failed?: boolean }
  | { name: 'understand'; open: OpenLevel }
  | { name: 'play'; open: OpenLevel; design: Design; code: string; hints?: string[]; notice?: string }
  | { name: 'finale'; open: OpenLevel; run: FinishedRun; score: Score; earlier: Attempt[] }
  | { name: 'debrief'; open: OpenLevel; run: FinishedRun; score: Score };

const noHints: string[] = [];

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

/** A level to play without its client: one the player knows, or else the first one. */
function surpriseLevel(played: (scenario: string, level: string) => boolean): { scenario: Scenario; info: LevelInfo } | undefined {
  const ready = scenarios.flatMap((scenario) => scenario.levels.filter((info) => info.load).map((info) => ({ scenario, info })));
  const known = ready.filter(({ scenario, info }) => played(scenario.id, info.id));
  return known[Math.floor(Math.random() * known.length)] ?? ready[0];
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
        if (draft?.design) setScreen({ name: 'play', open, design: draft.design, code, hints: draft.hints, notice: 'Your design is back as you left it.' });
        else setScreen(code === FIRST_RUN ? { name: 'understand', open } : { name: 'play', open, ...firstDesignFor(open), code });
      },
      () => !left && setScreen({ ...screen, failed: true }),
    );
    return () => {
      left = true;
    };
  }, [screen]);

  useEffect(() => {
    if (screen.name !== 'understand') return;
    const { scenario, info } = screen.open;
    saveDraft({ scenario: scenario.id, level: info.id, code: FIRST_RUN, brief, hints: [] });
  }, [screen, brief]);

  const change = useCallback((part: Partial<Settings>) => setProgress(changeSettings(part)), []);
  const finishGuide = useCallback(() => change({ guideDone: true }), [change]);
  const showMap = (scenario: Scenario, info = firstPlayable(scenario) ?? scenario.levels[0]) => setScreen({ name: 'map', scenario, info });

  switch (screen.name) {
    case 'title':
      return (
        <Title
          progress={progress}
          onStart={() => setScreen({ name: 'scenarios' })}
          onSurprise={() => {
            const found = surpriseLevel((scenario, level) => attemptsOn(progress, scenario, level).length > 0);
            if (found) setScreen({ name: 'loading', ...found, code: newRunCode() });
          }}
          onChange={change}
          onClear={() => {
            clearDraft();
            setProgress(clearAttempts());
          }}
        />
      );
    case 'scenarios':
      return <Scenarios progress={progress} onChoose={showMap} onLeave={() => setScreen({ name: 'title' })} />;
    case 'map':
      return (
        <LevelMap
          scenario={screen.scenario}
          selected={screen.info}
          progress={progress}
          onShow={(info) => showMap(screen.scenario, info)}
          onScenarios={() => setScreen({ name: 'scenarios' })}
          onMenu={() => setScreen({ name: 'title' })}
          onPlay={() => setScreen({ name: 'loading', scenario: screen.scenario, info: screen.info, code: FIRST_RUN })}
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
    // The game menu says that leaving gives up this design.
    clearDraft();
    if (place === 'map') showMap(scenario, info);
    else setScreen(screenFor({ page: place }));
  };
  const finishRun = (finished: FinishedRun) => {
    const { run, firstDesign, hints } = finished;
    const score = scoreRun(level, run, firstDesign, hints);
    const attempt = {
      code: run.plan.code,
      score: score.total,
      stars: score.stars,
      cost: run.averageCost,
      slowestMs: Math.round(Math.max(...run.seconds.map((second) => second.metrics.speedMs))),
    };
    clearDraft();
    setProgress(addAttempt(scenario.id, info.id, attempt, run.target));
    setScreen({ name: 'finale', open, run: finished, score, earlier: attempts });
  };
  const playAgain = ({ run }: FinishedRun, code: string) => setScreen({ name: 'play', open, design: run.target, code });

  const next = scenario.levels[scenario.levels.indexOf(info) + 1];

  const inside = () => {
    switch (screen.name) {
      case 'understand':
        return (
          <Understand
            brief={brief}
            onChange={setBrief}
            onDone={() => setScreen({ name: 'play', open, ...firstDesignFor(open), code: FIRST_RUN })}
            onGo={go}
          />
        );
      case 'play':
        return (
          <Play
            startDesign={screen.design}
            brief={brief}
            code={screen.code}
            usedHints={screen.hints ?? noHints}
            notice={screen.notice}
            showGuide={!progress.settings.guideDone}
            pauseOnProblem={progress.settings.pauseOnProblem}
            onGuideDone={finishGuide}
            onFinish={finishRun}
            leaveRequests={leaveRequests}
            onGo={go}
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
            onNext={next?.load && (() => setScreen({ name: 'loading', scenario, info: next, code: FIRST_RUN }))}
            onGo={go}
          />
        );
      }
    }
  };
  return <OpenLevelContext value={open}>{inside()}</OpenLevelContext>;
}
