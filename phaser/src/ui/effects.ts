// Celebration effects.
import Phaser from "phaser";
import { W, DEPTH, REGION_COLORS } from "../theme";
import { text } from "./text";

/** Confetti in the region colours, plus a few paws, fish and yarn balls, falling over a screen `h` tall. */
export function confetti(scene: Phaser.Scene, h: number) {
  const em = scene.add.particles(0, -20, "confetti", {
    x: { min: 0, max: W }, speedY: { min: 220, max: 420 }, speedX: { min: -60, max: 60 },
    rotate: { start: 0, end: 540 }, gravityY: 140, lifespan: 3200, scale: { min: 0.45, max: 0.7 },
    tint: { onEmit: () => Phaser.Utils.Array.GetRandom(REGION_COLORS) }, emitting: false,
  }).setDepth(DEPTH.effects);
  em.explode(60);
  scene.time.delayedCall(3800, () => em.destroy());
  for (let k = 0; k < 14; k++) {
    const e = text(scene, Math.random() * W, -30, ["🐾", "🐟", "🧶"][k % 3], { size: 22 }).setOrigin(0.5).setDepth(DEPTH.effects);
    scene.tweens.add({ targets: e, y: h + 40, angle: Math.random() < 0.5 ? -360 : 360, duration: 1800 + Math.random() * 1500,
      delay: Math.random() * 400, ease: "Quad.In", onComplete: () => e.destroy() });
  }
}
