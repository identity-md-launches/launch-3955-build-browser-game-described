// The workbench: the planks, the lamp over them, the battery Pikachu stands on with
// its lead to the board, and the tools left lying round the edge.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Kit } from '../platform/kit/types';
import type { Glow } from './board';
import type { Parts } from './parts';
import { BOARD_TOP, WIRE_Y } from './parts';
import { STEP_X, STEP_Y, type Layout } from './rules';
import { batteryWrap, grain, makeRng, wood } from './textures';

export const BATTERY_TOP = 0.86;
const BATTERY_RADIUS = 0.62;
/** From the edge of the board to the middle of the battery. */
const BATTERY_GAP = 1.12;
/** Bulbs that throw real light. The glow round each one is drawn whatever the number. */
const LAMPS = 4;
const LAMPS_HIGH = 6;
/** Wide enough that its edge stays out of the picture when the largest board is shown small behind a menu. */
const BENCH = 112;

export interface Bench {
  /** The middle of the battery's top, where Pikachu stands. */
  readonly stand: THREE.Vector3;
  /** Set the battery, its lead and the tools round a board. */
  arrange(layout: Layout): void;
  /** Light the bench from the bulbs that burn. */
  shine(bulbs: readonly Glow[]): void;
}

export function buildBench(kit: Kit, scene: THREE.Scene, parts: Parts): Bench {
  scene.background = new THREE.Color(0x120c08);
  const generator = new THREE.PMREMGenerator(kit.renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  generator.dispose();

  const planks = wood(kit);
  planks.map.repeat.set(BENCH / 16, BENCH / 16);
  planks.bump.repeat.set(BENCH / 16, BENCH / 16);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BENCH, BENCH).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: planks.map, bumpMap: planks.bump, bumpScale: 2.2, roughness: 0.74 }));
  top.receiveShadow = true;
  scene.add(top);

  // One warm lamp over the bench, up and to the left, that falls away towards the corners.
  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x3a2414, 0.55));
  const lamp = new THREE.SpotLight(0xffe2b8, 640, 60, 0.52, 0.85, 2);
  lamp.position.set(-6, 15, 5);
  lamp.target.position.set(0, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(kit.quality === 'high' ? 2048 : 1024);
  lamp.shadow.camera.near = 6;
  lamp.shadow.camera.far = 32;
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.02;
  scene.add(lamp, lamp.target);
  // The number of lights never changes, so no level makes the shaders build again.
  const glows = Array.from({ length: kit.quality === 'high' ? LAMPS_HIGH : LAMPS }, () => {
    const light = new THREE.PointLight(0xffb84a, 0, 5, 1.8);
    light.position.y = 1.1;
    scene.add(light);
    return light;
  });

  const cast = (mesh: THREE.Mesh, parent: THREE.Object3D): THREE.Mesh => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const battery = new THREE.Group();
  scene.add(battery);
  const brushed = grain(kit, 131, 18, 0.6);
  const wrap = new THREE.MeshStandardMaterial({ map: batteryWrap(kit), bumpMap: brushed, bumpScale: 0.3, roughness: 0.42, metalness: 0.25 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec6, bumpMap: brushed, bumpScale: 0.6, roughness: 0.34, metalness: 0.9 });
  cast(new THREE.Mesh(new THREE.CylinderGeometry(BATTERY_RADIUS, BATTERY_RADIUS, 0.7, 48, 1, true), wrap), battery).position.y = 0.41;
  for (const y of [0.05, 0.77]) cast(new THREE.Mesh(new THREE.CylinderGeometry(BATTERY_RADIUS + 0.012, BATTERY_RADIUS + 0.012, 0.06, 48), steel), battery).position.y = y;
  cast(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.07, 48), parts.brass), battery).position.y = BATTERY_TOP - 0.035;

  // The lead is always live: Pikachu never lets go of it.
  const live = parts.copper.clone();
  live.emissiveIntensity = 1.4;
  const rubber = new THREE.MeshStandardMaterial({ color: 0x9c2b20, bumpMap: brushed, bumpScale: 0.3, roughness: 0.6 });
  const lead = cast(new THREE.Mesh(new THREE.BufferGeometry(), rubber), scene);
  const plug = cast(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.26), live), scene);

  const tools = buildTools(kit, parts, steel);
  scene.add(...tools);

  const stand = new THREE.Vector3();
  return {
    stand,
    arrange(layout) {
      const { x, y, side } = layout.feed;
      const outX = STEP_X[side];
      const outZ = STEP_Y[side];
      const edgeX = x - (layout.width - 1) / 2 + outX * 0.5;
      const edgeZ = y - (layout.height - 1) / 2 + outZ * 0.5;
      stand.set(edgeX + outX * BATTERY_GAP, BATTERY_TOP, edgeZ + outZ * BATTERY_GAP);
      battery.position.set(stand.x, 0, stand.z);
      battery.rotation.y = 0.5;
      plug.position.set(edgeX + outX * 0.13, WIRE_Y - 0.02, edgeZ + outZ * 0.13);
      plug.rotation.y = -side * Math.PI / 2 + Math.PI / 2;
      const from = new THREE.Vector3(stand.x - outX * (BATTERY_RADIUS - 0.04), 0.76, stand.z - outZ * (BATTERY_RADIUS - 0.04) + 0.1);
      const curve = new THREE.CatmullRomCurve3([
        from,
        new THREE.Vector3(from.x - outX * 0.14, 0.82, from.z + 0.06),
        new THREE.Vector3(edgeX + outX * 0.3, 0.56, edgeZ + outZ * 0.3 + 0.05),
        new THREE.Vector3(edgeX + outX * 0.12, WIRE_Y, edgeZ + outZ * 0.12),
      ]);
      lead.geometry.dispose();
      lead.geometry = new THREE.TubeGeometry(curve, 24, 0.055, 10);
      // The tools keep clear of the board and of Pikachu.
      const w = layout.width / 2;
      const h = layout.height / 2;
      const [spool, driver, ...bits] = tools;
      spool.position.set(w + 1.7, 0, -h + 0.7);
      driver.position.set(w + 1.75, 0, h - 1.1);
      const rand = makeRng(layout.width * 31 + layout.height);
      bits.forEach((bit, i) => {
        const left = i % 2 === 0;
        bit.position.set((left ? -1 : 1) * (w + (left ? 2.9 : 2.6) + rand() * 1.6), 0, (rand() * 2 - 1) * (h + 0.3));
        bit.rotation.y = rand() * Math.PI * 2;
      });
    },
    shine(bulbs) {
      glows.forEach((light, i) => {
        const bulb = i < bulbs.length ? bulbs[i] : null;
        light.intensity = bulb ? bulb.glow * 3.2 : 0;
        if (!bulb) return;
        light.color.setHex(bulb.red ? 0xff3a1c : 0xffb84a);
        light.position.set(bulb.x, BOARD_TOP + 0.95, bulb.z);
      });
    },
  };
}

