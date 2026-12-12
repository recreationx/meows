// Pictures: the cat drawings (SVG files) and small textures drawn in code.
import Phaser from "phaser";
import { INK, CAT_ASPECT } from "../theme";

export const CATS = ["cat", "cat-eyes", "cat-bad", "cat-bad-eyes", "cat-full"] as const;

/** Queue the cat drawings (call from preload; already-loaded ones are skipped). */
export function loadArt(scene: Phaser.Scene) {
  const size = { width: 300, height: Math.round(300 / CAT_ASPECT) };
  for (const k of CATS) if (!scene.textures.exists(k)) scene.load.svg(k, `${k}.svg`, size);
}

/** Make the dot and confetti textures once. They're drawn big and shown small, so they stay sharp. */
export function makeTextures(scene: Phaser.Scene) {
  if (scene.textures.exists("dot")) return;
  const g = scene.make.graphics({}, false);
  g.fillStyle(INK, 0.38).fillCircle(32, 32, 32);
  g.generateTexture("dot", 64, 64).clear();
  g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, 20, 28, 6).lineStyle(4, INK, 1).strokeRoundedRect(2, 2, 16, 24, 5);
  g.generateTexture("confetti", 20, 28).destroy();
}

/** A cat image `width` wide, keeping the drawing's shape. */
export function catImage(scene: Phaser.Scene, x: number, y: number, width: number, key: typeof CATS[number] = "cat-full") {
  return scene.add.image(x, y, key).setDisplaySize(width, width / CAT_ASPECT);
}
