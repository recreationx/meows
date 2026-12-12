// The game's chunky building blocks: boxes, buttons, the logo, pills, steppers, switches and sliding sheets.
import Phaser from "phaser";
import { sfx } from "../audio/sound";
import { W, INK, CREAM, C, TEXT, DEPTH, css, mix, clamp } from "../theme";
import { text, measure, type TextStyle } from "./text";

type Scene = Phaser.Scene;
type Obj = Phaser.GameObjects.GameObject;

/** Rounded box with the game's thick ink outline and a solid drop shadow. */
export function chunkyBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number, fill: number, shadow = 4) {
  if (shadow) g.fillStyle(INK, 1).fillRoundedRect(x, y + shadow, w, h, r);
  g.fillStyle(fill, 1).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(3, INK, 1).strokeRoundedRect(x, y, w, h, r);
  return g;
}

// ---------------------------------------------------------------- button

export interface Button extends Phaser.GameObjects.Container {
  setEnabled(on: boolean): Button;
}
export interface ButtonStyle { fill?: number; size?: number; radius?: number }

/** Width a button needs for a label (at least `min`). */
export const fitWidth = (label: string, size = 16, min = 84) => Math.max(min, measure(label, { size }) + 30);

/** A chunky button that sinks when pressed. (x, y) is its centre; it fires when released over it. */
export function button(scene: Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void,
                       o: ButtonStyle = {}): Button {
  const r = o.radius ?? 16, drop = 4, fill = o.fill ?? C.white;
  const shadow = scene.add.graphics(), bg = scene.add.graphics();
  const t = text(scene, 0, 0, label, { size: o.size ?? 16 }).setOrigin(0.5);
  const face = scene.add.container(0, 0, [bg, t]);
  const c = scene.add.container(x, y, [shadow, face]) as Button;
  // Disabled = the same drawing in solid colours faded toward the background. (Making it see-through instead
  // would let the dark shadow show through the face.)
  const draw = (on: boolean) => {
    const ink = on ? INK : mix(INK, CREAM, 0.45), col = on ? fill : mix(fill, CREAM, 0.45);
    shadow.clear().fillStyle(ink, 1).fillRoundedRect(-w / 2, -h / 2 + drop, w, h, r);
    bg.clear().fillStyle(col, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r).lineStyle(3, ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
    t.setAlpha(on ? 1 : 0.4);
  };
  draw(true);
  let enabled = true, down = false;
  const press = (on: boolean) => { down = on; face.y = on ? drop : 0; };
  c.setSize(w, h + drop).setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => enabled && press(true));
  c.on("pointerout", () => press(false));
  c.on("pointerup", () => { if (down && enabled) { press(false); sfx.click(); onClick(); } });
  c.setEnabled = on => { if (on !== enabled) draw(on); enabled = on; if (!on) press(false); return c; };
  return c;
}

// ---------------------------------------------------------------- logo

const LOGO_COLORS = [C.pink, C.yellow, C.green, C.blue, C.purple, C.orange];
const LOGO_TILTS = [-4, 3, -2, 4, -3, 2];

/** The rainbow title, one tilted letter at a time. (x, y) is its left-middle, or its centre when `center` is set. */
export function logo(scene: Scene, x: number, y: number, letters: string[], size: number, center = false) {
  const objs = letters.map((ch, i) => text(scene, 0, y, ch, { size, weight: "700", color: LOGO_COLORS[i % 6] })
    .setOrigin(0, 0.5).setAngle(LOGO_TILTS[i % 6])
    .setStroke(css(INK), Math.round(size / 6.5)).setShadow(0, Math.round(size / 9), css(INK), 0, true, true));
  const gap = -size / 13, total = objs.reduce((w, o) => w + o.width, 0) + gap * (objs.length - 1);
  let cx = center ? x - total / 2 : x;
  for (const o of objs) { o.x = cx; cx += o.width + gap; }
  return objs;
}

// ---------------------------------------------------------------- small pieces

