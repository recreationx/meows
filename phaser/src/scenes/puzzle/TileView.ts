// One tile on the puzzle board and what's on it: a cat (happy or cross), a ✕, a dot, or a faded hint preview.
import Phaser from "phaser";
import { C, CAT_ASPECT } from "../../theme";
import { drawTile } from "../../ui/board";

export type TileSymbol = "" | "cat" | "crossCat" | "x" | "dot" | "hintCat" | "hintX";

const EYES = { x: 0.512, y: 0.495 };   // centre of the eyes within the cat drawing, so they blink in place
const isCat = (s: TileSymbol) => s === "cat" || s === "crossCat";

export class TileView {
  readonly box: Phaser.GameObjects.Container;    // the tile and its symbol; squishes when pressed
  private bad: Phaser.GameObjects.Graphics;       // red tint while a cat here breaks a rule
  private sym: TileSymbol = "";
  private obj: Phaser.GameObjects.Container | Phaser.GameObjects.Image | null = null;
  private eyes: Phaser.GameObjects.Image | null = null;
  private eyesScale = 1;
  private blinker: Phaser.Time.TimerEvent | null = null;

  constructor(private scene: Phaser.Scene, x: number, y: number, private size: number, radius: number, color: number) {
    const g = scene.add.graphics();
    drawTile(g, size, radius, color);
    this.bad = scene.add.graphics().fillStyle(C.error, 0.32).fillRoundedRect(-size / 2, -size / 2, size, size, radius).setVisible(false);
    this.box = scene.add.container(x, y, [g, this.bad]);
  }

  setBad(on: boolean) { this.bad.setVisible(on); }

  squish(down: boolean) {
    this.scene.tweens.killTweensOf(this.box);
    this.scene.tweens.add({ targets: this.box, scale: down ? 0.9 : 1, duration: down ? 60 : 180, ease: down ? "Quad.Out" : "Back.Out" });
  }

  /** Show `sym`. A cat that only changes mood keeps its place; `popDelay` (ms) forces cats to pop in again. */
  show(sym: TileSymbol, popDelay?: number) {
    if (popDelay === undefined && isCat(sym) && isCat(this.sym)) { if (sym !== this.sym) this.setMood(sym === "crossCat"); return; }
    if (popDelay === undefined && sym === this.sym) return;
    this.clear();
    this.sym = sym;
    if (sym === "cat" || sym === "crossCat" || sym === "hintCat") this.addCat(sym, popDelay ?? 0);
    else if (sym === "x" || sym === "hintX") this.addX(sym === "hintX");
    else if (sym === "dot") this.addDot();
  }

  /** The old symbol shrinks away. */
  private clear() {
    this.blinker?.remove(); this.blinker = null;
    const old = this.obj;
    this.obj = null; this.eyes = null;
    if (!old) return;
    this.scene.tweens.killTweensOf(old);
    this.scene.tweens.add({ targets: old, scale: old.scale * 0.4, alpha: 0, duration: 140, ease: "Quad.In", onComplete: () => old.destroy() });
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
  }

  private addX(ghost: boolean) {
    const img = this.scene.add.image(0, 0, "x").setDisplaySize(this.size * 0.46, this.size * 0.46), s = img.scale;
    img.setScale(s * 0.55).setAngle(-20).setAlpha(ghost ? 0.4 : 1);
    this.scene.tweens.add({ targets: img, scale: s, angle: 0, duration: 220, ease: "Back.Out" });
    this.obj = img;
    this.box.add(img);
  }

  private addDot() {
    const img = this.scene.add.image(0, 0, "dot").setDisplaySize(this.size * 0.16, this.size * 0.16), s = img.scale;
    img.setScale(0);
    this.scene.tweens.add({ targets: img, scale: s, duration: 220, ease: "Back.Out" });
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
