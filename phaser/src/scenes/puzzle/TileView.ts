// One tile on the puzzle board and what's on it: a cat (happy or cross), a ✕, a dot, or a faded hint preview.
import Phaser from "phaser";
import { C, INK, CAT_ASPECT, mix } from "../../theme";
import { drawTile } from "../../ui/board";

export type TileSymbol = "" | "cat" | "crossCat" | "x" | "wrongX" | "dot" | "hintCat" | "hintX";

const EYES = { x: 0.512, y: 0.495 };   // centre of the eyes within the cat drawing, so they blink in place
const isCat = (s: TileSymbol) => s === "cat" || s === "crossCat";

/** A ✕ drawn in code so its strokes can be animated. Remembers how much of each stroke is drawn. */
class Cross extends Phaser.GameObjects.Graphics {
  p = 2;                                // 0 = nothing, 1 = first stroke done, 2 = both strokes done
  constructor(scene: Phaser.Scene, private d: number, private halo: number, private ink: number) { super(scene); this.redraw(); }
  redraw() {
    // colours are mixed with the tile's beforehand and drawn solid, so overlapping strokes never show darker spots
    const a = -0.23 * this.d, b = 0.23 * this.d, strokes = [[a, a, b, b, Math.min(this.p, 1)], [b, a, a, b, this.p - 1]];
    this.clear();
    for (const [w, col] of [[this.d * 0.32, this.halo], [this.d * 0.18, this.ink]]) {
      this.lineStyle(w, col, 1).fillStyle(col, 1);
      for (const [x1, y1, x2, y2, t] of strokes) {
        if (t <= 0) continue;
        const ex = x1 + (x2 - x1) * t, ey = y1 + (y2 - y1) * t;
        this.lineBetween(x1, y1, ex, ey).fillCircle(x1, y1, w / 2).fillCircle(ex, ey, w / 2);   // round ends
      }
    }
    return this;
  }
}

export class TileView {
  readonly box: Phaser.GameObjects.Container;    // the tile and its symbol; squishes when pressed
  private bad: Phaser.GameObjects.Graphics;       // red tint while a cat here breaks a rule
  private sym: TileSymbol = "";
  private obj: Phaser.GameObjects.GameObject & { scale: number; alpha: number } | null = null;
  private eyes: Phaser.GameObjects.Image | null = null;
  private eyesScale = 1;
  private blinker: Phaser.Time.TimerEvent | null = null;

  constructor(private scene: Phaser.Scene, x: number, y: number, private size: number, private radius: number, private color: number) {
    const g = scene.add.graphics();
    drawTile(g, size, radius, color);
    this.bad = scene.add.graphics().fillStyle(C.error, 0.32).fillRoundedRect(-size / 2, -size / 2, size, size, radius).setVisible(false);
    this.box = scene.add.container(x, y, [g, this.bad]);
  }

  private isBad = false;
  setBad(on: boolean) { this.isBad = on; this.bad.setVisible(on); }

  squish(down: boolean) {
    this.scene.tweens.killTweensOf(this.box);
    this.scene.tweens.add({ targets: this.box, scale: down ? 0.9 : 1, duration: down ? 60 : 180, ease: down ? "Quad.Out" : "Back.Out" });
  }

  /**
   * Show `sym`. A cat that only changes mood keeps its place.
   * `popDelay` (ms) forces cats to pop in again; `swiped` means a finger just dragged over this tile, so a ✕ draws
   * itself stroke by stroke (or rubs itself out) instead of popping. A red ✕ always draws itself, after the
   * rejected cat (see reject) has gone. `landed`: a cat you just placed, so it jumps down onto the tile.
   * `delay` (ms) holds back a dot, so dots can ripple out from a new cat.
   */
  show(sym: TileSymbol, o: { popDelay?: number; swiped?: boolean; landed?: boolean; delay?: number } = {}) {
    const { popDelay, swiped = false, landed = false, delay = 0 } = o;
    if (popDelay === undefined && isCat(sym) && isCat(this.sym)) { if (sym !== this.sym) this.setMood(sym === "crossCat"); return; }
    if (popDelay === undefined && sym === this.sym) return;
    this.clear(swiped);
    this.sym = sym;
    if ((sym === "cat" || sym === "crossCat") && landed) this.landCat(sym);
    else if (sym === "cat" || sym === "crossCat" || sym === "hintCat") this.addCat(sym, popDelay ?? 0);
    else if (sym === "x" || sym === "hintX") this.addX(sym === "hintX" ? "ghost" : "normal", swiped ? 0 : -1);
    else if (sym === "wrongX") this.addX("wrong", 560);
    else if (sym === "dot") this.addDot(delay);
  }

