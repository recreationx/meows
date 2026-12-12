// End-of-round popups: "you solved it" (stars, time, Next) and "out of lives" (Try again, New).
import Phaser from "phaser";
import { W, INK, C, DEPTH, css } from "../../theme";
import { T } from "../../i18n";
import { catImage } from "../../ui/art";
import { text } from "../../ui/text";
import { button, chunkyBox } from "../../ui/widgets";

type Obj = Phaser.GameObjects.GameObject;
const CW = 320;
const titleStyle = (t: Phaser.GameObjects.Text, ink = css(INK)) => t.setOrigin(0.5).setStroke(ink, 6).setShadow(0, 3, ink, 0, true, true);

/**
 * A card `ch` tall over a dimmed screen, with two buttons along its bottom. `contents` are positioned relative to
 * the card's centre. Tapping the dimmed part does `onDim`. Returns the root (destroy it to close).
 */
function popup(scene: Phaser.Scene, screenH: number, ch: number, contents: Obj[],
               left: [string, () => void], right: [string, () => void], onDim: () => void) {
  const dim = scene.add.rectangle(0, 0, W, screenH, INK, 0.45).setOrigin(0).setInteractive().setAlpha(0);
  dim.on("pointerup", onDim);
  const bw = CW / 2 - 30, by = ch / 2 - 46;
  const card = scene.add.container(W / 2, screenH / 2, [
    chunkyBox(scene.add.graphics(), -CW / 2, -ch / 2, CW, ch, 28, C.white, 8),
    scene.add.zone(0, 0, CW, ch).setInteractive(),               // taps on the card itself don't close it
    ...contents,
    button(scene, -CW / 4 + 6, by, bw, 48, left[0], left[1]),
    button(scene, CW / 4 - 6, by, bw, 48, right[0], right[1], { fill: C.green }),
  ]).setScale(0.6).setAlpha(0);
  scene.tweens.add({ targets: dim, alpha: 1, duration: 200 });
  scene.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 500, ease: "Back.Out" });
  return scene.add.container(0, 0, [dim, card]).setDepth(DEPTH.popup);
}

export interface WinStats { time: string; n: number; hints: number }

/** Solved! A dancing cat, stars for how few hints you used, your time, and Next. */
export function winPopup(scene: Phaser.Scene, screenH: number, s: WinStats, onClose: () => void, onNext: () => void) {
  const t = T(), ch = 392, top = -ch / 2;
  const cat = catImage(scene, 0, top + 62, 96);
  scene.tweens.add({ targets: cat, y: cat.y - 6, angle: 4, duration: 800, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  const earned = s.hints === 0 ? 3 : s.hints <= 2 ? 2 : 1;
  const stars = [0, 1, 2].map(k => {
    const star = text(scene, (k - 1) * 52, top + 206, "★", { size: 44, weight: "700", color: k < earned ? C.yellow : C.starOff })
      .setOrigin(0.5).setStroke(css(INK), 4);
    if (k < earned) {
      star.setScale(0).setAngle(-90);
      scene.tweens.add({ targets: star, scale: 1, angle: 0, duration: 450, delay: 300 + k * 180, ease: "Back.Out" });
    }
    return star;
  });
  return popup(scene, screenH, ch, [
    cat,
    text(scene, 0, top + 112, "🐾 🐾 🐾", { size: 16 }).setOrigin(0.5).setAlpha(0.8),
    titleStyle(text(scene, 0, top + 150, Phaser.Utils.Array.GetRandom(t.winTitles), { size: 32, weight: "700", color: C.yellow })),
    ...stars,
    text(scene, 0, top + 254, t.winTime(s.time, s.n), { size: 17 }).setOrigin(0.5),
    text(scene, 0, top + 282, t.winHints(s.hints), { size: 17 }).setOrigin(0.5),
  ], [t.close, onClose], [t.next, onNext], onClose);
}

/** Out of lives: a sulking cat, three empty hearts, and Try again / New. */
export function lostPopup(scene: Phaser.Scene, screenH: number, onRetry: () => void, onNew: () => void, onClose: () => void) {
  const t = T(), ch = 360, top = -ch / 2;
  const cat = catImage(scene, 0, top + 64, 96, "cat-bad");
  scene.tweens.add({ targets: cat, angle: { from: -6, to: 6 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  const hearts = [0, 1, 2].map(k => {
    const h = text(scene, (k - 1) * 44, top + 186, "🤍", { size: 30 }).setOrigin(0.5).setScale(0);
    scene.tweens.add({ targets: h, scale: 1, duration: 350, delay: 250 + k * 120, ease: "Back.Out" });
    return h;
  });
  return popup(scene, screenH, ch, [
    cat,
    titleStyle(text(scene, 0, top + 136, t.lostTitle, { size: 30, weight: "700", color: C.pink })),
    ...hearts,
    text(scene, 0, top + 248, t.lostBody, { size: 15, align: "center" }).setOrigin(0.5).setLineSpacing(4),
  ], [t.retry, onRetry], [t.newBtn, onNew], onClose);
}
