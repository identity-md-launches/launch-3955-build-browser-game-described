// The levels, laid out by hand. Each plan shows the board as the player finds it,
// in the letters read by rules.ts; the comment beside it shows it solved, with a
// dot for every tile the answer does not use.
import { readLayout, type Feed, type Layout } from './rules';

export interface Level {
  readonly name: string;
  /** What is new here, said as the level opens. */
  readonly hint: string;
  /** The fewest turns that light the board. */
  readonly par: number;
  readonly layout: Layout;
}

const level = (name: string, hint: string, par: number, feed: Feed, rows: readonly string[]): Level => ({ name, hint, par, layout: readLayout(rows, feed) });

export const LEVELS: readonly Level[] = [
  // Two ways to the first bulb. The short one, along the near edge, comes at it from below and has nowhere to go after it.
  level('First light', 'The spark has to reach both bulbs at once.', 9, { x: 0, y: 2, side: 3 }, [
    'L|LF', // F-7.
    '-7I-', // |.I.
    '7|-L', // J.|.
    'F-7W', // ..LW
  ]),
  // The first splitters. Coming up from the near edge lights two bulbs and can never turn out to the third.
  level('Two ways out', 'New piece: a splitter sends the spark down two wires.', 14, { x: 0, y: 2, side: 3 }, [
    'J|l|W', // F-d-W
    '-F-L.', // |.|..
    '7|r|W', // J.r-W
    '|L-7.', // ..|..
    'F-J|W', // ..L-W
  ]),
];
