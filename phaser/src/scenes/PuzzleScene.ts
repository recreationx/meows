// The puzzle screen: the board, timer, lives, hints, ⚙️ menu and the end-of-round popups.
import Phaser from "phaser";
import { W, C, DEPTH, REGION_COLORS, css } from "../theme";
import { EMPTY, X, Q, LIVES, type Hint, type Mark } from "../logic/game";
import { T } from "../i18n";
import { game, prefs } from "../state";
import { BaseScene } from "./BaseScene";
import { BoardView, LABEL_H, Swipe, fitBoard } from "../ui/board";
import { text, wrap } from "../ui/text";
import { button, Pill, statusColor, type Button, type StatusKind } from "../ui/widgets";
import { confetti } from "../ui/effects";
import { sfx } from "../audio/sound";
import { TileView, type TileSymbol } from "./puzzle/TileView";
import { hintCard } from "./puzzle/hintCard";
import { winPopup, lostPopup } from "./puzzle/popups";
import { settingsMenu } from "./puzzle/settingsMenu";

const BUTTON_H = 52;
const DOUBLE_TAP_MS = 320;
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/**
 * A touch on the board: a tap toggles ✕; dragging marks (or clears) ✕ along the way. Cats and red ✕s ignore both.
 * Two quick taps on one tile put a cat there (see doubleTap).
 */
interface Gesture { start: number; last: number; drag: null | "mark" | "unmark"; before: Mark[]; orig: Mark; tapped: boolean; swipe: Swipe; count: number }
/** The last plain tap, so a second tap on the same tile can make it a double-tap. */
interface Tap { cell: number; time: number; changed: boolean }

export class PuzzleScene extends BaseScene {
  private board!: BoardView;
  private boardY = 0;                  // the board's resting position (it glides up when the hint card needs room)
  private tiles: TileView[] = [];
  private highlight!: { area: Phaser.GameObjects.Graphics; reason: Phaser.GameObjects.Graphics; move: Phaser.GameObjects.Graphics };
  private ring!: Phaser.GameObjects.Graphics;
  private timer!: Pill;
  private hintCount!: Pill;
  private hearts!: Pill;
  private status!: Phaser.GameObjects.Text;
  private undoBtn!: Button;
  private hintBtn!: Button;
  private buttonsTop = 0;
  private card: Phaser.GameObjects.Container | null = null;
  private popup: Phaser.GameObjects.Container | null = null;   // win / out-of-lives
  private closeMenu: (() => void) | null = null;
  private gesture: Gesture | null = null;
  private lastTap: Tap | null = null;
  private cleared = new Set<string>();   // finished rows/columns/regions, so each one cheers only when it's finished
  private sizeTimer: Phaser.Time.TimerEvent | null = null;

  constructor() { super("puzzle"); }

