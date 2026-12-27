// The shapes and materials the board is made from, built once and shared by every level.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Kit } from '../platform/kit/types';
import type { Kind } from './rules';
import { boardFace, glow, grain, tileFace } from './textures';

/** Heights on the board, from the bench up. */
export const BOARD_TOP = 0.2;
export const TILE_TOP = 0.38;
export const WIRE_Y = 0.4;

const TILE = 0.93;
const WIRE = 0.062;

export interface Parts {
  /** The wire of each piece before it is turned, lying at WIRE_Y. */
  readonly wire: Record<Kind, THREE.BufferGeometry>;
  readonly tile: THREE.BufferGeometry;
  readonly socket: THREE.BufferGeometry;
  readonly glass: THREE.BufferGeometry;
  readonly filament: THREE.BufferGeometry;
  readonly halo: THREE.BufferGeometry;
  readonly loose: THREE.MeshStandardMaterial;
  readonly bolted: THREE.MeshStandardMaterial;
  readonly brass: THREE.MeshStandardMaterial;
  readonly board: THREE.MeshStandardMaterial;
  readonly rail: THREE.MeshStandardMaterial;
  /** Copper that can be made to glow. Cloned for each piece, so each lights by itself. */
  readonly copper: THREE.MeshStandardMaterial;
  readonly bulb: THREE.MeshStandardMaterial;
  readonly haloLight: THREE.MeshBasicMaterial;
}

/** A wire from the middle of the tile to one side, with the contact it ends in. */
function leg(side: number): THREE.BufferGeometry[] {
  const reach = TILE / 2;
  const rod = new THREE.CylinderGeometry(WIRE, WIRE, reach, 12).rotateX(Math.PI / 2).translate(0, 0, -reach / 2);
  return [rod.rotateY(-side * Math.PI / 2), contact(side)];
}

function contact(side: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(0.2, 0.09, 0.09).translate(0, 0, -(TILE / 2 - 0.03)).rotateY(-side * Math.PI / 2);
}

function joined(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Boxes and tubes carry an index; merging needs all or none to.
  const merged = mergeGeometries(pieces.map((piece) => piece.toNonIndexed()));
  merged.translate(0, WIRE_Y, 0);
  return merged;
}

function bend(): THREE.BufferGeometry {
  // A quarter ring about the tile's far right corner, from the far side round to the right one.
  return new THREE.TorusGeometry(0.5, WIRE, 12, 18, Math.PI / 2).rotateX(Math.PI / 2).rotateY(-Math.PI / 2).translate(0.5, 0, -0.5).scale(TILE, 1, TILE);
}

export function createParts(kit: Kit): Parts {
  const loose = tileFace(kit, false);
  const bolted = tileFace(kit, true);
  const board = boardFace(kit);
  board.map.repeat.set(0.25, 0.25);
  board.bump.repeat.set(0.25, 0.25);
  const brushed = grain(kit, 83, 24, 0.7);
  const hub = new THREE.CylinderGeometry(0.17, 0.2, 0.12, 24);
  return {
    wire: {
      straight: joined([...leg(0), ...leg(2)]),
      bend: joined([bend(), contact(0), contact(1)]),
      splitter: joined([...leg(3), ...leg(0), ...leg(1), hub]),
      bulb: joined(leg(0)),
      lamp: joined([...leg(0), ...leg(2)]),
    },
    tile: new RoundedBoxGeometry(TILE, TILE_TOP - BOARD_TOP + 0.04, TILE, 3, 0.045).translate(0, (TILE_TOP + BOARD_TOP - 0.04) / 2, 0),
    socket: new THREE.CylinderGeometry(0.19, 0.23, 0.2, 28).translate(0, TILE_TOP + 0.1, 0),
    glass: new THREE.LatheGeometry([[0.001, 0.5], [0.12, 0.485], [0.22, 0.42], [0.265, 0.31], [0.25, 0.19], [0.19, 0.09], [0.15, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 32).translate(0, TILE_TOP + 0.17, 0),
    filament: new THREE.TorusGeometry(0.085, 0.02, 8, 24).rotateX(Math.PI / 2).translate(0, TILE_TOP + 0.44, 0),
    halo: new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2),
    loose: new THREE.MeshStandardMaterial({ map: loose.map, bumpMap: loose.bump, bumpScale: 1.2, roughness: 0.62, metalness: 0.05 }),
    bolted: new THREE.MeshStandardMaterial({ map: bolted.map, bumpMap: bolted.bump, bumpScale: 1.6, roughness: 0.5, metalness: 0.45 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a45a, bumpMap: brushed, bumpScale: 0.5, roughness: 0.36, metalness: 0.9 }),
    board: new THREE.MeshStandardMaterial({ map: board.map, bumpMap: board.bump, bumpScale: 1, roughness: 0.55, metalness: 0.1 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x2b2f36, bumpMap: brushed, bumpScale: 0.8, roughness: 0.48, metalness: 0.6 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xc27a48, bumpMap: brushed, bumpScale: 0.4, roughness: 0.38, metalness: 0.75, emissive: 0xffa010, emissiveIntensity: 0 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xdfe8ea, bumpMap: brushed, bumpScale: 0.1, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.42, emissive: 0xffc53d, emissiveIntensity: 0 }),
    haloLight: new THREE.MeshBasicMaterial({ map: glow(kit), color: 0xffb93a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
}
