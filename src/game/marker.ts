// The frame round the tile the player is on.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { TILE_TOP } from './parts';
import { grain } from './textures';

const OUTER = 0.53;
const INNER = 0.455;

function square(path: THREE.Path, half: number, radius: number): void {
  path.moveTo(-half + radius, -half);
  path.lineTo(half - radius, -half);
  path.quadraticCurveTo(half, -half, half, -half + radius);
  path.lineTo(half, half - radius);
  path.quadraticCurveTo(half, half, half - radius, half);
  path.lineTo(-half + radius, half);
  path.quadraticCurveTo(-half, half, -half, half - radius);
  path.lineTo(-half, -half + radius);
  path.quadraticCurveTo(-half, -half, -half + radius, -half);
}

export class Marker {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;
  private bump = 0;

  constructor(kit: Kit) {
    const shape = new THREE.Shape();
    square(shape, OUTER, 0.12);
    const hole = new THREE.Path();
    square(hole, INNER, 0.08);
    shape.holes.push(hole);
    this.material = new THREE.MeshStandardMaterial({ color: 0x3f8ea8, emissive: 0x52cdf5, emissiveIntensity: 0.7, bumpMap: grain(kit, 171, 12, 0.3), bumpScale: 0.1, roughness: 0.35 });
    this.mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), this.material);
    this.mesh.castShadow = true;
  }

  /** Jump straight to a tile, at the start of a level. */
  place(x: number, z: number): void {
    this.mesh.position.set(x, TILE_TOP + 0.03, z);
  }

  press(): void {
    this.bump = 1;
  }

  update(dt: number, x: number, z: number, time: number, shown: boolean, calm: boolean): void {
    this.mesh.visible = shown;
    const ease = 1 - Math.exp(-dt * 26);
    this.mesh.position.x += (x - this.mesh.position.x) * ease;
    this.mesh.position.z += (z - this.mesh.position.z) * ease;
    this.bump = Math.max(0, this.bump - dt * 6);
    this.mesh.scale.setScalar(1 + this.bump * 0.07 + (calm ? 0 : Math.sin(time * 4) * 0.008));
    this.material.emissiveIntensity = 0.7 + this.bump * 0.9 + (calm ? 0 : Math.sin(time * 4) * 0.08);
  }
}
