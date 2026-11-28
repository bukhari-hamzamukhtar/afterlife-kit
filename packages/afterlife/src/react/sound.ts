/**
 * Afterlife sound engine: every effect is synthesised with Web Audio at runtime.
 * No audio files (so it works offline and has no licensing questions), one shared context,
 * unlocked on the first user gesture, and a single persisted mute switch.
 */
import { useSyncExternalStore } from "react";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
const KEY = "afterlife:sound";
const subs = new Set<() => void>();
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
})();

function ac(): AudioContext | null {
  if (typeof window === "undefined" || !enabled) return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

if (typeof window !== "undefined") {
  const unlock = () => {
    ac();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/* ---------------- building blocks ---------------- */
function env(g: GainNode, t: number, a: number, peak: number, d: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(freq: number, dur: number, type: OscillatorType = "sine", peak = 0.3, at = 0, glideTo?: number, dest?: AudioNode) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  env(g, t, 0.008, peak, dur);
  o.connect(g).connect(dest ?? master);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function noise(dur: number, filter: BiquadFilterType, f0: number, f1: number, peak = 0.3, at = 0, q = 1) {
  const c = ac();
  if (!c || !master || !noiseBuf) return;
  const t = c.currentTime + at;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const bq = c.createBiquadFilter();
  bq.type = filter;
  bq.Q.value = q;
  bq.frequency.setValueAtTime(f0, t);
  bq.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  env(g, t, dur * 0.25, peak, dur * 0.75);
  s.connect(bq).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}

/* ---------------- the effects ---------------- */
export const sfx = {
  /** Air moving past: transitions, swipes. */
  whoosh: (dur = 0.55) => noise(dur, "bandpass", 300, 2600, 0.35, 0, 0.8),
  /** Deep swoosh for long scene transitions. */
  swoop: () => {
    noise(0.9, "bandpass", 2400, 180, 0.4, 0, 0.6);
    tone(90, 0.8, "sine", 0.25, 0.05, 45);
  },
  /** Soft UI tap. */
  tick: () => tone(1800, 0.04, "triangle", 0.12),
  pop: () => tone(520, 0.12, "sine", 0.3, 0, 900),
  /** Success: a little haunted music-box arpeggio. */
  chime: () => [880, 1109, 1319, 1760].forEach((f, i) => tone(f, 0.5, "sine", 0.14, i * 0.07)),
  /** Money in: two bright coins. */
  coin: () => {
    tone(1976, 0.09, "square", 0.08);
    tone(2637, 0.35, "square", 0.08, 0.08);
  },
  /** Door creak for sheets and dialogs. */
  creak: () => {
    const c = ac();
    if (!c || !master) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(140, t);
    o.frequency.linearRampToValueAtTime(320, t + 0.5);
    o.frequency.linearRampToValueAtTime(190, t + 0.75);
    const lfo = c.createOscillator();
    lfo.frequency.value = 38;
    const lg = c.createGain();
    lg.gain.value = 40;
    lfo.connect(lg).connect(o.frequency);
    const bq = c.createBiquadFilter();
    bq.type = "bandpass";
    bq.frequency.value = 900;
    bq.Q.value = 3;
    const g = c.createGain();
    env(g, t, 0.05, 0.12, 0.7);
    o.connect(bq).connect(g).connect(master);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.85);
    lfo.stop(t + 0.85);
  },
  /** Minor-chord organ stab: the jump-scare hit. */
  organ: () => [220, 261.6, 329.6, 440].forEach((f) => {
    tone(f, 1.1, "sawtooth", 0.07);
    tone(f * 2, 1.1, "square", 0.025);
  }),
  thunder: () => {
    noise(0.08, "highpass", 4000, 3000, 0.5);
    noise(2.2, "lowpass", 900, 60, 0.6, 0.05, 0.5);
    tone(55, 1.6, "sine", 0.35, 0.05, 30);
  },
  /** Bat squeaks, a few random chirps. */
  squeak: () => {
    for (let i = 0; i < 4; i++) tone(3200 + Math.random() * 2400, 0.05, "sine", 0.08, i * 0.06 + Math.random() * 0.04, 5200);
    noise(0.4, "bandpass", 1200, 3000, 0.2, 0, 2);
  },
  heartbeat: () => {
    tone(60, 0.18, "sine", 0.5, 0, 40);
    tone(55, 0.22, "sine", 0.4, 0.22, 38);
  },
  /** Spider legs on wood. */
  skitter: () => {
    for (let i = 0; i < 9; i++) noise(0.03, "highpass", 3000, 5000, 0.12, i * 0.035 + Math.random() * 0.01, 4);
  },
  /** Candle blown out. */
  blow: () => noise(0.5, "lowpass", 1800, 300, 0.3),
  /** Low ghostly moan. */
  moan: () => tone(180, 1.2, "sine", 0.18, 0, 120),
  /** Static burst + tape stop, for "signal lost". */
  glitch: () => {
    noise(0.25, "highpass", 2000, 6000, 0.35);
    tone(400, 0.5, "sawtooth", 0.12, 0.2, 40);
  },
  /** Bubbling cauldron for loading. */
  bubble: () => {
    for (let i = 0; i < 5; i++) tone(200 + Math.random() * 300, 0.08, "sine", 0.12, i * 0.12 + Math.random() * 0.05, 600 + Math.random() * 300);
  },
  /** Camera shutter for photo proofs. */
  shutter: () => {
    noise(0.05, "highpass", 2500, 4000, 0.4);
    noise(0.07, "bandpass", 1500, 900, 0.3, 0.09, 2);
  },
  /** Evil little laugh made of three falling notes. */
  cackle: () => [660, 590, 520, 470].forEach((f, i) => tone(f, 0.12, "square", 0.06, i * 0.13, f * 0.9)),
};

export type SfxName = keyof typeof sfx;

export function play(name: SfxName) {
  if (!enabled) return;
  try {
    sfx[name]();
  } catch {
    /* audio is decoration; never break the app */
  }
}

/* ---------------- ambient "haunt" bed ---------------- */
let musicTimer: ReturnType<typeof setInterval> | null = null;
export function setAmbient(on: boolean) {
  const c = ac();
  if (!c || !musicBus) return;
  musicBus.gain.setTargetAtTime(on ? 0.5 : 0, c.currentTime, 0.6);
  if (on && !musicTimer) {
    const drone = (f: number) => {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = 0.06;
      o.connect(g).connect(musicBus!);
      o.start();
    };
    drone(55);
    drone(82.4);
    const scale = [440, 523.3, 587.3, 659.3, 783.9, 880];
    musicTimer = setInterval(() => {
      const f = scale[Math.floor(Math.random() * scale.length)]!;
      tone(f, 2.4, "sine", 0.05, 0, undefined, musicBus!);
      if (Math.random() < 0.2) tone(f / 2, 3, "triangle", 0.04, 0.3, undefined, musicBus!);
    }, 1700);
  }
}

/* ---------------- mute switch ---------------- */
export function setSoundEnabled(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* ignore */
  }
  if (!on && ctx) void ctx.suspend();
  if (on) ac();
  subs.forEach((f) => f());
}
export function useSoundEnabled(): [boolean, (on: boolean) => void] {
  const v = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => enabled,
    () => true,
  );
  return [v, setSoundEnabled];
}
