# Spark Circuit: design

Stage 2 of 3. The game is `src/game`; everything outside it is the protected Tokies kit and
is unchanged. The publisher rebuilds from `src/game` and ignores this file and `dist/`.

## Overview

A 3D wiring puzzle on a lamplit workbench. Pikachu stands on a battery at the left edge of a
board of square wire tiles; the player turns tiles until the spark reaches every bulb at once.
One warm look: oak, slate tiles, copper wire, brass. Yellow glow means live, pale blue means
"you are here", red means the spark is where it must not be. Pink and green belong to the two
switches. Nothing else glows.

The kit draws the title, pause, settings, controls and end screens, the read-outs and the touch
buttons. The game draws only the 3D scene; it puts nothing on `kit.hud.canvas`.

## Levels

Eight boards, laid out by hand in `levels.ts`, each with its solved picture and its moves beside it.
"Trail" is how many steps a search takes to try every route, a rough measure of how much there is to
think through.

| Level | Board | Fewest turns | Trail | New idea |
| --- | --- | --- | --- | --- |
| 1 First light | 4x4 | 9 | 37 | the rule |
| 2 Two ways out | 5x5 | 14 | 186 | splitter |
| 3 All together | 6x5 | 17 | 280 | switch: one press turns every tile with its mark |
| 4 Shared work | 6x6 | 21 | 2,652 | two switches that share tiles |
| 5 One way street | 7x6 | 23 | 2,768 | diode |
| 6 Turning point | 7x7 | 30 | 5,653 | diodes turned by a switch |
| 7 Let it sleep | 8x7 | 39 | 12,043 | caged bulb that must stay dark |
| 8 Spark circuit | 8x8 | 45 | 67,684 | everything together |

Score: up to 1,000 a level, 500 for lighting it and 500 less 20 for each turn over the fewest. A turn
that was undone does not count. No timer, no move limit, no way to fail.

## Colors

Theme handed to the kit (`gameDefinition.theme`, `src/game/index.ts`):

| Token | Value | Used by the kit for |
| --- | --- | --- |
| `accent` | `#ffcf33` | dot by the tagline, bar by the objective, edge of the Turn button |
| `ink` | `#fbf3e4` | read-outs over the scene |
| `surface` | `#1b120b` | backing behind the menus |

Scene materials:

| Role | Value | Source |
| --- | --- | --- |
| Dark wire | `0xc27a48` copper | `parts.ts` `copper` |
| Live wire | emissive `0xffa010`, intensity up to 1.5 | `parts.ts`, `board.ts` |
| Lit bulb | emissive `0xffc53d`, plus a halo `0xffb93a` and a point light `0xffb84a` | `parts.ts`, `bench.ts` |
| Caged bulb | smoked glass `0x4a3f63` in a steel cage; lit, emissive `0xff2410` and halo `0xff3018` | `parts.ts` `smoked`, `redLight` |
| Round switch and its marks | `0xe0447f`, round studs | `parts.ts` `mark.round` |
| Square switch and its marks | `0x86cc4a`, square studs | `parts.ts` `mark.square` |
| Diode arrow | `0xf1e8d2`; `0xd8281a` while the spark is held at its wrong end | `parts.ts` `paint`, `board.ts` |
| Marker | `0x3f8ea8`, emissive `0x52cdf5`; `0xff4a2a` for a moment when a press is refused | `marker.ts` |
| Turning tile, bolted tile | slate, near-black steel with four screws | `textures.ts` `tileFace` |
| Pikachu | `0xf6bb12`, brown `0x8a4a1c`, cheeks `0xd9301c` | `pikachu.ts` |
| Bench, board | oak planks, green etched board | `textures.ts` `wood`, `boardFace` |

No state is shown by color alone. Live wires carry beads of light, bulbs gain a halo and ring a note,
switches differ in shape as well as color, a caged bulb has its cage, a diode its arrow and bar. The
read-outs give the numbers.

## Typography

All text is set by the kit: Rubik 400 to 800 on its screens, the system sans for read-outs.
The game sets words only. They are sentence case, plain, and name the control in use
("Drag to pick a tile, then tap Turn.").

## Read-outs

| Piece | Text |
| --- | --- |
| Objective | `Level 7 of 8: light 5 bulbs, keep 4 dark`, always showing |
| Counters | Bulbs lit, Kept dark (only on boards with cages), Turns, Score, in that order |
| Notice | what is new as a level opens; why a press was refused; that a cage is lit or a diode is blocked; turns taken against the fewest when a board is solved |

## Layout

`framing.ts` holds one camera angle (56 degrees down; 62 on an upright phone) with a 32 degree lens. Every
frame it reads `kit.hud.layout()`, backs off until the board and Pikachu fit `free`, and slides the
picture to the middle of it. Margin: 22 px wide view, 8 px on phones.

| Kit shape | In play | Behind a menu |
| --- | --- | --- |
| `wide` | centred between the objective and the notice line | in the right 46% |
| `upright` | full width, above the action buttons | in the top quarter, above the panel |
| `short` | centred beside the action buttons | in the right 46% |

One tile is one world unit. A board of any size fits without layout code. The bench is 112 units wide,
so its edge stays out of the picture when the 8x8 board is shown small behind a menu.

## Elevation and shapes

Heights are in `parts.ts`: board 0.2, tile face 0.38, wire 0.4. Tiles have rounded edges and a
pale worn rim, and lift slightly while they turn. A spot lamp casts the only shadows. Bloom
(`picture.ts`) is skipped at low quality. Lit bulbs throw light from 6 lamps at high quality, 4 below it.

