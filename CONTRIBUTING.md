# Add your own scenario

A scenario is a client with a system to build, such as a video streaming app or a taxi service. It lives in one folder, `src/scenarios/<name>/`, and the game finds that folder by itself. You never edit the menus, the screens or the scoring.

## Start from the template

`src/scenarios/_template` is a small ticket shop with one level and one problem. The game does not show it, but the tests play it, so a copy always starts from something that works.

```bash
cp -r src/scenarios/_template src/scenarios/food-delivery
npm run dev
```

Then change `id` in `src/scenarios/food-delivery/index.ts` to `food-delivery`, the same as the folder. Your scenario is now in the menu.

## What is in the folder

| File | What it decides |
| --- | --- |
| `index.ts` | The name, the client and the list of levels, as the menus show them |
| `kit.ts` | Which components the player can use, what monitoring can watch, and which lines make sense |
| `simulation.ts` | How traffic behaves, what goes wrong, and what the player can do about it |
| `levels/<name>/level.ts` | What the client says, the targets, the budget, hints and lessons |
| `levels/<name>/examples.ts` | Designs that should win and designs that should fail. The tests play them |

A level can have its own `kit.ts` and `simulation.ts` when it works differently. The second video level, `first-crowd`, does that.

A level without a `load` line in `index.ts` is listed as "Being built", so you can announce levels before they exist.

A step in `toDo` or `guide` can name a kind of component with `on`, and the game then highlights it. Leave `on` out when it would give the answer away. If the step names a mouse action, such as dragging, say it for a phone in `touch`.

A level starts empty, unless its `level.ts` has a `start`. Then it continues from the design the player passed the level before with, and `start` is the ready-made design for players who skipped that level. Components and settings that the new level does not offer are left out, so keep the same names for the same things. The game draws lines around a component that is left out, and tells the player when their own design cannot be used.

## Reuse components

`src/components/` has a server, a database, file storage, a cache, a load balancer, a location index, monitoring and users. Each one takes the parts you want to change:

```ts
app: server({ name: 'Kitchen server', limit: 3 }),
```

`limit` is how many the player can place. The first one has the id `app`, and the next one `app-2`.

Levels where one component stands for a whole group of servers use `serverGroup` from `src/components/server-group.ts`. For a crowd that everybody knows will come, `scalingGroup` in the same file can add servers before it, or automatically and too late. `Scaling` counts them during a run, and `startServers` offers more of them. `releaseGate` in `safety.ts` stops releases for that time. `src/engine/building.ts` has helpers that most levels need, such as `build` for a ready-made design, `checkWiring` for the lines, and `setting` for a fix that changes one setting. `src/engine/service.ts` has the usual signals and targets for page speed and errors.

To add a component, describe it with a `ComponentType` from `src/engine/component.ts`: its price, how long it takes to start, and its settings. The settings panel is drawn from that description. Put it in `src/components/` if another scenario could use it, and otherwise in your own `kit.ts`. New icons go in `src/ui/Icon.tsx`.

## Say what every line is for

List every line that means something in `ways` in your `kit.ts`:

```ts
ways: [
  way('lake', 'job', 'the events to add up', 'needed'),
  way('job', 'warehouse', 'the finished report'),
],
```

The game uses them to tell players what a component still needs, and which lines do nothing in this level. A component needs at least one line in and one line out, unless a way is `optional`. Use `needed` for a line that nothing can replace. If a component takes no lines, say how it works without them in `alone`. A test checks that your good designs have every line they need.

## Write the simulation

Your simulation extends `Run`, which already has the clock, changes that take time, costs, complaints and outcomes. You write these parts:

| Method | Question it answers |
| --- | --- |
| `measure` | What does the traffic look like at this moment? |
| `advance` | What builds up over time, such as stored data? |
| `problems` | What does the player see, and what can they do about it? |
| `judge` | Was each problem handled, fixed late or missed? |
| `breaches` | Which targets are broken now? |
| `feelings` | What do users complain about? |

Two rules keep runs fair:

- **Use `this.live` for what is running and `this.target` for what the player asked for.** A change only counts once it is live.
- **Never use `Math.random()` or the clock.** The same design, actions and run code must always give the same result, because players share run codes.

Only list a problem when `this.watching(signal)` is true. A player without monitoring should be in the dark.

## Problems on replays

`planRun` takes the problems of the first run and, if you like, a list of `others`. A replay draws as many problems as the first run had from both lists. Name all of them in `problems`.

## Scoring

Every target, every problem and the budget are worth 100 points. A level with four targets and three problems is therefore worth 800. Half of the points pass, and the stars follow from the total. A hard level can ask for more with `pass`, and can have four or five problems in its plan.

Most levels describe their problems as data, with `IncidentRun` in `src/engine/incidents.ts`. Each one has answers that work. In a hard level it also has a `detour`: something people often try first, which costs time and does not help.

An incident can also have a `stopgap`: it stops the damage for a while, and then the problem comes back. Attacks work that way.

## Attacks

`src/components/attacks.ts` has attacks that any service can suffer, such as stolen passwords, a leaked key or a flood of robots. Each one returns an incident. You say where it happens, which signals show it, and which design is safe:

```ts
passwords: stolenPasswords({ on: 'app', seenBy: ['signIns'], exposed: () => !asksForSecondProof(this.live) }),
```

`src/components/security.ts` has the components that help against them: a web firewall, a sign-in service, a secret vault and an access log. Describe attacks from the side of the people who defend, and never explain how to carry one out.

## Check that it is fair

```bash
npm test
npm run typecheck
```

For every level, the tests check that:

- at least two different designs earn three stars, and pass in any order of problems
- each typical mistake fails
- a winning design fails when nobody looks after it during the run
- questions, risks, targets and signals only refer to things that exist

If a design scores something you did not expect, the test shows each line of its score.

## Send it

Open a pull request with your folder. Say which system it is about, and what a player learns from it that the other scenarios do not teach. Add a screenshot of a run.

Please play your level yourself first. The tests know whether it is fair, but not whether it is fun.
