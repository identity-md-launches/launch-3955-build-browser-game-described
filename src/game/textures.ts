// Every surface is painted here, in code, when the game starts. Nothing is downloaded.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';

export interface Surface { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }

/** Small repeatable random numbers, so the bench is the same every visit. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiling noise, size x size values from 0 to 1, with its own number of cells across and down. */
function noise(size: number, across: number, down: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  const rand = makeRng(seed);
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o += 1) {
    const w = across << o;
    const h = down << o;
    const lattice = new Float32Array(w * h);
    for (let i = 0; i < lattice.length; i += 1) lattice[i] = rand();
    for (let y = 0; y < size; y += 1) {
      const fy = (y / size) * h;
      const y0 = Math.floor(fy) % h;
      const y1 = (y0 + 1) % h;
      let ty = fy - Math.floor(fy);
      ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x += 1) {
        const fx = (x / size) * w;
        const x0 = Math.floor(fx) % w;
        const x1 = (x0 + 1) % w;
        let tx = fx - Math.floor(fx);
        tx = tx * tx * (3 - 2 * tx);
        const a = lattice[y0 * w + x0];
        const b = lattice[y0 * w + x1];
        const c = lattice[y1 * w + x0];
        const d = lattice[y1 * w + x1];
        out[y * size + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i += 1) out[i] /= total;
  return out;
}

function finish(canvas: HTMLCanvasElement, colour: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return canvas.getContext('2d') as CanvasRenderingContext2D;
}

/** Fill a canvas pixel by pixel. paint returns red, green and blue from 0 to 255. */
function fill(canvas: HTMLCanvasElement, paint: (i: number) => readonly [number, number, number]): CanvasRenderingContext2D {
  const ctx = context(canvas);
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < canvas.width * canvas.height; i += 1) {
    const [r, g, b] = paint(i);
    image.data[i * 4] = r;
    image.data[i * 4 + 1] = g;
    image.data[i * 4 + 2] = b;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return ctx;
}

/** A grey relief, for bump maps: fine speckle over slower swells. */
export function grain(kit: Kit, seed: number, across: number, contrast: number): THREE.CanvasTexture {
  const size = 256;
  const field = noise(size, across, across, 3, seed);
  const canvas = kit.canvas2d(size, size);
  fill(canvas, (i) => {
    const v = 128 + (field[i] - 0.5) * 255 * contrast;
    return [v, v, v];
  });
  return finish(canvas, false);
}

/** The bench: six long planks of worn oak, running left to right. */
export function wood(kit: Kit): Surface {
  const size = 1024;
  const planks = 6;
  const long = noise(size, 3, 48, 4, 7);
  const slow = noise(size, 2, 9, 3, 19);
  const rand = makeRng(3);
  const tones = Array.from({ length: planks }, () => 0.86 + rand() * 0.24);
  const shade = (i: number): number => {
    const y = Math.floor(i / size);
    const rings = Math.sin((slow[i] * 9 + (y / size) * 22) * Math.PI) * 0.5 + 0.5;
    return (0.62 + long[i] * 0.5 + rings * 0.16) * tones[Math.min(planks - 1, Math.floor((y / size) * planks))];
  };
  const canvas = kit.canvas2d(size, size);
  const bumps = kit.canvas2d(size, size);
  const ctx = fill(canvas, (i) => {
    const v = shade(i);
    return [Math.min(255, 158 * v), Math.min(255, 104 * v), Math.min(255, 62 * v)];
  });
  const high = fill(bumps, (i) => {
    const v = 90 + shade(i) * 100;
    return [v, v, v];
  });
  for (let p = 0; p < planks; p += 1) {
    const y = (p / planks) * size;
    ctx.fillStyle = 'rgba(24, 12, 5, 0.85)';
    ctx.fillRect(0, y - 2, size, 4);
    high.fillStyle = '#000';
    high.fillRect(0, y - 3, size, 6);
    // Knots and old scorch marks from the soldering iron.
    for (let k = 0; k < 2; k += 1) {
      const x = rand() * size;
      const ky = y + (0.25 + rand() * 0.5) * (size / planks);
      const r = 6 + rand() * 12;
      const spot = ctx.createRadialGradient(x, ky, 1, x, ky, r * 2);
      spot.addColorStop(0, 'rgba(36, 17, 7, 0.75)');
      spot.addColorStop(1, 'rgba(36, 17, 7, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(x - r * 2, ky - r * 2, r * 4, r * 4);
    }
  }
  return { map: finish(canvas, true), bump: finish(bumps, false) };
}

/** The green board the tiles sit in, with etched traces and solder dots. */
export function boardFace(kit: Kit): Surface {
  const size = 512;
  const field = noise(size, 6, 6, 4, 41);
  const canvas = kit.canvas2d(size, size);
  const bumps = kit.canvas2d(size, size);
  const ctx = fill(canvas, (i) => {
    const v = 0.75 + field[i] * 0.5;
    return [18 * v, 58 * v, 48 * v];
  });
  const high = context(bumps);
  high.fillStyle = '#777';
  high.fillRect(0, 0, size, size);
  const rand = makeRng(23);
  ctx.strokeStyle = 'rgba(66, 128, 100, 0.55)';
  high.strokeStyle = '#aaa';
  ctx.lineWidth = 5;
  high.lineWidth = 5;
  for (let t = 0; t < 26; t += 1) {
    let x = Math.floor(rand() * 16) * 32 + 16;
    let y = Math.floor(rand() * 16) * 32 + 16;
    for (const pen of [ctx, high]) { pen.beginPath(); pen.moveTo(x, y); }
    for (let s = 0; s < 3; s += 1) {
      const reach = (1 + Math.floor(rand() * 3)) * 32;
      const way = Math.floor(rand() * 4);
      x += way === 0 ? reach : way === 1 ? -reach : way === 2 ? reach / 2 : 0;
      y += way === 2 ? reach / 2 : way === 3 ? reach : 0;
      for (const pen of [ctx, high]) pen.lineTo(x, y);
    }
    for (const pen of [ctx, high]) pen.stroke();
    ctx.fillStyle = '#b98f4c';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  return { map: finish(canvas, true), bump: finish(bumps, false) };
}

/** A tile's face: moulded slate with a lighter worn rim. bolted adds a screw to each corner. */
export function tileFace(kit: Kit, bolted: boolean): Surface {
  const size = 256;
  const field = noise(size, 5, 5, 5, bolted ? 61 : 53);
  const canvas = kit.canvas2d(size, size);
  const bumps = kit.canvas2d(size, size);
  const base: readonly [number, number, number] = bolted ? [44, 47, 54] : [78, 96, 108];
  const ctx = fill(canvas, (i) => {
    const v = 0.8 + field[i] * 0.4;
    return [base[0] * v, base[1] * v, base[2] * v];
  });
  const high = fill(bumps, (i) => {
    const v = 150 + (field[i] - 0.5) * 60;
    return [v, v, v];
  });
  ctx.strokeStyle = bolted ? 'rgba(140, 146, 158, 0.5)' : 'rgba(190, 210, 220, 0.6)';
  ctx.lineWidth = 5;
  ctx.strokeRect(13, 13, size - 26, size - 26);
  high.strokeStyle = '#444';
  high.lineWidth = 6;
  high.strokeRect(13, 13, size - 26, size - 26);
  if (bolted) {
    for (const [x, y] of [[36, 36], [220, 36], [36, 220], [220, 220]]) {
      ctx.fillStyle = '#a9adb6';
      ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#33363d';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 9); ctx.lineTo(x + 9, y + 9); ctx.stroke();
      high.fillStyle = '#eee';
      high.beginPath(); high.arc(x, y, 14, 0, Math.PI * 2); high.fill();
    }
  }
  return { map: finish(canvas, true), bump: finish(bumps, false) };
}

/** The wrapper round the battery: dark with a yellow band, a bolt and a plus. */
export function batteryWrap(kit: Kit): THREE.CanvasTexture {
  const canvas = kit.canvas2d(1024, 256);
  const field = noise(256, 8, 8, 3, 71);
  const ctx = context(canvas);
  ctx.fillStyle = '#23262e';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#c4622d';
  ctx.fillRect(0, 0, 1024, 74);
  ctx.fillStyle = '#e8dfca';
  ctx.fillRect(0, 74, 1024, 7);
  for (let k = 0; k < 4; k += 1) {
    const x = k * 256 + 128;
    ctx.fillStyle = '#e8dfca';
    ctx.beginPath();
    for (const [dx, dy] of [[12, 94], [-24, 178], [-2, 178], [-12, 244], [24, 152], [2, 152]]) ctx.lineTo(x + dx, dy);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + 88, 33, 34, 9);
    ctx.fillRect(x + 100, 20, 10, 34);
  }
  // Scuffs.
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 1024; x += 4) {
      const v = field[y * 256 + (x % 256)];
      if (v > 0.62) { ctx.fillStyle = `rgba(255, 250, 235, ${((v - 0.62) * 0.7).toFixed(3)})`; ctx.fillRect(x, y, 4, 4); }
    }
  }
  return finish(canvas, true);
}

/** A soft round glow, white in the middle. */
export function glow(kit: Kit): THREE.CanvasTexture {
  const canvas = kit.canvas2d(128, 128);
  const ctx = context(canvas);
  const spot = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  spot.addColorStop(0, 'rgba(255, 255, 255, 1)');
  spot.addColorStop(0.35, 'rgba(255, 255, 255, 0.4)');
  spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 128, 128);
  return finish(canvas, true);
}
