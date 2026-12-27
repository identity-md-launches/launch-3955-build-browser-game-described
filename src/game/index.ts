// Spark Circuit: turn the wire tiles until Pikachu's spark reaches every bulb on
// the board at once.
//
// This file is the run: which level is up, what the player's moves do, and when it
// is won. The rules of a board are in rules.ts and the boards in levels.ts; board.ts,
// pikachu.ts, bench.ts and marker.ts are what is seen, sound.ts what is heard.
//
// Nothing is timed and nothing can be lost.
import * as THREE from 'three';
import type { Game, GameDefinition, InputState, Kit } from '../platform/kit/types';
import { buildBench } from './bench';
import { BoardView } from './board';
import { Cursor } from './controls';
import { Framing } from './framing';
import { LEVELS } from './levels';
import { Marker } from './marker';
import { createParts } from './parts';
import { createPicture } from './picture';
import { buildPikachu } from './pikachu';
import { Circuit } from './rules';
import { createSound } from './sound';
import { Sparks } from './sparks';

/** The points for a level: half for lighting it, half for wasting no turns. */
const LEVEL_POINTS = 500;
const TIDY_POINTS = 500;
const COST_OF_A_TURN = 20;
/** How long a lit board is enjoyed before the next one, and how soon a press may hurry it along. */
const ENJOY = 3;
const SKIP_AFTER = 1;
const LEAVE_BEFORE = 0.45;

