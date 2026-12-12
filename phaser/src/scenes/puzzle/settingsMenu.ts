// The ⚙️ menu: grid size, new puzzle, dots on/off, show the solution.
import Phaser from "phaser";
import { W, C } from "../../theme";
import { MIN, MAX } from "../../logic/game";
import { T } from "../../i18n";
import { button, modalSheet, stepper, toggle } from "../../ui/widgets";

export interface MenuOptions {
  size: number; dots: boolean; canReveal: boolean;
  onSize(n: number): void;             // after each −/+ tap
  onNew(): void; onDots(on: boolean): void; onReveal(): void;
  onClosed(): void;
}

/** Slide the menu up over a screen `screenH` tall. Returns a function that closes it. */
export function settingsMenu(scene: Phaser.Scene, screenH: number, o: MenuOptions) {
  const t = T(), pad = 16, rowH = 46, r1 = 56, r2 = 124;
  let close = () => {};
  const act = (fn: () => void) => () => { close(); fn(); };      // buttons that leave the menu close it first

  const size = stepper(scene, pad, r1, 140, rowH, o.size, MIN, MAX, o.onSize);
  const nx = pad + 140 + 10, nw = W - pad - nx;
  const fresh = button(scene, nx + nw / 2, r1, nw, rowH, t.newBtn, act(o.onNew), { fill: C.green });

  const dots = toggle(scene, pad, r2, rowH, t.dots, o.dots, o.onDots);
  const rx = pad + dots.width + 10, rw = W - pad - rx;
  const reveal = button(scene, rx + rw / 2, r2, rw, rowH, t.reveal, act(o.onReveal)).setEnabled(o.canReveal);

  close = modalSheet(scene, screenH, 184, [size, fresh, dots, reveal], o.onClosed);
  return close;
}