  /**
   * Part of a finished row/column/region: a soft white glow and a tiny swell, `delay` ms from now.
   * Only the scale moves (never the position), and squish/nudge set the scale outright, so nothing can drift.
   */
  cheer(delay: number) {
    const s = this.scene, z = this.size / 2;
    const glow = s.add.graphics().fillStyle(0xffffff, 1).fillRoundedRect(-z, -z, this.size, this.size, this.radius).setAlpha(0);
    this.box.add(glow);
    s.tweens.add({ targets: glow, alpha: 0.3, delay, duration: 160, yoyo: true, ease: "Sine.InOut", onComplete: () => glow.destroy() });
    s.tweens.add({ targets: this.box, scale: 1.04, delay, duration: 160, yoyo: true, ease: "Sine.InOut", onComplete: () => this.box.setScale(1) });
  }

  /** A tap on a tile taps can't change (a cat or a red ✕): a little wiggle. */
  nudge() {
    const s = this.scene;
    s.tweens.killTweensOf(this.box);
    this.box.setAngle(0).setScale(1);
    s.tweens.add({ targets: this.box, angle: { from: -5, to: 5 }, duration: 60, yoyo: true, repeat: 1, onComplete: () => this.box.setAngle(0) });
  }

  /** A wrong cat: a cross cat appears, shakes its head, and pops off again. */
  reject() {
    const s = this.scene, w = this.size * 0.94;
    const cat = s.add.image(0, 0, "cat-bad").setDisplaySize(w, w / CAT_ASPECT), k = cat.scale;
    cat.setScale(k * 0.3);
    this.box.add(cat);
    this.bad.setVisible(true);
    s.tweens.chain({
      targets: cat,
      tweens: [
        { scale: k, duration: 160, ease: "Back.Out" },
        { x: { from: -w * 0.12, to: w * 0.12 }, duration: 60, yoyo: true, repeat: 2 },
        { x: 0, scale: k * 0.3, alpha: 0, duration: 180, ease: "Quad.In" },
      ],
      onComplete: () => { cat.destroy(); this.bad.setVisible(this.isBad); },
    });
  }

  /** The old symbol leaves: it shrinks away, or a swiped-off ✕ rubs itself out stroke by stroke. */
  private clear(swiped: boolean) {
    this.blinker?.remove(); this.blinker = null;
    const old = this.obj;
    this.obj = null; this.eyes = null;
    if (!old) return;
    this.scene.tweens.killTweensOf(old);
    if (swiped && old instanceof Cross) {
      this.scene.tweens.add({ targets: old, p: 0, duration: 160, ease: "Sine.In", onUpdate: () => old.redraw(), onComplete: () => old.destroy() });
      return;
    }
    this.scene.tweens.add({ targets: old, scale: old.scale * 0.4, alpha: 0, duration: 140, ease: "Quad.In", onComplete: () => old.destroy() });
  }

  /**
   * A cat you just placed: it pops in with its eyes shut, then they spring wide open, it tilts its head
   * side to side, and gives a happy double blink.
   */
  private landCat(sym: TileSymbol) {
    const s = this.scene, cat = this.addCat(sym, 0), eyes = this.eyes!, open = eyes.scaleY;
    eyes.scaleY = this.eyesScale * 0.08;
    s.tweens.chain({
      targets: eyes,
      tweens: [
        { scaleY: open * 1.35, scaleX: eyes.scaleX * 1.12, duration: 160, delay: 240, ease: "Back.Out" },
        { scaleY: open, scaleX: eyes.scaleX, duration: 180, ease: "Sine.InOut" },
        { scaleY: this.eyesScale * 0.08, duration: 60, delay: 220, yoyo: true, repeat: 1, ease: "Quad.InOut" },
      ],
    });
    s.tweens.add({ targets: cat, angle: { from: -10, to: 10 }, duration: 140, delay: 330, yoyo: true, repeat: 1, ease: "Sine.InOut",
      onComplete: () => cat.setAngle(0) });
  }

