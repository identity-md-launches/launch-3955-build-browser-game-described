# Spark Circuit: design

Stage 1 of 3. The game is `src/game`; everything outside it is the protected Tokies kit and
is unchanged. The publisher rebuilds from `src/game` and ignores this file and `dist/`.

## Overview

A 3D wiring puzzle on a lamplit workbench. Pikachu stands on a battery at the left edge of a
board of square wire tiles; the player turns tiles until the spark reaches every bulb at once.
One warm look: oak, slate tiles, copper wire, brass, and yellow light as the only sign of
power. Yellow glow means live, pale blue means "you are here". Nothing else glows.

The kit draws the title, pause, settings, controls and end screens, the read-outs and the touch
buttons. The game draws only the 3D scene; it puts nothing on `kit.hud.canvas`.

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
| Marker | `0x3f8ea8`, emissive `0x52cdf5` | `marker.ts` |
| Turning tile, bolted tile | slate, near-black steel with four screws | `textures.ts` `tileFace` |
| Pikachu | `0xf6bb12`, brown `0x8a4a1c`, cheeks `0xd9301c` | `pikachu.ts` |
| Bench, board | oak planks, green etched board | `textures.ts` `wood`, `boardFace` |

Power is never shown by color alone: beads of light run along live wires, bulbs gain a halo,
each bulb rings a note, and the "Bulbs lit" counter gives the number.

## Typography

All text is set by the kit: Rubik 400 to 800 on its screens, the system sans for read-outs.
The game sets words only. They are sentence case, plain, and name the control in use
("Drag to pick a tile, then tap Turn.").

## Layout

`framing.ts` holds one camera angle (56 degrees down; 62 on an upright phone) with a 32 degree lens. Every
frame it reads `kit.hud.layout()`, backs off until the board and Pikachu fit `free`, and slides the
picture to the middle of it. Margin: 22 px wide view, 8 px on phones.

| Kit shape | In play | Behind a menu |
| --- | --- | --- |
| `wide` | centred between the objective and the notice line | in the right 46% |
| `upright` | full width, above the action buttons | in the top quarter, above the panel |
| `short` | centred beside the action buttons | in the right 46% |

One tile is one world unit. A board of any size fits without layout code.

## Elevation and shapes

Heights are in `parts.ts`: board 0.2, tile face 0.38, wire 0.4. Tiles have rounded edges and a
pale worn rim, and lift slightly while they turn. A spot lamp casts the only shadows. Bloom
(`picture.ts`) is skipped at low quality.

## Components

| Piece | Source | Notes |
| --- | --- | --- |
| Rules | `rules.ts` | `Circuit`: `turn`, `undo`, `restart`, `flow`. No rendering |
| Levels | `levels.ts` | text plans of the starting board, solution in comments, fewest turns |
| Board | `board.ts` | shows a `Circuit`; tiles light in the order the spark reaches them |
| Marker, cursor | `marker.ts`, `controls.ts` | steps on move, glides on look |
| Pikachu | `pikachu.ts` | idles, watches the marker, `cheer()` |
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

Tiles drop in and lift out between levels, Pikachu hops, wires flicker. With Reduce motion on, the
drop, hops, flicker, loose-end sparks and marker pulse stop; turning and lighting stay.

## Do and don't

- To add a level, write a plan in `levels.ts` and set its fewest turns. Check it has a solution first.
- To add a piece, give it a `Kind`, its `PORTS` and `GLYPHS` in `rules.ts`, and its wire in `parts.ts`.
- Keep yellow glow for live things. Bolt down (dark tile, four screws) whatever does not turn.
- Place anything drawn over the view from `kit.hud.layout()`.

## Validation record

Run on the final source, Node 24, headless Chromium with software WebGL.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | no errors |
| `npm run build` | publisher's source check clean, 15 files; build succeeds |
| Level solver | each level starts dark and has exactly one solution (9 and 14 turns) |
| Full run by keyboard, touch, simulated controller, and mouse with capture refused | all reach the end screen: turn, undo, restart, undo of a restart, both levels, end, play again |
| Console and failed requests | none, apart from the kit's own autoplay and shadow-type warnings |
| Overflow at 320, 390, 768, 844x390, 1440 | none |
| `design-critic` probe | 14 of 16. For speed the 3D view was frozen after its first frames |

Better Interface review, all six domains, on title, play and end screens:

| Domain | Coverage | Finding |
| --- | --- | --- |
| Accessibility | keyboard path, reduced motion, state without color | none open |
| Layout | five sizes viewed | Medium, fixed: cheering ears crossed the objective (`index.ts`, `framing.hold`) |
| Writing | all strings | Medium, fixed: the opening hint did not say how to pick a tile (`index.ts`, `howTo`) |
| Typography | probe | kit-owned; none |
| Colors | probe contrast on the title | Medium, fixed: glow washed out lit tiles (`picture.ts`, `parts.ts`) |
| UI | states viewed | Low, fixed: light beads left the wire on a bend (`board.ts`, `placePulse`) |

Open, in protected files, so not changed:

- `index.html` has no favicon, description, `og:title` or `og:image`, and its static title is
  "Game" (the kit sets "Spark Circuit" at run time).
- The kit's title panel has both a border and a shadow, which the probe counts as a fault.

Not checked: frame rate on a real graphics card, a physical phone or controller, captured mouse
in a real window, screen readers, browser zoom, contrast of read-outs over the moving scene, and
how the sound is heard (only that there is a signal).
