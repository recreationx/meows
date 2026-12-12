// Music and sound effects, synthesised live with Web Audio: no audio files.
// Browsers (phones especially) keep audio locked until the first tap, so nothing plays before `unlock()`.
import { prefs } from "../state";

let ctx: AudioContext | null = null;
let musicBus: GainNode, sfxBus: GainNode;

const MUSIC_VOL = 0.2, SFX_VOL = 0.5;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Call on every tap: the first one starts the audio engine (and the music, if it's on). */
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_VOL;
    sfxBus.connect(master);
    // a soft echo on the music makes the music box sound like it's in a room
    const delay = ctx.createDelay(1), fb = ctx.createGain(), tone = ctx.createBiquadFilter(), wet = ctx.createGain();
    delay.delayTime.value = 0.3; fb.gain.value = 0.3; tone.type = "lowpass"; tone.frequency.value = 1800; wet.gain.value = 0.35;
    musicBus.connect(master);
    musicBus.connect(delay); delay.connect(tone); tone.connect(fb); fb.connect(delay); tone.connect(wet); wet.connect(master);
    document.addEventListener("visibilitychange", () => { document.hidden ? ctx!.suspend() : ctx!.resume(); });
  }
  if (ctx.state === "suspended" && !document.hidden) ctx.resume();
  if (prefs.music) startMusic();
}

// ---------------------------------------------------------------- instruments

/** A music-box note: a bright ping that rings out. */
function bell(bus: AudioNode, midi: number, t: number, vol: number, ring = 1.4) {
  const c = ctx!, f = hz(midi), g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ring);
  g.connect(bus);
  for (const [mult, amp] of [[1, 1], [2, 0.25], [4.2, 0.08]]) {     // a touch of inharmonic shimmer, like a metal tine
    const o = c.createOscillator(), a = c.createGain();
    o.type = "sine"; o.frequency.value = f * mult; a.gain.value = amp;
    o.connect(a); a.connect(g);
    o.start(t); o.stop(t + ring);
  }
}

/** A soft round bass note. */
function bass(midi: number, t: number, vol: number, len = 0.9) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.type = "triangle"; o.frequency.value = hz(midi);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(musicBus);
  o.start(t); o.stop(t + len);
}

/** A short synth blip whose pitch slides from `f1` to `f2`. */
function blip(f1: number, f2: number, len: number, vol: number, type: OscillatorType = "triangle", t = ctx!.currentTime) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let out: AudioNode = g;
  if (type === "square" || type === "sawtooth") {                    // tame buzzy waves
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; g.connect(lp); out = lp;
  }
  o.connect(g); out.connect(sfxBus);
  o.start(t); o.stop(t + len + 0.02);
}

// ---------------------------------------------------------------- music

// 8 bars of 8 eighth notes in C major: C  Am  F  G  C  Am  F  G. null = rest.
const _ = null;
const MELODY: (number | null)[] = [
  76, _, 79, _, 84, _, 79, _,
  81, _, 84, _, 88, _, 84, 83,
  81, _, 77, _, 84, _, 81, _,
  79, _, 83, 86, _, _, 83, _,
  88, _, 86, 84, _, 79, _, 76,
  81, 84, _, 88, 86, _, 84, _,
  81, _, 79, 77, _, 81, 79, _,
  74, _, 79, _, 83, _, 84, _,
];
const ROOTS = [48, 45, 41, 43, 48, 45, 41, 43];
const CHORDS = [[0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]];    // major / minor shapes, by bar mod 4
const STEP = 60 / 100 / 2;                                      // eighth notes at 100 bpm

let timer = 0, nextT = 0, step = 0;

function scheduleStep(t: number) {
  const s = step % MELODY.length, bar = Math.floor(s / 8), beat = s % 8, verse = Math.floor(step / MELODY.length) % 2;
  const root = ROOTS[bar], chord = CHORDS[bar % 4];
  const m = MELODY[s];
  // every other time round, the tune drops an octave and a high arpeggio twinkles over it
  if (m !== null) bell(musicBus, verse ? m - 12 : m, t, verse ? 0.16 : 0.2);
  if (verse && beat % 2 === 1) bell(musicBus, root + 36 + chord[(beat >> 1) % 3], t, 0.06, 0.7);
  if (beat === 0) bass(root, t, 0.22);
  if (beat === 4) bass(root + 7, t, 0.16);
  step++;
}

