// The rules of a board, with nothing about how it looks: which sides each piece
// joins, how the spark spreads from the battery, what counts as solved, and the
// list of moves that undo walks back.

/** Sides of a tile, clockwise from the far edge: 0 north, 1 east, 2 south, 3 west. */
export type Side = 0 | 1 | 2 | 3;

/**
 * straight and bend are plain wire, splitter joins three sides. A bulb ends a wire;
 * a lamp is a bulb the spark passes through. Bulbs and lamps are bolted down.
 */
export type Kind = 'straight' | 'bend' | 'splitter' | 'bulb' | 'lamp';

export interface Piece {
  readonly kind: Kind;
  /** Quarter turns clockwise at the start of the level, 0 to 3. */
  readonly turn: number;
}

/** Where the battery's lead meets the board: a cell, and the side of it the spark comes in by. */
export interface Feed { readonly x: number; readonly y: number; readonly side: Side }

export interface Layout {
  readonly width: number;
  readonly height: number;
  /** Row by row from the far left. null is a gap in the board. */
  readonly pieces: ReadonlyArray<Piece | null>;
  readonly feed: Feed;
}

export interface Flow {
  /** Steps from the battery to each cell, or -1 where the spark does not reach. */
  readonly depth: readonly number[];
  /** The cell the spark came from, or -1 for the first cell and for dark ones. */
  readonly from: readonly number[];
  /** The side the spark came in by. Means nothing for a dark cell. */
  readonly entry: readonly Side[];
  readonly lit: number;
  readonly bulbs: number;
}

export const SIDES: readonly Side[] = [0, 1, 2, 3];
export const STEP_X: readonly number[] = [0, 1, 0, -1];
export const STEP_Y: readonly number[] = [-1, 0, 1, 0];

/** The sides each piece joins before it is turned. */
const PORTS: Record<Kind, readonly number[]> = {
  straight: [0, 2],
  bend: [0, 1],
  splitter: [3, 0, 1],
  bulb: [0],
  lamp: [0, 2],
};

/** How each piece is written in a level plan, as it lies on the board. */
const GLYPHS = new Map<string, Piece>([
  ['|', { kind: 'straight', turn: 0 }], ['-', { kind: 'straight', turn: 1 }],
  ['L', { kind: 'bend', turn: 0 }], ['F', { kind: 'bend', turn: 1 }], ['7', { kind: 'bend', turn: 2 }], ['J', { kind: 'bend', turn: 3 }],
  // A splitter is named for the side its middle leg points to: up, right, down, left.
  ['u', { kind: 'splitter', turn: 0 }], ['r', { kind: 'splitter', turn: 1 }], ['d', { kind: 'splitter', turn: 2 }], ['l', { kind: 'splitter', turn: 3 }],
  // A bulb is named for the side its wire comes in by.
  ['N', { kind: 'bulb', turn: 0 }], ['E', { kind: 'bulb', turn: 1 }], ['S', { kind: 'bulb', turn: 2 }], ['W', { kind: 'bulb', turn: 3 }],
  ['I', { kind: 'lamp', turn: 0 }], ['H', { kind: 'lamp', turn: 1 }],
]);

export function readLayout(rows: readonly string[], feed: Feed): Layout {
  const pieces: Array<Piece | null> = [];
  for (const row of rows) for (const glyph of row) pieces.push(GLYPHS.get(glyph) ?? null);
  return { width: rows[0].length, height: rows.length, pieces, feed };
}

export function isBulb(kind: Kind): boolean {
  return kind === 'bulb' || kind === 'lamp';
}

export function canTurn(kind: Kind): boolean {
  return !isBulb(kind);
}

/** Whether a piece turned that many quarters joins that side. */
export function joins(kind: Kind, turn: number, side: Side): boolean {
  return PORTS[kind].some((port) => (port + turn) % 4 === side);
}

export function opposite(side: Side): Side {
  return side === 0 ? 2 : side === 1 ? 3 : side === 2 ? 0 : 1;
}