function setup(kit: Kit): Game {
  const scene = new THREE.Scene();
  kit.renderer.toneMappingExposure = 1.08;
  const framing = new Framing();
  const camera = framing.camera;
  const parts = createParts(kit);
  const bench = buildBench(kit, scene, parts);
  const sparks = new Sparks(kit.quality === 'low' ? 160 : 400);
  const marker = new Marker(kit);
  const pikachu = buildPikachu(kit);
  const sound = createSound(kit);
  const cursor = new Cursor();
  scene.add(sparks.points, marker.mesh, pikachu.group);

  let index = 0;
  let circuit = new Circuit(LEVELS[0].layout);
  let board: BoardView | null = null;
  /** Seconds since the board was solved, or -1 while it is not. */
  let lit = -1;
  let cheered = false;
  let solved = 0;
  let score = 0;
  let turns = 0;
  let undos = 0;
  let restarts = 0;
  let running = false;
  /** Whether the opening hint was said: it waits for the first frame, which knows what the player is using. */
  let greeted = false;
  /** Said once a level: it is worth knowing, not worth hearing every time. */
  let toldOfDiode = false;
  let time = 0;
  const cheek = new THREE.Vector3();
  const buffer = new THREE.Vector2();

  const cell = (): number => cursor.y * circuit.layout.width + cursor.x;
  const howTo = (input: InputState): string => {
    if (input.device === 'touch') return 'Drag to pick a tile, then tap Turn.';
    if (input.device === 'gamepad') return 'Pick a tile with the stick and press A to turn it.';
    return 'Pick a tile with the mouse or arrow keys, then click or press Space to turn it.';
  };

  const readouts = (): void => {
    const { lit: burning, bulbs, dark, spoiled } = circuit.flow;
    kit.hud.objective(`Level ${index + 1} of ${LEVELS.length}: light ${bulbs} bulbs${dark > 0 ? `, keep ${dark} dark` : ''}`);
    kit.hud.counter('bulbs', 'Bulbs lit', `${burning} / ${bulbs}`);
    kit.hud.counter('dark', 'Kept dark', dark > 0 ? `${dark - spoiled} / ${dark}` : null);
    kit.hud.counter('turns', 'Turns', String(circuit.count));
    kit.hud.counter('score', 'Score', String(score));
  };

  /** The kit lists read-outs in the order they were first given, so each level gives them afresh. */
  const clearReadouts = (): void => {
    for (const id of ['bulbs', 'dark', 'turns', 'score']) kit.hud.counter(id, '', null);
  };

  const open = (next: number, snap: boolean): void => {
    clearReadouts();
    index = next;
    lit = -1;
    cheered = false;
    toldOfDiode = false;
    circuit = new Circuit(LEVELS[index].layout);
    board?.dispose();
    board = new BoardView(circuit.layout, circuit.turns, circuit.flow, parts, sparks, {
      lit: (burning) => { if (running) sound.ring(burning); },
      spoiled: () => {
        if (!running) return;
        sound.play('spoiled');
        kit.hud.say(circuit.flow.lit === circuit.flow.bulbs ? 'Every bulb is lit, but a caged one is too.' : 'A caged bulb is lit. Turn the spark away from it.', 3.5);
      },
      blocked: () => {
        if (!running) return;
        sound.play('blocked');
        if (!toldOfDiode) kit.hud.say('The spark ran into the wrong end of a diode.', 3.5);
        toldOfDiode = true;
      },
    });
    scene.add(board.group);
    bench.arrange(circuit.layout);
    pikachu.group.position.copy(bench.stand);
    pikachu.group.rotation.y = 0.42;
    const { width, height, feed } = circuit.layout;
    cursor.place(feed.x, feed.y, width, height);
    marker.place(board.xOf(cell()), board.zOf(cell()));
    // The corners of the board, and a box round Pikachu with room to hop.
    const w = width / 2 + 0.25;
    const h = height / 2 + 0.25;
    const { x, y, z } = bench.stand;
    framing.hold([
      new THREE.Vector3(-w, 0.3, -h), new THREE.Vector3(w, 0.3, -h), new THREE.Vector3(-w, 0, h), new THREE.Vector3(w, 0, h),
      new THREE.Vector3(x - 0.7, 0, z + 0.6), new THREE.Vector3(x - 0.75, y + 1.2, z), new THREE.Vector3(x, y + 2.38, z - 0.25),
    ], snap);
  };

  /** The tiles moved: show it, and see whether that was the last of it. */
  const settle = (): void => {
    board?.show(circuit.turns, circuit.flow);
    readouts();
    pikachu.notice();
    if (!circuit.solved) return;
    lit = 0;
    solved += 1;
    score += LEVEL_POINTS + Math.max(0, TIDY_POINTS - Math.max(0, circuit.count - LEVELS[index].par) * COST_OF_A_TURN);
    turns += circuit.count;
    readouts();
  };

  /** The press on this tile did nothing: say so, and why if there is a reason worth giving. */
  const refuse = (): void => {
    sound.play('refuse');
    marker.refuse();
    board?.refuse(cell());
    const piece = circuit.layout.pieces[cell()];
    if (!piece) return;
    if (piece.links > 0) kit.hud.say(piece.links > 2 ? 'Bolted down. Either switch turns this tile.' : 'Bolted down. The switch with the same mark turns this tile.', 3);
    else if (piece.kind === 'diode') kit.hud.say('Bolted down. This diode stays as it is.', 3);
    else kit.hud.say('Bulbs are bolted down. Bring the wire to them.', 3);
  };

  const turn = (): void => {
    marker.press();
    if (!circuit.turn(cell())) { refuse(); return; }
    const piece = circuit.layout.pieces[cell()];
    if (piece && piece.kind === 'switch') { sound.play('switch'); board?.flash(piece.links); } else sound.play('turn');
    settle();
  };

  const finish = (): void => {
    running = false;
    const fewest = LEVELS.reduce((sum, level) => sum + level.par, 0);
    pikachu.cheer();
    kit.end({
      won: true,
      title: 'Every board is lit',
      reason: turns === fewest ? 'Not one turn wasted. Pikachu could not have wired it better.' : 'Pikachu got the spark to every bulb on the bench.',
      results: [
        { label: 'Boards lit', value: `${solved} of ${LEVELS.length}` },
        { label: 'Turns', value: String(turns) },
        { label: 'Fewest possible', value: String(fewest) },
        { label: 'Undos', value: String(undos) },
        { label: 'Restarts', value: String(restarts) },
      ],
    });
  };

  /** A board is solved: let the spark get there, cheer, then go on. */
  const celebrate = (dt: number, hurry: boolean): void => {
    const before = lit;
    lit += dt;
    if (hurry && lit > SKIP_AFTER && lit < ENJOY - LEAVE_BEFORE) lit = ENJOY - LEAVE_BEFORE;
    const last = solved === LEVELS.length;
    if (!cheered && lit > 0.55) {
      cheered = true;
      pikachu.cheer();
      sound.play('solve');
      sound.cheer();
      const { par } = LEVELS[index];
      kit.hud.say(circuit.count <= par ? `Every bulb is lit, in the fewest turns there are: ${par}!` : `Every bulb is lit! ${circuit.count} turns. The fewest is ${par}.`, 2.4);
    }
    if (!last && before < ENJOY - LEAVE_BEFORE && lit >= ENJOY - LEAVE_BEFORE) board?.leave();
    if (lit < ENJOY) return;
    if (last) { finish(); return; }
    pikachu.calmDown();
    open(index + 1, false);
    readouts();
    kit.hud.say(LEVELS[index].hint, 8);
  };

  /** Everything that moves whether or not a run is being played. */
  const animate = (dt: number): void => {
    time += dt;
    const calm = kit.reducedMotion;
    const { bulbs, depth } = circuit.flow;
    board?.update(dt, time, calm);
    if (board) {
      const x = board.xOf(cell()) + cursor.leanX * 0.22;
      const z = board.zOf(cell()) + cursor.leanY * 0.22;
      marker.update(dt, x, z, time, running && lit < 0 && board.laid, calm);
      pikachu.watch(x, z);
      board.point(running && lit < 0 ? cell() : -1);
      bench.shine(board.burning());
    }
    pikachu.update(dt, time, calm);
    if (!calm && Math.random() < dt * (pikachu.cheering ? 14 : 0.7)) {
      pikachu.cheeks[Math.random() < 0.5 ? 0 : 1].getWorldPosition(cheek);
      sparks.burst(cheek.x, cheek.y, cheek.z, pikachu.cheering ? 5 : 3, 1.8, 0.35, 0.09);
    }
    kit.renderer.getDrawingBufferSize(buffer);
    sparks.update(dt, buffer.y, camera.fov);
    framing.update(dt, kit.hud.layout(), !running);
    sound.update(dt, circuit.flow.lit / bulbs, depth.filter((d) => d >= 0).length / depth.length);
  };

  open(0, true);

  return {
    scene,
    camera,
    render: createPicture(kit, scene, camera),
    start() {
      solved = 0;
      score = 0;
      turns = 0;
      undos = 0;
      restarts = 0;
      running = true;
      sparks.clear();
      pikachu.calmDown();
      open(0, true);
      readouts();
      greeted = false;
    },
    update(dt, input) {
      if (!greeted) {
        greeted = true;
        kit.hud.say(`${LEVELS[0].hint} ${howTo(input)}`, 10);
      }
      const moved = cursor.update(dt, input);
      const press = cursor.presses(input);
      if (lit >= 0) {
        celebrate(dt, press.turn);
      } else {
        if (moved) sound.play('step');
        if (press.turn) {
          turn();
        } else if (press.undo) {
          if (circuit.undo()) { undos += 1; sound.play('undo'); settle(); } else { sound.play('refuse'); marker.refuse(); }
        } else if (press.restart) {
          if (circuit.restart()) { restarts += 1; sound.play('restart'); settle(); } else { sound.play('refuse'); marker.refuse(); }
        }
      }
      animate(dt);
    },
    idle(dt) {
      // Quitting to the title leaves the run where it was; nothing on the bench is in play until the next one.
      running = false;
      animate(dt);
    },
    snapshot() {
      return {
        score,
        progress: solved / LEVELS.length,
        health: 1,
        stats: {
          level: index + 1,
          levels: LEVELS.length,
          solved,
          moves: circuit.count,
          totalMoves: turns + (lit < 0 ? circuit.count : 0),
          fewestMoves: LEVELS[index].par,
          bulbs: circuit.flow.bulbs,
          bulbsLit: circuit.flow.lit,
          bulbsToKeepDark: circuit.flow.dark,
          bulbsSpoiled: circuit.flow.spoiled,
          undos,
          restarts,
        },
      };
    },
  };
}

export const gameDefinition: GameDefinition = {
  title: 'Spark Circuit',
  tagline: 'A wiring puzzle with Pikachu',
  briefing: 'Pikachu stands on the battery, ready to go. Turn the wire tiles until the spark reaches every bulb on the board at once. There is no clock and no way to lose, and any move can be taken back.',
  theme: { accent: '#ffcf33', ink: '#fbf3e4', surface: '#1b120b' },
  actions: { primary: 'Turn', secondary: 'Undo', use: 'Restart' },
  setup,
};
