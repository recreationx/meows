// The hint card: what the hint found, why, and a button to apply it.
import Phaser from "phaser";
import { C } from "../../theme";
import type { Hint } from "../../logic/game";
import { T } from "../../i18n";
import { text, wrap } from "../../ui/text";
import { button, chunkyBox } from "../../ui/widgets";

const PAD = 14, CLOSE = 34;

/** Build the card, `w` wide, with its top-left at (0, 0). Returns it and its height. */
export function hintCard(scene: Phaser.Scene, w: number, hint: Hint, n: number, onApply: () => void, onClose: () => void) {
  const t = T(), { title, body } = t.hintText(hint, n);
  const titleText = text(scene, PAD, 12, wrap("🐱 " + title, w - PAD * 2 - CLOSE - 10, { size: 17 }), { size: 17 });
  // the explanation starts below the ✕ button, so long (Chinese) lines never run under it
  const bodyY = Math.max(titleText.y + titleText.height, 12 + CLOSE + 4) + 8;
  const bodyText = text(scene, PAD, bodyY, wrap(body, w - PAD * 2, { body: true, size: 14 }), { body: true, size: 14 }).setLineSpacing(3);
  const parts: Phaser.GameObjects.GameObject[] = [titleText, bodyText];
  let bottom = bodyText.y + bodyText.height;
  if (hint.action) {
    parts.push(button(scene, w / 2, bottom + 12 + 23, w - PAD * 2, 46, t.apply[hint.action](hint.cells.size), onApply, { fill: C.purple }));
    bottom += 12 + 46 + 4;
  }
  parts.push(button(scene, w - PAD - CLOSE / 2, 12 + CLOSE / 2, CLOSE, CLOSE, "✕", onClose, { size: 14, radius: 10 }));
  const h = bottom + PAD;
  const card = scene.add.container(0, 0, [chunkyBox(scene.add.graphics(), 0, 0, w, h, 20, C.hintCard, 4), ...parts]);
  return { card, h };
}
