# Brief to Blackout

**You can draw the architecture. Can you keep it alive?**

A client walks in with a big idea and half the details. You ask the right questions, choose the servers, databases and caches, connect them, and switch on the traffic. Then a server runs out of memory, the database fills up, and the complaints start coming in. You have four minutes, a budget, and only the monitoring you remembered to add.

Brief to Blackout is a browser game that puts your system design and data design skills to the test. It is good practice for a design interview, and for the day something breaks at work.

![A live run: traffic flows from viewers to an app server and a database, and a card warns that the database is filling up](docs/screenshots/run.png)

**How good are your design skills?** Each run asks you to:

- **Find the real requirements.** The client won't mention everything, and what you never asked about still counts.
- **Make trade-offs.** Choose the right kind of database, the right sizes and what to watch, without going over budget.
- **Think under pressure.** Fix problems while the system is running. Every fix takes time, and some cost money.
- **Learn from the result.** A debrief shows what earned points, what cost points, and what an interviewer would ask next.

Every scenario is a different client with a different problem. Keep a video streaming app running when a crowd arrives, match taxis and riders while both keep moving, build a social network and defend it when somebody breaks in, or run a payments company where every cent has to be right. You can start as a beginner: the first level shows you the controls step by step, and the levels get harder from there.

![The start menu](docs/screenshots/title.png)

## Install and run

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22.12 or later (20.19 or later also works). To check your version, run `node --version`.

```bash
git clone https://github.com/ebertoburgos/brief-to-blackout.git
cd brief-to-blackout
npm ci
npm run dev
```

The game opens in your browser, usually at http://localhost:5173. Press `Ctrl+C` in the terminal to stop it. There is no account, server or database to set up, and your progress stays in your browser.

It works on a laptop and on a phone. A laptop shows the board and every panel at once, so it is more comfortable for the larger levels.

## How to play

**Start game** asks you to choose a scenario, then opens its level map, where every level shows its difficulty and your stars. Later, **Continue** opens the level you left, or else the next one. After your first passed level, **Surprise run** replays one you passed, without the client and with the problems in a new order. **Options** has the automatic pause and the guide.

1. **Understand.** Ask the client what the system must do and how well it must do it, work out the load and pick the risks you expect. Requirements you never asked about still count.
2. **Build.** Drag components onto the canvas, or click one and then click a spot. Pull a line from the dot on one component to another. To remove a component or a line, point at it and press the ×. Select a component to change its settings.
3. **Run.** Traffic lasts four minutes, and things go wrong. You can change the design while it runs, but each change takes time. You only see what your monitoring watches, on the dashboard above the timeline. The run pauses once for each new problem, and **Continue** starts it again.
4. **Debrief.** You get a score, see what earned and cost points, and learn one thing. You need half of the points to pass, and more in the hardest levels. Your first hint in a run is free, and the next ones cost 25 points each. From here you can stay on the level, or go to another level, scenario or the main menu.

**Menu** in the top left corner pauses a run and lets you leave at any time. Your design is saved when you leave, reload the page or lose, so you can go on with it later. **Start this level again** begins with an empty page.

### On a phone

![A design on a phone, and a problem during a run](docs/screenshots/phone.png)

The board runs from top to bottom, and the panels are tabs below it: **Mission**, **Add**, **Settings** and, during a run, **Problems**.

- **Add a component:** open **Add** and tap it. Drag it if you want it somewhere else.
- **Connect two components:** tap the first one, press **Connect to another component**, and tap the second one. Pulling a line from a dot works too.
- **Remove something:** tap a component and use the end of its settings, or tap a line and press the ×.
- **Look closer:** pinch to zoom, and drag the background to move around.

Every scenario and level has its own address, such as `#/video-streaming/launch`, and the browser's Back button works. A surprise run adds its code, as in `#/video-streaming/launch/run-K3M7P`, so two people can face the same problems in the same order.

| Key | Action |
| --- | --- |
| `Space` | Pause or continue the run |
| `Delete` | Remove the selected component or line |
| Arrow keys | Move the selected component |
| `Ctrl+Z` or `Cmd+Z` | Undo while building. Add `Shift` to redo |

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the game and reloads it when you change the code |
| `npm test` | Runs the automatic tests |
| `npm run typecheck` | Checks the types without building |
| `npm run build` | Checks the types and builds the game into `dist/` |
| `npm run preview` | Serves the built game, to check it before publishing |

## Folder structure

```text
brief-to-blackout/
├── docs/                 Screenshots and planned screens
├── public/               The icon for the browser tab, and the picture for shared links
├── src/
│   ├── engine/           Clock, delayed changes, complaints, scoring, and what a level consists of
│   ├── components/       Building blocks for any scenario, such as a server, a database and a cache
│   ├── scenarios/        One folder per scenario: its components, its traffic and its levels
│   ├── screens/          One folder per screen. They show any level
│   ├── ui/               Diagram, dialogs, icons and other shared parts
│   ├── routes.ts         Which address opens which screen
│   ├── storage/          Saved progress
│   ├── styles/           Colours and shared styles
│   ├── App.tsx           Moves between screens
│   └── main.tsx          Starts the app
└── tests/                Automatic tests
```

The shared folders never import a scenario, and the engine never imports a screen, so it can be tested without a browser. The same design, actions and run code always give the same result.

The tests also check that every level is fair: different good designs must win, typical weak designs must fail, and a good design must not win when nobody looks after it during the run.

## Add your own scenario

A scenario is one folder. Copy the template, describe your client and your traffic, and the game finds it by itself. [CONTRIBUTING.md](CONTRIBUTING.md) explains each step.

## Problems installing

- **`npm ci` reports an unsupported engine, or the game does not start:** update Node.js to 22.12 or later.
- **The address is already in use:** the terminal shows the address the game chose instead. Open that one.

## Licence

See [LICENSE](LICENSE).