/** A rounded label above the board (timer, hint count, "Paint the regions"). Hidden while empty. */
export class Pill {
  private g: Phaser.GameObjects.Graphics;
  private t: Phaser.GameObjects.Text;
  constructor(private scene: Scene, parent: Phaser.GameObjects.Container, private x: number, private align: "left" | "center" | "right") {
    this.g = scene.add.graphics();
    this.t = text(scene, 0, 16, "", { size: 15 }).setOrigin(0.5);
    parent.add([this.g, this.t]);
  }
  set(s: string) {
    this.t.setText(s).setVisible(!!s);
    this.g.clear();
    if (!s) return this;
    const w = this.t.width + 26, left = this.align === "left" ? this.x : this.align === "center" ? this.x - w / 2 : this.x - w;
    this.t.setX(left + w / 2);
    chunkyBox(this.g, left, 0, w, 32, 16, C.white, 3);
    return this;
  }
  setVisible(on: boolean) { this.g.setVisible(on); this.t.setVisible(on && !!this.t.text); }
  /** A quick bounce to draw the eye. */
  pulse() {
    this.scene.tweens.killTweensOf(this.t);
    this.t.setScale(1);
    this.scene.tweens.add({ targets: this.t, scale: 1.35, duration: 120, yoyo: true, ease: "Quad.Out" });
  }
}

export type StatusKind = "" | "ok" | "error";
export const statusColor = (kind: StatusKind) => kind === "ok" ? TEXT.ok : kind === "error" ? TEXT.error : TEXT.ink;

/** − 8×8 + : picks a grid size. Calls onChange after each step. */
export function stepper(scene: Scene, x: number, y: number, w: number, h: number, value: number, min: number, max: number,
                        onChange: (v: number) => void) {
  let v = value;
  const box = chunkyBox(scene.add.graphics(), 0, -h / 2, w, h, 16, C.white, 4);
  const label = text(scene, w / 2, 0, "", { size: 17, weight: "700" }).setOrigin(0.5);
  const arrow = (ax: number, s: string, d: number) => {
    const b = text(scene, ax, 0, s, { size: 24 }).setOrigin(0.5).setPadding(10, 2, 10, 2).setInteractive({ useHandCursor: true });
    b.on("pointerdown", () => {
      const nv = clamp(v + d, min, max);
      if (nv === v) return;
      scene.tweens.add({ targets: b, scale: 0.8, duration: 60, yoyo: true });
      v = nv; show(); onChange(v);
    });
    return b;
  };
  const minus = arrow(20, "−", -1), plus = arrow(w - 20, "+", 1);
  const show = () => {
    label.setText(`${v}×${v}`);
    minus.setAlpha(v <= min ? 0.3 : 1); plus.setAlpha(v >= max ? 0.3 : 1);
  };
  show();
  return scene.add.container(x, y, [box, label, minus, plus]);
}

/** "Label ◯━" on/off switch in a box. Returns the container; its width is `.width`. */
export function toggle(scene: Scene, x: number, y: number, h: number, label: string, value: boolean, onChange: (on: boolean) => void) {
  let on = value;
  const t = text(scene, 14, 0, label, { size: 16 }).setOrigin(0, 0.5);
  const kx = 14 + t.width + 12, w = kx + 44 + 10;
  const box = chunkyBox(scene.add.graphics(), 0, -h / 2, w, h, 16, C.white, 4);
  const track = scene.add.graphics();
  const knob = scene.add.graphics().fillStyle(C.white, 1).fillCircle(0, 0, 8).lineStyle(2, INK, 1).strokeCircle(0, 0, 8);
  const knobX = () => kx + (on ? 31 : 13);
  const drawTrack = () => track.clear().fillStyle(on ? C.green : C.track, 1).fillRoundedRect(kx, -13, 44, 26, 13)
    .lineStyle(3, INK, 1).strokeRoundedRect(kx, -13, 44, 26, 13);
  drawTrack(); knob.setX(knobX());
  const hit = scene.add.zone(0, -h / 2, w, h + 4).setOrigin(0).setInteractive({ useHandCursor: true });
  hit.on("pointerup", () => {
    on = !on; drawTrack();
    scene.tweens.add({ targets: knob, x: knobX(), duration: 200, ease: "Back.Out" });
    sfx.click();
    onChange(on);
  });
  const c = scene.add.container(x, y, [box, t, track, knob, hit]);
  c.width = w;
  return c;
}

