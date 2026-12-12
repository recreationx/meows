// Entry point: wait briefly for the fonts, then start the game.
import Phaser from "phaser";
import { unlock } from "./audio/sound";
import { W, R, logicalHeight } from "./theme";
import { allChineseText } from "./i18n";
import { StartScene } from "./scenes/StartScene";
import { PuzzleScene } from "./scenes/PuzzleScene";
import { EditScene } from "./scenes/EditScene";
import { game as puzzle, prefs } from "./state";

/** Load the fonts before any text is measured. The Chinese font comes in pieces, so ask for every character the game uses. */
async function fontsReady() {
  const loads = ['600 20px Fredoka', '700 20px Fredoka', '700 20px Nunito', '20px "ZCOOL KuaiLe"']
    .map(f => document.fonts.load(f, f.includes("ZCOOL") ? allChineseText() : "Meows 0123456789"));
  // never wait more than 2.5 s: if the fonts are blocked, the phone's own fonts are used
  await Promise.race([Promise.allSettled(loads), new Promise(r => setTimeout(r, 2500))]);
}

fontsReady().then(() => {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    width: W * R,
    height: logicalHeight() * R,
    transparent: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 1 },
    scene: [StartScene, PuzzleScene, EditScene],
  });
  // audio can only start from a tap, so every tap gives it the chance (cheap once it's running)
  for (const ev of ["pointerdown", "touchend", "keydown"]) addEventListener(ev, unlock, { capture: true, passive: true });
  if (import.meta.env.DEV) Object.assign(window, { __meows: game, __meowsState: { game: puzzle, prefs } });   // for testing from the console

  // screens are laid out for the phone's shape: if that changes, lay the current screen out again
  let h = logicalHeight(), timer = 0;
  addEventListener("resize", () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (logicalHeight() === h) return;
      h = logicalHeight();
      game.scale.setGameSize(W * R, h * R);
      for (const s of game.scene.getScenes(true)) s.scene.restart();
    }, 150);
  });
});