  private addCat(sym: TileSymbol, delay: number) {
    const s = this.scene, w = this.size * 0.94, h = w / CAT_ASPECT, cross = sym === "crossCat", ghost = sym === "hintCat";
    const body = s.add.image(0, 0, cross ? "cat-bad" : "cat").setDisplaySize(w, h);
    const eyes = s.add.image((EYES.x - 0.5) * w, (EYES.y - 0.5) * h, cross ? "cat-bad-eyes" : "cat-eyes")
      .setDisplaySize(w, h).setOrigin(EYES.x, EYES.y);
    this.eyesScale = eyes.scaleY;
    if (cross) eyes.scaleY = this.eyesScale * 0.35;              // cross cats squint
    const cat = s.add.container(0, 0, [body, eyes]).setScale(0.2).setAngle(-25).setAlpha(0);
    s.tweens.add({ targets: cat, scale: 1, angle: 0, alpha: ghost ? 0.4 : 1, duration: 320, delay, ease: "Back.Out" });
    if (!ghost) this.blinker = s.time.addEvent({ delay: 2800 + Math.random() * 2600, loop: true, callback: () => this.blink() });
    this.obj = cat; this.eyes = eyes;
    this.box.add(cat);
    return cat;
  }

  /**
   * A ✕. `draw` < 0: it pops in (a tap). Otherwise it draws itself after `draw` ms, first stroke then second, like a
   * pen mark. A "wrong" ✕ is red and thicker-looking, and stays for good.
   */
  private addX(kind: "normal" | "ghost" | "wrong", draw: number) {
    // solid white outline + full-strength ink, so it stands out on every tile colour
    const halo = 0xffffff, ink = kind === "wrong" ? C.error : INK;
    const fade = (c: number) => kind === "ghost" ? mix(c, this.color, 0.45) : c;
    const x = new Cross(this.scene, this.size * (kind === "wrong" ? 0.54 : 0.5), fade(halo), fade(ink));
    this.scene.add.existing(x);
    if (draw >= 0) {
      x.p = 0; x.redraw();
      this.scene.tweens.add({ targets: x, p: 2, delay: draw, duration: kind === "wrong" ? 320 : 200, ease: "Sine.Out", onUpdate: () => x.redraw() });
    } else {
      x.setScale(0.55).setAngle(-20);
      this.scene.tweens.add({ targets: x, scale: 1, angle: 0, duration: 220, ease: "Back.Out" });
    }
    this.obj = x;
    this.box.add(x);
  }

  private addDot(delay: number) {
    const img = this.scene.add.image(0, 0, "dot").setDisplaySize(this.size * 0.16, this.size * 0.16), s = img.scale;
    img.setScale(0);
    this.scene.tweens.add({ targets: img, scale: s, duration: 220, delay, ease: "Back.Out" });
    this.obj = img;
    this.box.add(img);
  }

  private setMood(cross: boolean) {
    const [body] = (this.obj as Phaser.GameObjects.Container).list as Phaser.GameObjects.Image[];
    body.setTexture(cross ? "cat-bad" : "cat");
    this.eyes!.setTexture(cross ? "cat-bad-eyes" : "cat-eyes");
    this.eyes!.scaleY = this.eyesScale * (cross ? 0.35 : 1);
    this.sym = cross ? "crossCat" : "cat";
  }

  private blink() {
    if (this.sym !== "cat" || !this.eyes) return;
    this.scene.tweens.add({ targets: this.eyes, scaleY: this.eyesScale * 0.1, duration: 70, yoyo: true, ease: "Quad.InOut" });
  }
}