function startMusic() {
  if (!ctx || timer) return;
  const now = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setValueAtTime(musicBus.gain.value, now);
  musicBus.gain.linearRampToValueAtTime(MUSIC_VOL, now + 1.5);
  nextT = now + 0.1;
  timer = window.setInterval(() => {                            // look ahead a little so timing stays tight
    while (nextT < ctx!.currentTime + 0.15) { scheduleStep(nextT); nextT += STEP; }
  }, 30);
}

function stopMusic() {
  if (!ctx || !timer) return;
  const now = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setValueAtTime(musicBus.gain.value, now);
  musicBus.gain.linearRampToValueAtTime(0, now + 0.4);
  clearInterval(timer); timer = 0;
}

export function setMusic(on: boolean) { prefs.music = on; on ? (unlock(), startMusic()) : stopMusic(); }
export function setSfx(on: boolean) { prefs.sfx = on; }

// ---------------------------------------------------------------- sound effects

const ready = () => !!ctx && ctx.state === "running" && prefs.sfx;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let lastMark = 0;

export const sfx = {
  /** A ✕ goes on. `k` = how far along a swipe, so a swipe plays a rising scale. */
  mark(k = 0) {
    if (!ready() || ctx!.currentTime - lastMark < 0.025) return;
    lastMark = ctx!.currentTime;
    const f = hz(79 + PENTA[Math.min(k, PENTA.length - 1)]);
    blip(f * 1.25, f, 0.07, 0.16);
  },
  /** A ✕ comes off. */
  unmark(k = 0) {
    if (!ready() || ctx!.currentTime - lastMark < 0.025) return;
    lastMark = ctx!.currentTime;
    const f = hz(72 + PENTA[Math.max(0, PENTA.length - 1 - k)] - 12);
    blip(f, f * 0.8, 0.06, 0.13);
  },
  /** A cat lands: a little "mrrp?" chirp and a chime. */
  cat() {
    if (!ready()) return;
    const c = ctx!, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(1050, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(820, t + 0.26);
    lfo.frequency.value = 28; depth.gain.value = 25;              // a purr-ish wobble
    lfo.connect(depth); depth.connect(o.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(sfxBus);
    o.start(t); lfo.start(t); o.stop(t + 0.32); lfo.stop(t + 0.32);
    bell(sfxBus, 88, t + 0.22, 0.12, 0.9);
  },
  /** A wrong cat: a deflated "uh-oh". */
  wrong() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    blip(hz(64), hz(63), 0.16, 0.14, "square", t);
    blip(hz(59), hz(56), 0.3, 0.14, "square", t + 0.17);
  },
  /** A row, column or region finished: a quick sparkly run. */
  cleared() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [84, 88, 91, 96].forEach((m, k) => bell(sfxBus, m, t + k * 0.055, 0.08, 0.6));
  },
  /** Solved! */
  win() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [72, 76, 79, 84, 79, 84, 88].forEach((m, k) => bell(sfxBus, m, t + k * 0.11, 0.18, 1.2));
    [60, 64, 67].forEach(m => bell(sfxBus, m, t + 0.77, 0.1, 2));
  },
  /** Out of lives. */
  lose() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [67, 66, 65, 64].forEach((m, k) => blip(hz(m), hz(m) * (k === 3 ? 0.94 : 1), k === 3 ? 0.7 : 0.25, 0.12, "triangle", t + k * 0.26));
  },
  /** A hint appears. */
  hint() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    bell(sfxBus, 81, t, 0.12, 0.8); bell(sfxBus, 88, t + 0.09, 0.12, 1);
  },
  /** A tap on something that can't change (a cat, a red ✕). */
  nudge() { if (ready()) blip(240, 180, 0.07, 0.15, "sine"); },
  /** Any button. */
  click() { if (ready()) blip(900, 600, 0.04, 0.1, "sine"); },
};