/** The cell next to this one on that side, or -1 off the board. */
export function neighbour(layout: Layout, cell: number, side: Side): number {
  const x = (cell % layout.width) + STEP_X[side];
  const y = Math.floor(cell / layout.width) + STEP_Y[side];
  return x < 0 || y < 0 || x >= layout.width || y >= layout.height ? -1 : y * layout.width + x;
}

/** Run the spark from the battery through every wire it can reach. */
export function spread(layout: Layout, turns: readonly number[]): Flow {
  const size = layout.pieces.length;
  const depth: number[] = new Array<number>(size).fill(-1);
  const from: number[] = new Array<number>(size).fill(-1);
  const entry: Side[] = new Array<Side>(size).fill(0);
  const queue: number[] = [];
  const arrive = (cell: number, side: Side, previous: number): void => {
    const piece = cell < 0 ? null : layout.pieces[cell];
    if (!piece || depth[cell] >= 0 || !joins(piece.kind, turns[cell], side)) return;
    depth[cell] = previous < 0 ? 0 : depth[previous] + 1;
    from[cell] = previous;
    entry[cell] = side;
    queue.push(cell);
  };
  arrive(layout.feed.y * layout.width + layout.feed.x, layout.feed.side, -1);
  for (let next = 0; next < queue.length; next += 1) {
    const cell = queue[next];
    const piece = layout.pieces[cell];
    if (!piece) continue;
    for (const side of SIDES) if (joins(piece.kind, turns[cell], side)) arrive(neighbour(layout, cell, side), opposite(side), cell);
  }
  let lit = 0;
  let bulbs = 0;
  layout.pieces.forEach((piece, cell) => {
    if (!piece || !isBulb(piece.kind)) return;
    bulbs += 1;
    if (depth[cell] >= 0) lit += 1;
  });
  return { depth, from, entry, lit, bulbs };
}

/** What undo needs to take a move back. */
type Move = { readonly turned: number } | { readonly before: readonly number[]; readonly count: number };

/** One level being played: how every tile lies now, and how it got there. */
export class Circuit {
  readonly layout: Layout;
  /** Quarter turns clockwise of each cell, 0 to 3. */
  readonly turns: number[];
  flow: Flow;
  /** Turns made since the level began. One that was undone no longer counts. */
  count = 0;
  private history: Move[] = [];

  constructor(layout: Layout) {
    this.layout = layout;
    this.turns = layout.pieces.map((piece) => piece?.turn ?? 0);
    this.flow = spread(layout, this.turns);
  }

  get solved(): boolean {
    return this.flow.lit === this.flow.bulbs;
  }

  /** Turn a tile a quarter clockwise. False if there is nothing there that turns. */
  turn(cell: number): boolean {
    const piece = this.layout.pieces[cell];
    if (!piece || !canTurn(piece.kind)) return false;
    this.turns[cell] = (this.turns[cell] + 1) % 4;
    this.count += 1;
    this.history.push({ turned: cell });
    this.flow = spread(this.layout, this.turns);
    return true;
  }

  /** Take back the last move. False if there is none. */
  undo(): boolean {
    const move = this.history.pop();
    if (!move) return false;
    if ('turned' in move) {
      this.turns[move.turned] = (this.turns[move.turned] + 3) % 4;
      this.count -= 1;
    } else {
      move.before.forEach((turn, cell) => { this.turns[cell] = turn; });
      this.count = move.count;
    }
    this.flow = spread(this.layout, this.turns);
    return true;
  }

  /** Put every tile back as the level began. It is a move too, so a slip can be undone. */
  restart(): boolean {
    if (this.count === 0) return false;
    this.history.push({ before: this.turns.slice(), count: this.count });
    this.layout.pieces.forEach((piece, cell) => { this.turns[cell] = piece?.turn ?? 0; });
    this.count = 0;
    this.flow = spread(this.layout, this.turns);
    return true;
  }
}
