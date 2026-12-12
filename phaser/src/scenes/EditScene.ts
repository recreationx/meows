// The editor: paint your own board, check it with the solver, then ▶ Play it.
import Phaser from "phaser";
import { W, INK, C, REGION_COLORS, css } from "../theme";
import { MIN, MAX } from "../logic/game";
import { solve, generatePuzzle } from "../logic/solver";
import { T } from "../i18n";
import { game, prefs } from "../state";
import { BaseScene, TOP_BAR_Y } from "./BaseScene";
import { BoardView, LABEL_H, Swipe, drawTile, fitBoard } from "../ui/board";
import { catImage } from "../ui/art";
import { text, wrap } from "../ui/text";
import { button, fitWidth, Pill, segmented, sheetPanel, statusColor, stepper, type Button, type StatusKind } from "../ui/widgets";

type Tool = "paint" | "fill" | "erase";
const UNPAINTED = -1;
const PAD = 16, ROW_H = 44;            // bottom sheet spacing

export class EditScene extends BaseScene {
  private n = 8;
  private grid: number[] = [];         // region of each cell, or UNPAINTED
  private colour = 0;                  // the selected palette colour (kept between visits)
  private tool: Tool = "paint";
  private answer: number[] | null = null;   // the solver's answer, while it's shown on the board

  private board: BoardView | null = null;
  private tiles: Phaser.GameObjects.Graphics[] = [];
  private cats: (Phaser.GameObjects.Image | null)[] = [];
  private label!: Pill;                // "Paint the regions"; messages replace it
  private status!: Phaser.GameObjects.Text;
  private sheet: Phaser.GameObjects.Container | null = null;
  private sheetTop = 0;
  private redrawPalette = () => {};
  private redrawTools = () => {};
  private hideBtn!: Button;
  private swipe: Swipe | null = null;
  private saveTimer: Phaser.Time.TimerEvent | null = null;

  constructor() { super("edit"); }

