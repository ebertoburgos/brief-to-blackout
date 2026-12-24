# Brief to Blackout

A browser game for practising system and data design. Ask a client what their system must do, build the architecture by drag and drop, then keep it alive while real-time traffic and failures test your choices.

Each scenario is a different client and a different kind of system, such as a video streaming app or a taxi service.

![The title screen](docs/screenshots/title.png)

![A live run: traffic flows from viewers to an app server and a database, and a card warns that the database is filling up](docs/screenshots/run.png)

**Three levels are playable:** the first two of video streaming, and the first of taxi dispatch. More levels are listed in the game and still to be built. You can also [add your own scenario](CONTRIBUTING.md).

## Install and run

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22.12 or later (20.19 or later also works). To check your version, run `node --version`.

```bash
git clone https://github.com/ebertoburgos/brief-to-blackout.git
cd brief-to-blackout
npm ci
npm run dev
```

The game opens in your browser, usually at http://localhost:5173. Press `Ctrl+C` in the terminal to stop it. There is no account, server or database to set up, and your progress stays in your browser.

It is made for a laptop or larger screen.

## How to play

**Start game** asks you to choose a scenario, then opens its level map, where every level shows its difficulty and your stars. **Surprise run** skips the client and changes the order of the problems. **Options** has the automatic pause and the guide.

1. **Understand.** Ask the client what the system must do and how well it must do it, work out the load and pick the risks you expect. Requirements you never asked about still count.
2. **Build.** Drag components onto the canvas, or click one and then click a spot. Pull a line from the dot on one component to another. Select a component to change its settings.
3. **Run.** Traffic lasts four minutes, and things go wrong. You can change the design while it runs, but each change takes time. You only see what your monitoring watches, on the dashboard above the timeline. The run pauses once for each new problem.
4. **Debrief.** You get a score, see what earned and cost points, and learn one thing. You need half of the points to pass. Your first hint in a run is free, and the next ones cost 25 points each. From here you can stay on the level, or go to another level, scenario or the main menu.

**Menu** in the top left corner pauses a run and lets you leave at any time.

Every scenario and level has its own address, such as `#/video-streaming/launch`, and the browser's Back button works. A surprise run adds its code, as in `#/video-streaming/launch/run-K3M7P`, so two people can face the same problems in the same order.

| Key | Action |
| --- | --- |
| `Space` | Pause or continue the run |
| `Delete` | Remove the selected component or line |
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
├── public/               The icon for the browser tab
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
