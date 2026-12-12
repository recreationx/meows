// The ⚙️ menu: grid size, new puzzle, dots on/off, show the solution, music and sounds.
import Phaser from "phaser";
import { W, C } from "../../theme";
import { MIN, MAX } from "../../logic/game";
import { T } from "../../i18n";
import { button, modalSheet, stepper, toggle } from "../../ui/widgets";
import { setMusic, setSfx } from "../../audio/sound";
import { prefs } from "../../state";

export interface MenuOptions {
  size: number; dots: boolean; canReveal: boolean;
  onSize(n: number): void;             // after each −/+ tap
  onNew(): void; onDots(on: boolean): void; onReveal(): void;
  onClosed(): void;
}

/** Slide the menu up over a screen `screenH` tall. Returns a function that closes it. */
export function settingsMenu(scene: Phaser.Scene, screenH: number, o: MenuOptions) {
  const t = T(), pad = 16, rowH = 46, r1 = 56, r2 = 124, r3 = 192;
  let close = () => {};
  const act = (fn: () => void) => () => { close(); fn(); };      // buttons that leave the menu close it first

  const size = stepper(scene, pad, r1, 140, rowH, o.size, MIN, MAX, o.onSize);
  const nx = pad + 140 + 10, nw = W - pad - nx;
  const fresh = button(scene, nx + nw / 2, r1, nw, rowH, t.newBtn, act(o.onNew), { fill: C.green });

  const dots = toggle(scene, pad, r2, rowH, t.dots, o.dots, o.onDots);
  const rx = pad + dots.width + 10, rw = W - pad - rx;
  const reveal = button(scene, rx + rw / 2, r2, rw, rowH, t.reveal, act(o.onReveal)).setEnabled(o.canReveal);

  const music = toggle(scene, pad, r3, rowH, t.music, prefs.music, setMusic);
  const sounds = toggle(scene, pad + music.width + 10, r3, rowH, t.sounds, prefs.sfx, setSfx);

  close = modalSheet(scene, screenH, 252, [size, fresh, dots, reveal, music, sounds], o.onClosed);
  return close;
}