/** A row of choices in one box; the chosen one is highlighted. Returns the container (width in `.width`) and a redraw. */
export function segmented<K extends string>(scene: Scene, x: number, y: number, h: number, options: [K, string][],
                                            get: () => K, set: (k: K) => void, style: TextStyle = { size: 15 }) {
  const pad = 6, gap = 3, widths = options.map(([, l]) => measure(l, style) + 16);
  const w = widths.reduce((a, b) => a + b, 0) + gap * (options.length - 1) + pad * 2;
  const parts: Obj[] = [chunkyBox(scene.add.graphics(), 0, -h / 2, w, h, 16, C.white, 4)];
  const highlights: { key: K; g: Phaser.GameObjects.Graphics; x: number; w: number }[] = [];
  let bx = pad;
  options.forEach(([key, label], i) => {
    const g = scene.add.graphics(), bw = widths[i], t = text(scene, bx + bw / 2, 0, label, style).setOrigin(0.5);
    const hit = scene.add.zone(bx, -h / 2 + 2, bw, h - 4).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on("pointerup", () => { sfx.click(); set(key); });
    parts.push(g, t, hit);
    highlights.push({ key, g, x: bx, w: bw });
    bx += bw + gap;
  });
  const redraw = () => {
    for (const s of highlights) {
      s.g.clear();
      if (s.key === get()) s.g.fillStyle(C.yellow, 1).fillRoundedRect(s.x, -h / 2 + 6, s.w, h - 12, 11);
    }
  };
  redraw();
  const c = scene.add.container(x, y, parts);
  c.width = w;
  return { container: c, redraw };
}

// ---------------------------------------------------------------- bottom sheets

/** White panel with rounded top corners, running off the bottom of the screen. */
export function sheetPanel(scene: Scene, h: number, grabBar = false) {
  const corners = { tl: 26, tr: 26, bl: 0, br: 0 };
  const g = scene.add.graphics().fillStyle(C.white, 1).fillRoundedRect(0, 0, W, h + 40, corners)
    .lineStyle(3, INK, 1).strokeRoundedRect(0, 0, W, h + 40, corners);
  if (grabBar) g.fillStyle(C.track, 1).fillRoundedRect(W / 2 - 23, 10, 46, 6, 3);
  return g;
}

/** A sheet that slides up over a dimmed screen. Tapping the dimmed part closes it. */
export function modalSheet(scene: Scene, screenH: number, h: number, contents: Obj[], onClosed: () => void) {
  const dim = scene.add.rectangle(0, 0, W, screenH, INK, 0.35).setOrigin(0).setInteractive().setAlpha(0);
  const swallow = scene.add.zone(0, 0, W, h + 40).setOrigin(0).setInteractive();   // taps on the sheet don't close it
  const sheet = scene.add.container(0, screenH, [sheetPanel(scene, h, true), swallow, ...contents]);
  const root = scene.add.container(0, 0, [dim, sheet]).setDepth(DEPTH.sheet);
  scene.tweens.add({ targets: dim, alpha: 1, duration: 200 });
  scene.tweens.add({ targets: sheet, y: screenH - h, duration: 320, ease: "Back.Out", easeParams: [1.1] });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    onClosed();
    scene.tweens.add({ targets: dim, alpha: 0, duration: 180 });
    scene.tweens.add({ targets: sheet, y: screenH, duration: 220, ease: "Cubic.In", onComplete: () => root.destroy() });
  };
  dim.on("pointerup", close);
  return close;
}
