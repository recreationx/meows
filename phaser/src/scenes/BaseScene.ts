// What every screen shares: crisp camera, fades between screens, and the small title in the top bar.
import Phaser from "phaser";
import { W, R, CREAM, rgb } from "../theme";
import { loadArt, makeTextures, catImage } from "../ui/art";
import { button, logo } from "../ui/widgets";
import { T } from "../i18n";

export type ScreenKey = "start" | "puzzle" | "edit";
export const TOP_BAR_Y = 37;           // centre line of the top bar

export abstract class BaseScene extends Phaser.Scene {
  /** Screen height in logical units (the width is always W). */
  protected H = 0;
  private leaving = false;

  preload() { loadArt(this); }

  /** Call first in create(): lay out in logical units, render at full phone resolution, fade in. */
  protected setup() {
    this.cameras.main.setOrigin(0, 0).setZoom(R).fadeIn(200, ...rgb(CREAM));
    this.H = this.scale.height / R;
    this.leaving = false;
    makeTextures(this);
  }

  /** True once the screen has started fading out. */
  protected get isLeaving() { return this.leaving; }

  /** Fade out and switch to another screen. `before` runs first, unless a switch is already under way. */
  protected go(key: ScreenKey, before?: () => void) {
    if (this.leaving) return;
    this.leaving = true;
    before?.();
    this.cameras.main.fadeOut(200, ...rgb(CREAM));
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(key));
  }

  /** Bobbing cat + small rainbow title on the left of the top bar. */
  protected topBarTitle() {
    const cat = catImage(this, 33, TOP_BAR_Y, 38).setAngle(-10);
    this.tweens.add({ targets: cat, angle: -4, y: TOP_BAR_Y - 3, duration: 1200, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    logo(this, 58, TOP_BAR_Y, T().logo, 26);
  }

  /** 🏠 in the top-right corner, back to the start screen. */
  protected homeButton() {
    return button(this, W - 14 - 23, TOP_BAR_Y, 46, 42, "🏠", () => this.go("start"), { size: 20, radius: 14 });
  }
}
