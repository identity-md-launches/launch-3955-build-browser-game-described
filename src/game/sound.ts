// Every sound is made here from oscillators and noise: a quiet bench with a slow
// plucked tune that fills out as bulbs light, the hum of the live wire, and an
// effect for each thing the player does. All of it goes to the kit's output.
import type { Kit } from '../platform/kit/types';

export type SoundName = 'step' | 'turn' | 'refuse' | 'undo' | 'restart' | 'solve' | 'switch' | 'blocked' | 'spoiled';

export interface Sound {
  play(name: SoundName): void;
  /** A bulb lights: each one that burns rings a note higher. */
  ring(burning: number): void;
  /** Pikachu's cheer. */
  cheer(): void;
  /** lit is the share of bulbs that burn, live how much of the board carries the spark, both 0 to 1. */
  update(dt: number, lit: number, live: number): void;
}

const ROOT = 196; // G below middle C
const note = (steps: number): number => ROOT * Math.pow(2, steps / 12);
const SCALE: readonly number[] = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
/** Four slow bars, as steps above the root: home, the sixth, the fourth, the fifth. */
const BARS: ReadonlyArray<readonly number[]> = [[-12, 0, 4, 7], [-15, 0, 4, 9], [-19, 0, 5, 9], [-17, 2, 7, 11]];
const BEAT = 0.42;

export function createSound(kit: Kit): Sound {
  const { ctx, out } = kit.audio;

  // A small wooden room.
  const seconds = 1.5;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3.6);
  }
  const room = ctx.createConvolver();
  room.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.28;
  room.connect(wet).connect(out);
  const bus = ctx.createGain();
  bus.gain.value = 0.9;
  bus.connect(out);
  bus.connect(room);

  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const hissData = hiss.getChannelData(0);
  for (let i = 0; i < hissData.length; i += 1) hissData[i] = Math.random() * 2 - 1;

  // The live wire: a mains hum with a little fizz on top.
  const hum = ctx.createGain();
  hum.gain.value = 0;
  hum.connect(out);
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 320;
  low.connect(hum);
  for (const [frequency, level] of [[98, 0.5], [98.6, 0.35], [196, 0.2]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = level;
    osc.connect(gain).connect(low);
    osc.start();
  }

  const tone = (frequency: number, at: number, length: number, level: number, type: OscillatorType, slideTo = frequency): void => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, at);
    if (slideTo !== frequency) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.02);
  };
  const tick = (at: number, length: number, level: number, frequency: number, q: number): void => {
    const source = ctx.createBufferSource();
    source.buffer = hiss;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = frequency;
    band.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(band).connect(gain).connect(bus);
    source.start(at, Math.random() * 0.5, length + 0.02);
  };
  /** A plucked bar: the note and a bright partial that dies first. */
  const pluck = (steps: number, at: number, level: number): void => {
    tone(note(steps), at, 1.1, level, 'sine');
    tone(note(steps) * 3.01, at, 0.22, level * 0.3, 'sine');
  };
  /** One small bright syllable: a buzz through two mouth shapes. */
  const syllable = (at: number, length: number, from: number, to: number, mouth: readonly [number, number]): void => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.linearRampToValueAtTime(to, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
    gain.gain.setValueAtTime(0.5, at + length * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    for (const frequency of mouth) {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = frequency;
      band.Q.value = 7;
      osc.connect(band).connect(gain);
    }
    gain.connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.02);
  };

  let nextBeat = 0;
  let beat = 0;

  return {
    play(name) {
      const t = ctx.currentTime;
      if (name === 'step') tick(t, 0.03, 0.12, 2600, 2);
      else if (name === 'turn') { tick(t, 0.04, 0.5, 1500, 1.4); tick(t + 0.075, 0.05, 0.65, 620, 1.2); tone(150, t + 0.07, 0.09, 0.22, 'triangle', 90); }
      else if (name === 'switch') { tick(t, 0.05, 0.6, 900, 1.6); tone(110, t, 0.16, 0.3, 'triangle', 62); for (let i = 0; i < 3; i += 1) tick(t + 0.08 + i * 0.035, 0.04, 0.45, 1300 - i * 260, 1.6); tone(330, t + 0.09, 0.14, 0.08, 'triangle', 440); }
      else if (name === 'blocked') { tick(t + 0.12, 0.16, 0.35, 2400, 5); tone(233, t + 0.12, 0.2, 0.09, 'sawtooth', 116); }
      else if (name === 'spoiled') { tone(155, t, 0.42, 0.15, 'sawtooth', 146); tone(164, t, 0.42, 0.15, 'sawtooth', 155); tick(t, 0.2, 0.3, 700, 2); }
      else if (name === 'refuse') { tone(130, t, 0.1, 0.22, 'square', 98); tick(t, 0.05, 0.3, 380, 1); }
      else if (name === 'undo') { tick(t, 0.04, 0.4, 700, 1.4); tick(t + 0.07, 0.04, 0.4, 1500, 1.4); tone(420, t, 0.13, 0.1, 'triangle', 280); }
      else if (name === 'restart') { for (let i = 0; i < 5; i += 1) tick(t + i * 0.045, 0.05, 0.4, 1700 - i * 240, 1.4); tone(520, t, 0.3, 0.12, 'triangle', 170); }
      else { [0, 4, 7, 12, 16, 19, 24].forEach((steps, i) => { pluck(steps + 12, t + i * 0.075, 0.2); }); [0, 4, 7, 12].forEach((steps) => { tone(note(steps), t + 0.55, 1.9, 0.11, 'triangle'); }); }
    },
    ring(burning) {
      const t = ctx.currentTime;
      const steps = SCALE[Math.min(SCALE.length - 1, 2 + burning)] + 12;
      pluck(steps, t, 0.3);
      tick(t, 0.12, 0.3, 5200, 3);
    },
    cheer() {
      const t = ctx.currentTime + 0.12;
      const pi: readonly [number, number] = [420, 2900];
      const ka: readonly [number, number] = [980, 1750];
      const chu: readonly [number, number] = [460, 1350];
      syllable(t, 0.11, 640, 700, pi);
      syllable(t + 0.15, 0.12, 600, 640, ka);
      syllable(t + 0.4, 0.11, 700, 780, pi);
      syllable(t + 0.55, 0.12, 660, 720, ka);
      syllable(t + 0.71, 0.46, 640, 900, chu);
    },
    update(dt, lit, live) {
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;
      hum.gain.setTargetAtTime(0.012 + live * 0.022, now, 0.12);
      if (nextBeat < now) nextBeat = now + 0.05;
      // Look a little ahead, so a slow frame never drops a note.
      while (nextBeat < now + 0.12 + dt) {
        const bar = BARS[Math.floor(beat / 8) % BARS.length];
        const place = beat % 8;
        if (place === 0) { tone(note(bar[0]), nextBeat, 2.6, 0.13, 'triangle'); tone(note(bar[0] + 12), nextBeat, 2.8, 0.05, 'sine'); }
        const chance = place % 2 === 0 ? 0.5 + lit * 0.4 : 0.12 + lit * 0.45;
        if (Math.random() < chance) pluck(bar[1 + Math.floor(Math.random() * 3)] + (Math.random() < 0.3 + lit * 0.3 ? 12 : 0), nextBeat, 0.055 + lit * 0.03);
        nextBeat += BEAT;
        beat += 1;
      }
    },
  };
}