/** A spool of wire, a screwdriver, and loose screws and resistors. */
function buildTools(kit: Kit, parts: Parts, steel: THREE.Material): THREE.Group[] {
  const rough = grain(kit, 149, 30, 0.7);
  const paint = (color: number, roughness: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, bumpMap: rough, bumpScale: 0.5, roughness });
  const make = (pieces: Array<[THREE.BufferGeometry, THREE.Material]>): THREE.Group => {
    const group = new THREE.Group();
    for (const [geometry, material] of pieces) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  };

  const card = paint(0xb08d62, 0.85);
  const coil: Array<[THREE.BufferGeometry, THREE.Material]> = [
    [new THREE.CylinderGeometry(0.7, 0.7, 0.07, 40).translate(0, 0.035, 0), card],
    [new THREE.CylinderGeometry(0.7, 0.7, 0.07, 40).translate(0, 0.7, 0), card],
    [new THREE.CylinderGeometry(0.16, 0.16, 0.03, 24).translate(0, 0.74, 0), paint(0x1a1512, 0.9)],
  ];
  for (let i = 0; i < 6; i += 1) coil.push([new THREE.TorusGeometry(0.52, 0.055, 8, 40).rotateX(Math.PI / 2).translate(0, 0.13 + i * 0.1, 0), parts.copper]);
  const spool = make(coil);

  const handle = [[0.001, 0], [0.13, 0.01], [0.17, 0.1], [0.15, 0.3], [0.17, 0.75], [0.14, 0.92], [0.09, 1], [0.001, 1]].map(([r, y]) => new THREE.Vector2(r, y));
  const driver = make([
    [new THREE.LatheGeometry(handle, 8).rotateZ(Math.PI / 2).translate(0, 0.17, 0), paint(0x1f6f8b, 0.4)],
    [new THREE.CylinderGeometry(0.045, 0.045, 1.3, 16).rotateZ(Math.PI / 2).translate(0.64, 0.17, 0), steel],
    [new THREE.BoxGeometry(0.2, 0.03, 0.11).translate(1.36, 0.17, 0), steel],
  ]);
  driver.rotation.y = 1.15;

  const bits: THREE.Group[] = [];
  for (let i = 0; i < 8; i += 1) {
    if (i % 4 < 2) {
      bits.push(make([
        [new THREE.CylinderGeometry(0.1, 0.07, 0.06, 18).rotateZ(Math.PI / 2).translate(-0.16, 0.1, 0), steel],
        [new THREE.CylinderGeometry(0.035, 0.03, 0.32, 10).rotateZ(Math.PI / 2).translate(0.02, 0.09, 0), steel],
      ]));
    } else {
      const bands = [0x7a3b12, 0x111111, 0xc0392b].map((color, k): [THREE.BufferGeometry, THREE.Material] => [new THREE.CylinderGeometry(0.083, 0.083, 0.035, 18).rotateZ(Math.PI / 2).translate(-0.09 + k * 0.08, 0.085, 0), paint(color, 0.6)]);
      bits.push(make([
        [new THREE.CapsuleGeometry(0.08, 0.26, 6, 16).rotateZ(Math.PI / 2).translate(0, 0.085, 0), paint(0xd2b98b, 0.6)],
        [new THREE.CylinderGeometry(0.014, 0.014, 0.9, 6).rotateZ(Math.PI / 2).translate(0, 0.085, 0), steel],
        ...bands,
      ]));
    }
  }
  return [spool, driver, ...bits];
}