  create() {
    this.setup();
    if (!game.grid.length) game.newPuzzle(prefs.size);
    this.cleared = new Set(game.clearedUnits().map(u => u.key));
    this.tiles = []; this.card = null; this.popup = null; this.closeMenu = null; this.gesture = null; this.lastTap = null; this.sizeTimer = null;

    this.topBarTitle();
    this.homeButton();
    this.buildButtons();
    this.buildBoard();
    this.setupInput();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.updatePills() });

    if (game.over === "won") this.setStatus(T().solvedPlay(fmt(game.time()), game.hintsUsed), "ok");
    else if (game.over === "revealed") this.setStatus(T().revealed);
    else if (game.over === "lost") this.setStatus(T().lost, "error");
    else if (!game.unique) this.setStatus(T().multi);
    this.refresh();
    if (game.hint) this.showHintCard();
  }

  // ---------------------------------------------------------------- layout

  /** Bottom row: ⚙️ ↶ ↺ and a wide Hint button. */
  private buildButtons() {
    const y = this.H - 46, step = 60, left = 14;
    this.buttonsTop = y - BUTTON_H / 2;
    const icon = (i: number, label: string, fn: () => void) => button(this, left + 26 + i * step, y, 52, BUTTON_H, label, fn, { size: 22 });
    icon(0, "⚙️", () => this.openMenu());
    this.undoBtn = icon(1, "↶", () => this.undo());
    icon(2, "↺", () => this.reset());
    const hx = left + 3 * step, hw = W - 14 - hx;
    this.hintBtn = button(this, hx + hw / 2, y, hw, BUTTON_H + 4, T().hint, () => this.hint(), { fill: C.yellow, size: 20 });
  }

  private buildBoard() {
    const n = game.n, { size, y } = fitBoard(70, this.buttonsTop - 10, LABEL_H + 34);
    const board = this.board = new BoardView(this, y, n, size);
    this.boardY = y;
    const k = board.container;

    // green ring around the board once it's solved (behind the frame)
    const rr = board.frameRadius + 5;
    this.ring = this.add.graphics().lineStyle(6, C.green, 1).strokeRoundedRect(-size / 2 - 5, LABEL_H - 5, size + 10, size + 10, rr).setVisible(false);
    k.addAt(this.ring, 0);
    this.timer = new Pill(this, k, -size / 2, "left");
    this.hintCount = new Pill(this, k, size / 2, "right");
    this.hearts = new Pill(this, k, 0, "center");

    for (let i = 0; i < n * n; i++) {
      const [cx, cy] = board.center(i);
      const tile = new TileView(this, cx, cy, board.tile, board.radius, REGION_COLORS[game.grid[i]]);
      k.add(tile.box);
      this.tiles.push(tile);
    }
    const g = () => this.add.graphics();
    this.highlight = { area: g(), reason: g(), move: g() };
    k.add([this.highlight.area, this.highlight.reason, this.highlight.move]);
    this.tweens.add({ targets: this.highlight.move, alpha: 0.35, duration: 550, yoyo: true, repeat: -1, ease: "Sine.InOut" });

    this.status = text(this, 0, LABEL_H + size + 16, "", { size: 15, align: "center" }).setOrigin(0.5, 0);
    k.add(this.status);
  }

  // ---------------------------------------------------------------- input

  private setupInput() {
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length || game.over || this.popup || this.closeMenu) return;
      const i = this.board.cellAt(p.worldX, p.worldY);
      if (i < 0) return;
      const last = this.lastTap;
      this.lastTap = null;
      if (last && last.cell === i && this.time.now - last.time < DOUBLE_TAP_MS) {
        if (last.changed) game.undo();                          // take back the first tap of the pair
        this.doubleTap(i);
        return;
      }
      const fixed = game.fixed(i);
      this.gesture = { start: i, last: i, drag: null, before: game.marks.slice(), orig: game.marks[i], tapped: !fixed, swipe: new Swipe(this.board, p), count: 0 };
      if (fixed) { this.tiles[i].nudge(); sfx.nudge(); return; }             // taps don't change it (but you can start a swipe here)
      this.tiles[i].squish(true);
      game.marks[i] = game.marks[i] === X ? EMPTY : X;          // respond the instant you touch
      if (game.marks[i] === X) sfx.mark(); else sfx.unmark();
      this.refresh();
    });

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      const g = this.gesture;
      if (!g || !p.isDown) return;
      const swiped = new Set<number>();
      g.swipe.move(p, i => {
        if (i === g.last) return;
        if (!g.drag) {                                          // it's a drag after all: undo the tap, mark ✕ instead
          if (g.tapped) game.marks[g.start] = g.orig;
          g.drag = g.orig === X ? "unmark" : "mark";
          if (this.dragMark(g.start)) this.swipeSound(g);
          this.tiles[g.start].squish(false);
          swiped.add(g.start);
        }
        if (this.dragMark(i)) { navigator.vibrate?.(4); this.swipeSound(g); }   // a tiny tick for each ✕ drawn (or cleared)
        swiped.add(i);
        g.last = i;
      });
      if (swiped.size) this.refresh(false, swiped);
    });

    const end = () => {
      const g = this.gesture;
      if (!g) return;
      this.gesture = null;
      if (g.tapped) this.tiles[g.start].squish(false);
      const moves = game.history.length, hadHint = !!game.hint, won = game.commit(g.before);
      this.lastTap = g.drag ? null : { cell: g.start, time: this.time.now, changed: game.history.length > moves };
      if (hadHint && !game.hint) this.hideHintCard();
      if (won) this.onWin(); else this.setStatus(game.unique ? "" : T().multi);
      this.refresh(won);
    };
    this.input.on("pointerup", end);
    this.input.on("pointerupoutside", end);
  }

  /** Each ✕ along a swipe plays the next note up a scale (going down when clearing). */
  private swipeSound(g: Gesture) { if (g.drag === "mark") sfx.mark(g.count++); else sfx.unmark(g.count++); }

  /** Mark (or clear) a ✕ under a dragging finger (cats and red ✕s are skipped). Returns true if the tile changed. */
  private dragMark(i: number) {
    const drag = this.gesture!.drag;
    if (game.fixed(i)) return false;
    if (drag === "mark" && game.marks[i] === EMPTY) { game.marks[i] = X; return true; }
    if (drag === "unmark" && game.marks[i] === X) { game.marks[i] = EMPTY; return true; }
    return false;
  }

  /** Double-tap: put a cat here. It's checked at once: a right one stays for good, a wrong one leaves a red ✕ and costs a life. */
  private doubleTap(i: number) {
    const hadHint = !!game.hint, result = game.placeCat(i);
    if (hadHint && !game.hint) this.hideHintCard();
    switch (result) {
      case null:
        this.tiles[i].nudge(); sfx.nudge();
        break;
      case "placed":
        navigator.vibrate?.(12); sfx.cat();
        this.setStatus(game.unique ? "" : T().multi);
        break;
      case "won":
        sfx.cat();
        this.onWin();
        break;
      case "wrong": case "lost":
        this.tiles[i].reject(); sfx.wrong();
        this.loseLife();
        if (result === "lost") this.onLose(); else this.setStatus(T().wrongLock(game.lives), "error");
        break;
    }
    this.refresh(result === "won", undefined, result === "placed" ? i : -1);
  }

  /** A heart breaks: the hearts bounce, the board shudders, and the phone buzzes. */
  private loseLife() {
    this.hearts.pulse();
    navigator.vibrate?.([30, 40, 30]);
    const k = this.board.container;
    this.tweens.add({ targets: k, x: { from: W / 2 - 7, to: W / 2 + 7 }, duration: 50, yoyo: true, repeat: 2, onComplete: () => k.setX(W / 2) });
  }

  // ---------------------------------------------------------------- drawing the game state

  /**
   * Bring every tile, highlight and button up to date. `popCats` makes every cat pop in again, row by row;
   * `swiped` = tiles a finger just dragged over.
   */
  private refresh(popCats = false, swiped?: Set<number>, placed = -1) {
    const ripple = (i: number) => { const [r, c] = game.rc(i), [pr, pc] = game.rc(placed); return Math.max(Math.abs(r - pr), Math.abs(c - pc)); };
    const bad = game.conflicts(), dots = game.over || !prefs.dots ? new Set<number>() : game.blocked(), h = game.hint;
    for (let i = 0; i < game.n * game.n; i++) {
      const hinted = h?.cells.has(i);
      const sym: TileSymbol = game.wrong[i] ? "wrongX"
        : game.marks[i] === Q ? (bad.has(i) ? "crossCat" : "cat")
        : game.marks[i] === X ? "x"
        : hinted && h!.action === "queen" ? "hintCat"
        : hinted && h!.action === "x" ? "hintX"
        : dots.has(i) ? "dot" : "";
      const cat = sym === "cat" || sym === "crossCat";
      this.tiles[i].show(sym, {
        popDelay: popCats && cat ? game.rc(i)[0] * 40 : undefined, swiped: swiped?.has(i),
        landed: i === placed, delay: placed >= 0 ? 180 + ripple(i) * 45 : 0,   // new dots spread out from the new cat
      });
      this.tiles[i].setBad(bad.has(i));
    }
    this.cheerCleared(popCats || game.over !== null, placed >= 0 ? 380 : 60);
    this.drawHighlights(h);
    this.ring.setVisible(game.over === "won");
    this.undoBtn.setEnabled(game.history.length > 0 && !game.over);
    this.hintBtn.setEnabled(!game.over);
    this.updatePills();
  }

  /**
   * A row, column or region you just finished does a wave: its tiles hop and flash one after another, starting from
   * its cat. `quiet` just takes note (the win has its own party). `wait` lets a new cat's face animation play first.
   */
  private cheerCleared(quiet: boolean, wait: number) {
    const now = game.clearedUnits(), fresh = now.filter(u => !this.cleared.has(u.key));
    this.cleared = new Set(now.map(u => u.key));
    if (quiet || !fresh.length) return;
    const when = new Map<number, number>();
    for (const u of fresh) {
      const [cr, cc] = game.rc(u.cat);
      for (const i of u.cells) {
        const [r, c] = game.rc(i), d = wait + (Math.abs(r - cr) + Math.abs(c - cc)) * 35;
        when.set(i, Math.min(when.get(i) ?? Infinity, d));
      }
    }
    for (const [i, d] of when) this.tiles[i].cheer(d);
    this.time.delayedCall(wait, () => sfx.cleared());
  }

  /** The hint's unit is lightened, its reasons get dashed outlines, and its move pulses. */
  private drawHighlights(h: Hint | null) {
    const { area, reason, move } = this.highlight, t = this.board.tile;
    area.clear(); reason.clear(); move.clear();
    if (!h) return;
    const at = (i: number) => this.board.center(i);
    area.fillStyle(0xffffff, 0.45);
    for (const i of h.area) if (!h.cells.has(i)) { const [x, y] = at(i); area.fillRoundedRect(x - t / 2, y - t / 2, t, t, 6); }
    reason.lineStyle(2, C.highlight, 1);
    for (const i of h.reason) if (!h.cells.has(i)) { const [x, y] = at(i); dashedSquare(reason, x, y, t / 2 - 3); }
    move.lineStyle(3, C.highlight, 1);
    for (const i of h.cells) { const [x, y] = at(i); move.strokeRoundedRect(x - t / 2 + 2, y - t / 2 + 2, t - 4, t - 4, 7); }
  }

  private updatePills() {
    this.timer.set("⏱ " + fmt(game.time()));
    this.hintCount.set(game.hintsUsed ? `🐾 ${game.hintsUsed}` : "");
    this.hearts.set("❤️".repeat(game.lives) + "🤍".repeat(LIVES - game.lives));
  }

  private setStatus(msg: string, kind: StatusKind = "") {
    this.status.setText(wrap(msg, W - 40, { size: 15 })).setColor(css(statusColor(kind)));
  }

  // ---------------------------------------------------------------- actions

  private newPuzzle(n = game.n) {
    this.setStatus(T().generating);
    this.time.delayedCall(30, () => { game.newPuzzle(n); this.scene.restart(); });   // let "Generating…" show first
  }
  private reveal() { game.reveal(); this.hideHintCard(); this.setStatus(T().revealed); this.refresh(true); }
  private undo() { if (game.undo()) { this.hideHintCard(); this.setStatus(""); this.refresh(); } }
  private reset() { game.start(); this.hideHintCard(); this.setStatus(T().boardReset); this.refresh(); }
  private hint() { if (game.giveHint()) { this.setStatus(""); this.showHintCard(); this.refresh(); } }
  private applyHint() {
    const won = game.applyHint();
    this.hideHintCard();
    if (won) this.onWin();
    this.refresh(won);
  }

  private openMenu() {
    if (this.closeMenu || this.popup) return;
    this.closeMenu = settingsMenu(this, this.H, {
      size: game.n, dots: prefs.dots, canReveal: !game.over || game.over === "lost",
      onSize: n => {                                          // deal the new size once you stop tapping
        this.sizeTimer?.remove();
        this.sizeTimer = this.time.delayedCall(450, () => { if (n !== game.n) { prefs.size = n; this.newPuzzle(n); } });
      },
      onNew: () => this.newPuzzle(),
      onDots: on => { prefs.dots = on; this.refresh(); },
      onReveal: () => this.reveal(),
      onClosed: () => { this.closeMenu = null; },
    });
  }

  // ---------------------------------------------------------------- hint card (floats above the buttons)

  private showHintCard() {
    this.card?.destroy(); this.card = null;
    if (!game.hint) return;
    sfx.hint();
    const { card, h } = hintCard(this, W - 28, game.hint, game.n, () => this.applyHint(),
      () => { game.hint = null; this.hideHintCard(); this.refresh(); });
    const y = this.buttonsTop - 14 - h;
    card.setPosition(14, y + 20).setAlpha(0).setDepth(DEPTH.card);
    this.tweens.add({ targets: card, y, alpha: 1, duration: 250, ease: "Cubic.Out" });
    this.card = card;
    this.glideBoard(y);
  }

  private hideHintCard() {
    const c = this.card;
    if (!c) return;
    this.card = null;
    this.tweens.add({ targets: c, y: c.y + 16, alpha: 0, duration: 150, ease: "Quad.In", onComplete: () => c.destroy() });
    this.glideBoard(null);
  }

  /** Keep the board clear of the hint card: glide up first, and shrink only if there's no other room. */
  private glideBoard(cardTop: number | null) {
    let y = this.boardY, scale = 1;
    if (cardTop !== null) {
      const h = LABEL_H + this.board.size + 8, limit = cardTop - 8, overlap = this.boardY + h - limit;
      if (overlap > 0) {
        y = this.boardY - Math.min(overlap, Math.max(0, this.boardY - 66));
        if (y + h > limit) scale = Math.max(0.55, (limit - y) / h);
      }
    }
    this.tweens.add({ targets: this.board.container, y, scale, duration: 300, ease: "Cubic.Out" });
  }

  // ---------------------------------------------------------------- end of the round

  private onWin() {
    this.setStatus(T().solvedPlay(fmt(game.time()), game.hintsUsed), "ok");
    confetti(this, this.H);
    this.time.delayedCall(250, () => sfx.win());
    this.time.delayedCall(650, () => {
      if (this.popup || game.over !== "won") return;
      this.popup = winPopup(this, this.H, { time: fmt(game.time()), n: game.n, hints: game.hintsUsed },
        () => this.closePopup(), () => { this.closePopup(); this.newPuzzle(); });
    });
  }

  private onLose() {
    this.setStatus(T().lost, "error");
    this.time.delayedCall(600, () => sfx.lose());
    this.time.delayedCall(800, () => {
      if (this.popup || game.over !== "lost") return;
      this.popup = lostPopup(this, this.H,
        () => { this.closePopup(); this.reset(); },
        () => { this.closePopup(); this.newPuzzle(); },
        () => this.closePopup());
    });
  }

  private closePopup() { this.popup?.destroy(); this.popup = null; }
}

/** A dashed square outline centred on (cx, cy), `s` from centre to edge. */
function dashedSquare(g: Phaser.GameObjects.Graphics, cx: number, cy: number, s: number) {
  const dash = 4, gap = 3, corners = [[-s, -s], [s, -s], [s, s], [-s, s]];
  corners.forEach(([x1, y1], k) => {
    const [x2, y2] = corners[(k + 1) % 4], len = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(d + dash, len);
      g.lineBetween(cx + x1 + (x2 - x1) * d / len, cy + y1 + (y2 - y1) * d / len, cx + x1 + (x2 - x1) * e / len, cy + y1 + (y2 - y1) * e / len);
    }
  });
}