## Components

| Piece | Source | Notes |
| --- | --- | --- |
| Rules | `rules.ts` | `Circuit`: `turn`, `undo`, `restart`, `flow`. `WAYS_IN` and `WAYS_OUT` per piece. No rendering |
| Levels | `levels.ts` | plan of the starting board, a second grid saying what holds each tile, solution and moves in comments |
| Board | `board.ts` | shows a `Circuit`; tiles light in the order the spark reaches them |
| Marker, cursor | `marker.ts`, `controls.ts` | steps on move, glides on look |
| Pikachu | `pikachu.ts` | idles, watches the marker, `cheer()`. Unchanged since stage 1 |
| Bench | `bench.ts` | lights, battery, lead, tools; `arrange(layout)` per level |
| Sound | `sound.ts` | tune fills out as bulbs light; effects; cheer |

| Action | Keyboard and mouse | Touch | Controller |
| --- | --- | --- | --- |
| Pick a tile | WASD, arrows, mouse | drag | either stick |
| Turn | left click, F, Space | Turn | right trigger, A |
| Undo | right click, G | Undo | left trigger |
| Restart level | E | Restart | X |

Restart is a move too, so Undo takes it back.

## Motion

| Moment | Answer |
| --- | --- |
| Turn | tile lifts and turns, its contacts blink, the marker swells, a click |
| Switch | the same on every linked tile, all their marks flash, a heavier clunk |
| On a switch or its tiles | the marks of that switch glow, so the player sees what belongs together |
| Refused press | tile and marker shake, marker goes red, the notice says why |
| Diode blocked | arrow turns red and flickers, a buzz |
| Cage lit | bulb burns red and shakes, a sour chord, "Kept dark" drops |
| Bulb lit | swell, sparks, a note higher for each bulb |

Tiles drop in and lift out between levels, Pikachu hops, wires flicker. With Reduce motion on, the
drop, hops, flicker, loose-end sparks, marker pulse and marker shake stop; turning and lighting stay.

## Do and don't

- To add a level, write a plan in `levels.ts` and set its fewest turns. Check it has a solution first.
- To add a piece, give it a `Kind`, its `WAYS_IN`, `WAYS_OUT` and `GLYPHS` in `rules.ts`, and its wire in `parts.ts`.
- Keep yellow glow for live things and red for a spark in the wrong place.
- Bolt down (dark tile, four screws) whatever does not turn by hand; put studs over the screws if a switch turns it.
- Place anything drawn over the view from `kit.hud.layout()`.

## Validation record

Run on the final source unless a row says otherwise. Node 24, headless Chromium with software WebGL.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | no errors |
| `npm run build` | publisher's source check clean, 15 files; build succeeds |
| Rules test, reading the moves from the comments in `levels.ts` | all 8 solve in exactly the fewest turns; every undo step matches the state before it, back to the start; restart matches the opening board; no bolted tile turns |
| Solver, every route tried | each board has exactly one solution, and none starts solved |
| Full run by keyboard, 1000x620, plus real mouse click and right click | 8 levels, `won` end screen, score 8,000, Play again: 0 failures |
| Full run at 390x844 with the Turn, Undo and Restart buttons pressed, Reduce motion off | 0 failures |
| Same run with Reduce motion on; 320x568 (levels 1 to 4), 844x390 (1 to 5), 768x1024 (all) | 0 failures; run before the last change, which only widened the bench |
| Wrong moves: linked tile, tile on both switches, blocked diode, lit cage | each gives its notice and read-out, and undoes one move at a time |
| Console and failed requests | none, apart from three's shadow-type warning and the test's own pixel read-back |
| `design-critic` probe | 14 of 16; before the bench change. The two failures are in protected files, below |

How the browser runs were made fast: the 3D draw calls were skipped during play and made only for
screenshots, and time was stepped. In the touch runs the marker was moved with keys and the buttons
pressed with touch pointer events; dragging was not repeated, as `controls.ts` has not changed since stage 1.

Better Interface review, all six domains by their core principles, on title, play and end screens:

| Domain | Coverage | Finding |
| --- | --- | --- |
| Accessibility | keyboard path, touch targets (probe), reduced motion, state without color | none open |
| Layout | 320, 390, 768, 844x390, 1000 and 1280 viewed | Medium, fixed: the bench's edge showed as a black band behind the phone end screen (`bench.ts:20`). Low, fixed: "Kept dark" landed after "Score" (`index.ts`, `clearReadouts`) |
| Writing | all strings | Medium, fixed: the objective named the level but not its goal (`index.ts`, `readouts`) |
| Typography | probe | kit-owned; none |
| Colors | states viewed, probe contrast on the title | Medium, fixed: a blocked diode's red washed out on its pale arrow (`board.ts`, `STOPPED`) |
| UI | states viewed | none open |

Open, in protected files, so not changed:

- `index.html` has no favicon, description, `og:title` or `og:image`, and its static title is
  "Game" (the kit sets "Spark Circuit" at run time).
- The kit's title panel has both a border and a shadow, which the probe counts as a fault.

Not checked: frame rate on a real graphics card (in software, stage 2 at high quality took about 19%
longer a frame than stage 1 on level 1; the 8x8 board was not timed), a physical phone, any controller
in this stage, screen readers, browser zoom, contrast of read-outs over the moving scene, whether
people find each level harder than the last, and how the sound is heard.