  create() {
    this.setup();
    const d = prefs.draft;
    this.n = d?.n ?? 8;
    this.grid = d ? d.grid.slice() : new Array(64).fill(UNPAINTED);
    if (this.colour >= this.n) this.colour = 0;
    this.board = null; this.sheet = null; this.swipe = null;

    this.topBarTitle();
    const t = T(), pw = fitWidth(t.playBoard);
    button(this, W - 14 - 46 - 8 - pw / 2, TOP_BAR_Y, pw, 42, t.playBoard, () => this.play(), { fill: C.green, radius: 14 });
    this.homeButton();
    this.rebuild();
    this.setupInput();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.save());   // leaving, or re-laid out after a resize
  }

  /** Lay out the sheet, then fit the board into the space above it. */
  private rebuild() {
    this.answer = null;
    this.buildSheet();
    this.buildBoard();
  }

  private get b() { return this.board!; }

  // ---------------------------------------------------------------- bottom sheet

  /** Size, New and Clear; the palette; the tools, hide-answer and Solve. */
  private buildSheet() {
    this.sheet?.destroy();
    const t = T(), n = this.n, half = ROW_H / 2;
    // up to 8 colours fit on one row; bigger boards use two shorter rows so the swatches stay wide enough to tap
    const rows = n <= 8 ? 1 : 2, swatchH = rows === 1 ? 38 : 32, paletteH = rows * swatchH + (rows - 1) * 8;
    const r1 = 14 + half, paletteTop = r1 + half + 14, r3 = paletteTop + paletteH + 14 + half, h = r3 + half + 18;
    this.sheetTop = this.H - h;

    const size = stepper(this, PAD, r1, 140, ROW_H, n, MIN, MAX, s => this.resize(s));
    const clearW = 52, nx = PAD + 140 + 10, nw = W - PAD - clearW - 10 - nx;
    const fresh = button(this, nx + nw / 2, r1, nw, ROW_H, t.newBtn, () => this.randomGrid(), { fill: C.green });
    const clear = button(this, W - PAD - clearW / 2, r1, clearW, ROW_H, "🧹", () => this.clearGrid(), { fill: C.red, size: 20 });

    const palette = this.palette(paletteTop, rows, swatchH);

    const tools = segmented<Tool>(this, PAD, r3, ROW_H, [["paint", t.brush], ["fill", t.fill], ["erase", "🧽"]],
      () => this.tool, tool => { this.tool = tool; this.redrawPalette(); this.redrawTools(); });
    this.redrawTools = tools.redraw;
    const solveW = fitWidth(t.solve, 16, 88) - 4;
    const solveBtn = button(this, W - PAD - solveW / 2, r3, solveW, ROW_H, t.solve, () => this.runSolve(), { fill: C.pink });
    this.hideBtn = button(this, W - PAD - solveW - 10 - 24, r3, 48, ROW_H, "🙈", () => this.showAnswer(null), { size: 20 })
      .setEnabled(false);

    this.sheet = this.add.container(0, this.sheetTop,
      [sheetPanel(this, h), size, fresh, clear, ...palette, tools.container, this.hideBtn, solveBtn]);
  }

  /** One swatch per region. The selected one is lifted with a tick; a red dot marks colours not used yet. */
  private palette(top: number, rows: number, h: number) {
    const n = this.n, cols = Math.ceil(n / rows), gap = 7, w = (W - PAD * 2 - gap * (cols - 1)) / cols;
    const r = Math.min(12, w / 3), tick = Math.min(11, w / 2 - 3), dot = Math.min(6, w / 5);
    const swatches = REGION_COLORS.slice(0, n).map((colour, k) => {
      const g = this.add.graphics();
      const c = this.add.container(PAD + (k % cols) * (w + gap) + w / 2, top + Math.floor(k / cols) * (h + 8) + h / 2, [g]);
      c.setSize(w + gap, h + 8).setInteractive({ useHandCursor: true });        // the tap area covers the gaps too
      c.on("pointerup", () => {
        this.colour = k;
        if (this.tool === "erase") this.tool = "paint";
        this.redrawPalette(); this.redrawTools();
      });
      const draw = () => {
        const on = k === this.colour && this.tool !== "erase", lift = on ? -3 : 0, y = -h / 2 + lift;
        g.clear()
          .fillStyle(INK, 1).fillRoundedRect(-w / 2, y + (on ? 6 : 3), w, h, r)
          .fillStyle(colour, 1).fillRoundedRect(-w / 2, y, w, h, r)
          .lineStyle(3, INK, 1).strokeRoundedRect(-w / 2, y, w, h, r);
        if (on) {
          const s = tick / 11;
          g.fillStyle(C.white, 1).fillCircle(0, lift, tick).lineStyle(2, INK, 1).strokeCircle(0, lift, tick)
            .lineStyle(3, INK, 1).lineBetween(-5 * s, lift, -s, lift + 4 * s).lineBetween(-s, lift + 4 * s, 5 * s, lift - 4 * s);
        }
        if (!this.grid.includes(k))
          g.fillStyle(C.error, 1).fillCircle(w / 2 - 2, y + 2, dot).lineStyle(2, INK, 1).strokeCircle(w / 2 - 2, y + 2, dot);
      };
      return { c, draw };
    });
    this.redrawPalette = () => swatches.forEach(s => s.draw());
    this.redrawPalette();
    return swatches.map(s => s.c);
  }

  // ---------------------------------------------------------------- board

  private buildBoard() {
    this.board?.container.destroy();
    const { size, y } = fitBoard(66, this.sheetTop - 14, LABEL_H + 6);
    const board = this.board = new BoardView(this, y, this.n, size), k = board.container;
    this.label = new Pill(this, k, -size / 2, "left").set(T().paint);
    this.tiles = []; this.cats = [];
    for (let i = 0; i < this.n * this.n; i++) {
      const [x, y] = board.center(i), g = this.add.graphics().setPosition(x, y);
      this.drawCell(g, i);
      k.add(g);
      this.tiles.push(g); this.cats.push(null);
    }
    this.status = text(this, 0, 18, "", { size: 14, align: "center" }).setOrigin(0.5);
    k.add(this.status);
  }

  private drawCell(g: Phaser.GameObjects.Graphics, i: number) {
    drawTile(g, this.b.tile, this.b.radius, this.grid[i] === UNPAINTED ? null : REGION_COLORS[this.grid[i]]);
  }

  /** Show the solver's answer as cats on the board (null hides it). */
  private showAnswer(answer: number[] | null) {
    this.answer = answer;
    if (!answer) this.setStatus("");
    const n = this.n;
    for (let i = 0; i < n * n; i++) {
      const want = !!answer && answer[Math.floor(i / n)] === i % n, cat = this.cats[i];
      if (want && !cat) {
        const [x, y] = this.b.center(i), img = catImage(this, x, y, this.b.tile * 0.94), s = img.scale;
        img.setScale(s * 0.2).setAngle(-25).setAlpha(0);
        this.tweens.add({ targets: img, scale: s, angle: 0, alpha: 1, duration: 320, delay: Math.floor(i / n) * 40, ease: "Back.Out" });
        this.b.container.add(img);
        this.cats[i] = img;
      } else if (!want && cat) {
        this.cats[i] = null;
        this.tweens.add({ targets: cat, scale: cat.scale * 0.4, alpha: 0, duration: 140, onComplete: () => cat.destroy() });
      }
    }
    this.hideBtn.setEnabled(!!answer);
  }

  private setStatus(msg: string, kind: StatusKind = "") {
    this.status.setText(wrap(msg, this.b.size, { size: 14 })).setColor(css(statusColor(kind)));
    this.label.setVisible(!msg);
  }

  // ---------------------------------------------------------------- painting: drag to paint, tap to fill

  private setupInput() {
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length || this.isLeaving) return;
      const i = this.b.cellAt(p.worldX, p.worldY);
      if (i < 0) return;
      if (this.tool === "fill") { this.floodFill(i); return; }
      this.swipe = new Swipe(this.b, p);
      this.paint(i);
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => { if (p.isDown) this.swipe?.move(p, i => this.paint(i)); });
    const end = () => { this.swipe = null; };
    this.input.on("pointerup", end);
    this.input.on("pointerupoutside", end);
  }

  /** What painting puts down: the selected colour, or nothing with the eraser. */
  private get brush() { return this.tool === "erase" ? UNPAINTED : this.colour; }

  private paint(i: number) {
    if (this.grid[i] === this.brush) return;
    this.grid[i] = this.brush;
    this.edited([i]);
  }

  /** Repaint the whole same-coloured patch that `start` belongs to. */
  private floodFill(start: number) {
    const to = this.brush, from = this.grid[start], n = this.n, changed: number[] = [], stack = [start];
    if (from === to) return;
    while (stack.length) {
      const i = stack.pop()!;
      if (this.grid[i] !== from) continue;
      this.grid[i] = to; changed.push(i);
      const r = Math.floor(i / n), c = i % n;
      if (r > 0) stack.push(i - n);
      if (r < n - 1) stack.push(i + n);
      if (c > 0) stack.push(i - 1);
      if (c < n - 1) stack.push(i + 1);
    }
    this.edited(changed);
  }

  /** After painting: redraw those tiles with a little pop, drop the shown answer, and save soon. */
  private edited(cells: number[]) {
    for (const i of cells) {
      const g = this.tiles[i];
      this.drawCell(g, i);
      this.tweens.killTweensOf(g);
      g.setScale(0.88);
      this.tweens.add({ targets: g, scale: 1, duration: 180, ease: "Back.Out" });
    }
    if (this.answer) this.showAnswer(null); else this.setStatus("");
    this.redrawPalette();
    this.saveTimer?.remove();
    this.saveTimer = this.time.delayedCall(300, () => this.save());
  }

  private save() { prefs.draft = { n: this.n, grid: this.grid.slice() }; }

  // ---------------------------------------------------------------- whole-board actions

  /** Change the grid size, keeping what's painted where it still fits. */
  private resize(s: number) {
    const old = this.grid, oldN = this.n, grid = new Array(s * s).fill(UNPAINTED);
    for (let r = 0; r < Math.min(s, oldN); r++)
      for (let c = 0; c < Math.min(s, oldN); c++) { const v = old[r * oldN + c]; grid[r * s + c] = v < s ? v : UNPAINTED; }
    this.n = s; this.grid = grid;
    if (this.colour >= s) this.colour = 0;
    this.rebuild(); this.save();
  }

  private randomGrid() {
    this.setStatus(T().generating);
    this.time.delayedCall(30, () => {                        // let "Generating…" show first
      this.grid = generatePuzzle(this.n);
      this.rebuild(); this.save();
      this.setStatus(T().newGrid);
    });
  }

  private clearGrid() { this.grid = new Array(this.n * this.n).fill(UNPAINTED); this.rebuild(); this.save(); }

  /** What stops the board being a puzzle yet (unpainted cells, unused colours), or null. */
  private problem() {
    const t = T(), unpainted = this.grid.filter(v => v === UNPAINTED).length;
    if (unpainted) return t.unpainted(unpainted);
    const missing = [...Array(this.n).keys()].filter(k => !this.grid.includes(k));
    return missing.length ? t.missing(this.n, missing) : null;
  }

  private runSolve() {
    const err = this.problem();
    if (err) { this.setStatus(err, "error"); return; }
    const t0 = performance.now(), sols = solve(this.grid, this.n, 2), ms = performance.now() - t0;
    if (!sols.length) { this.showAnswer(null); this.setStatus(T().noSolution, "error"); return; }
    this.showAnswer(sols[0]);
    this.setStatus(T().solvedEdit(ms, sols.length === 1), sols.length === 1 ? "ok" : "");
  }

  /** ▶ Play: send this board straight into a game. */
  private play() {
    const err = this.problem() ?? (solve(this.grid, this.n, 1).length ? null : T().unplayable);
    if (err) { this.setStatus(err, "error"); return; }
    this.go("puzzle", () => game.load(this.n, this.grid.slice()));
  }
}
