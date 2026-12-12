// The "you solved it" popup: dancing cat, stars for how few hints you used, time, and Next.
import Phaser from "phaser";
import { W, INK, C, DEPTH, css } from "../../theme";
import { T } from "../../i18n";
import { catImage } from "../../ui/art";
import { text } from "../../ui/text";
import { button, chunkyBox } from "../../ui/widgets";

export interface WinStats { time: string; n: number; hints: number }

/** Show the popup over a screen `screenH` tall. Returns its root (destroy it to close). */
export function winPopup(scene: Phaser.Scene, screenH: number, s: WinStats, onClose: () => void, onNext: () => void) {
  const t = T(), cw = 320, ch = 392, top = -ch / 2, ink = css(INK);
  const dim = scene.add.rectangle(0, 0, W, screenH, INK, 0.45).setOrigin(0).setInteractive().setAlpha(0);
  dim.on("pointerup", onClose);
  const cat = catImage(scene, 0, top + 62, 96);
  scene.tweens.add({ targets: cat, y: cat.y - 6, angle: 4, duration: 800, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  const paws = text(scene, 0, top + 112, "🐾 🐾 🐾", { size: 16 }).setOrigin(0.5).setAlpha(0.8);
  const title = text(scene, 0, top + 150, Phaser.Utils.Array.GetRandom(t.winTitles), { size: 32, weight: "700", color: C.yellow })
    .setOrigin(0.5).setStroke(ink, 6).setShadow(0, 3, ink, 0, true, true);
  const earned = s.hints === 0 ? 3 : s.hints <= 2 ? 2 : 1;
  const stars = [0, 1, 2].map(k => {
    const star = text(scene, (k - 1) * 52, top + 206, "★", { size: 44, weight: "700", color: k < earned ? C.yellow : C.starOff })
      .setOrigin(0.5).setStroke(ink, 4);
    if (k < earned) {
      star.setScale(0).setAngle(-90);
      scene.tweens.add({ targets: star, scale: 1, angle: 0, duration: 450, delay: 300 + k * 180, ease: "Back.Out" });
    }
    return star;
  });
  const line1 = text(scene, 0, top + 254, t.winTime(s.time, s.n), { size: 17 }).setOrigin(0.5);
  const line2 = text(scene, 0, top + 282, t.winHints(s.hints), { size: 17 }).setOrigin(0.5);
  const bw = cw / 2 - 30, by = ch / 2 - 46;
  const close = button(scene, -cw / 4 + 6, by, bw, 48, t.close, onClose);
  const next = button(scene, cw / 4 - 6, by, bw, 48, t.next, onNext, { fill: C.green });
  const swallow = scene.add.zone(0, 0, cw, ch).setInteractive();   // taps on the card itself don't close it
  const card = scene.add.container(W / 2, screenH / 2, [
    chunkyBox(scene.add.graphics(), -cw / 2, top, cw, ch, 28, C.white, 8), swallow, cat, paws, title, ...stars, line1, line2, close, next,
  ]).setScale(0.6).setAlpha(0);
  scene.tweens.add({ targets: dim, alpha: 1, duration: 200 });
  scene.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 500, ease: "Back.Out" });
  return scene.add.container(0, 0, [dim, card]).setDepth(DEPTH.popup);
}
