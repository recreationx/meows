// The start screen: bobbing cat, rainbow title, Play / Edit, and the language switch.
import { W, C } from "../theme";
import { BaseScene, TOP_BAR_Y } from "./BaseScene";
import { catImage } from "../ui/art";
import { button, logo } from "../ui/widgets";
import { T, lang, setLang } from "../i18n";
import { game, prefs } from "../state";

export class StartScene extends BaseScene {
  constructor() { super("start"); }

  create() {
    this.setup();
    const t = T();
    button(this, W - 14 - 30, TOP_BAR_Y, 60, 40, t.langBtn, () => { setLang(lang === "zh" ? "en" : "zh"); this.scene.restart(); },
      { size: 15, radius: 14 });

    // the cat pops in, then keeps bobbing
    const catY = this.H * 0.29, cat = catImage(this, W / 2, catY, 150), s = cat.scale;
    cat.setScale(s * 0.3).setAngle(-20).setAlpha(0);
    this.tweens.add({ targets: cat, scale: s, angle: 0, alpha: 1, duration: 600, ease: "Back.Out",
      onComplete: () => this.tweens.add({ targets: cat, y: catY - 6, angle: 4, duration: 1200, yoyo: true, repeat: -1, ease: "Sine.InOut" }) });

    // the title drops in letter by letter
    const logoY = catY + 112;
    logo(this, W / 2, logoY, t.logo, 60, true).forEach((l, i) => {
      const y = l.y;
      l.setY(y - 60).setScale(0.4).setAlpha(0);
      this.tweens.add({ targets: l, y, scale: 1, alpha: 1, duration: 550, delay: 150 + i * 70, ease: "Back.Out" });
    });

    // the two big buttons slide up
    const big = { size: 25, radius: 22 };
    const play = button(this, W / 2, logoY + 96, 280, 66, t.startPlay,
      () => this.go("puzzle", () => game.newPuzzle(prefs.size)), { ...big, fill: C.yellow });   // always a fresh puzzle
    const edit = button(this, W / 2, logoY + 180, 280, 66, t.startEdit, () => this.go("edit"), { ...big, fill: C.pink });
    for (const b of [play, edit]) {
      const y = b.y;
      b.setY(y + 20).setAlpha(0);
      this.tweens.add({ targets: b, y, alpha: 1, duration: 450, delay: 450, ease: "Cubic.Out" });
    }
  }
}
