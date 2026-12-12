// The board: a white frame of square tiles, with the maths to find tiles by position.
import Phaser from "phaser";
import { W, INK, C } from "../theme";
import { chunkyBox } from "./widgets";

/** Height of the label row above the board (timer pills, "Paint the regions", messages). */
export const LABEL_H = 46;
const EDGE = 9;                        // frame border + padding around the tiles

/**
 * Size and place a board between `top` and `bottom`, leaving `chrome` px for the label row and anything below it.
 * Returns the board's outer size and the y of its container (centred in the free space).
 */
export function fitBoard(top: number, bottom: number, chrome: number) {
  const free = bottom - top - chrome;
  const size = Math.min(W - 28, Math.max(220, free));
  return { size, y: top + Math.max(0, (free - size) / 2) };
}

export class BoardView {
  readonly container: Phaser.GameObjects.Container;
  readonly tile: number;               // tile size
  readonly radius: number;             // tile corner radius
  private readonly pitch: number;      // tile + gap

  /** The container's origin is the top-centre of the label row; the frame sits LABEL_H below it. */
  constructor(scene: Phaser.Scene, y: number, readonly n: number, readonly size: number) {
    const gap = n <= 9 ? 3 : 2;
    this.tile = (size - EDGE * 2 - gap * (n - 1)) / n;
    this.pitch = this.tile + gap;
    this.radius = n <= 6 ? 10 : n <= 9 ? 8 : 6;
    this.container = scene.add.container(W / 2, y);
    this.container.add(chunkyBox(scene.add.graphics(), -size / 2, LABEL_H, size, size, EDGE + this.radius, C.white, 6));
  }

  /** Centre of tile i, in the container's coordinates. */
  center(i: number): [number, number] {
    const r = Math.floor(i / this.n), c = i % this.n;
    return [-this.size / 2 + EDGE + c * this.pitch + this.tile / 2, LABEL_H + EDGE + r * this.pitch + this.tile / 2];
  }

  /** Which tile is under a point in world units, or -1. Works while the board is moved or scaled. */
  cellAt(wx: number, wy: number) {
    const k = this.container, s = k.scale, step = (this.size - EDGE * 2) / this.n;
    const c = Math.floor(((wx - k.x) / s + this.size / 2 - EDGE) / step), r = Math.floor(((wy - k.y) / s - LABEL_H - EDGE) / step);
    return c < 0 || r < 0 || c >= this.n || r >= this.n ? -1 : r * this.n + c;
  }

  /** The frame's rounded-corner radius (for a ring drawn around it). */
  get frameRadius() { return EDGE + this.radius; }
}

/**
 * Draw a tile centred on (0, 0): a full square in its colour with a slightly darker band along the bottom.
 * `color` null = not painted yet (pale, with faint diagonal stripes).
 */
export function drawTile(g: Phaser.GameObjects.Graphics, t: number, r: number, color: number | null) {
  const base = color ?? C.empty, h = t / 2;
  g.clear()
    .fillStyle(base, 1).fillRoundedRect(-h, -h, t, t, r)
    .fillStyle(INK, 0.16).fillRoundedRect(-h, -h, t, t, r)
    .fillStyle(base, 1).fillRoundedRect(-h, -h, t, t - 3, r);
  if (color === null) {
    g.lineStyle(2, 0x7f7f7f, 0.18);                 // stripes x − y = c, kept inside the rounded corners
    const e = h - 3;
    for (let c = -2 * e + 7; c < 2 * e; c += 8) {
      const x1 = Math.max(-e, c - e), x2 = Math.min(e, c + e);
      if (x2 - x1 > 3) g.lineBetween(x1, x1 - c, x2, x2 - c);
    }
  }
  g.lineStyle(1, INK, 0.16).strokeRoundedRect(-h, -h, t, t, r);
}

/**
 * Follow a finger across the board: calls `visit` with every tile passed between the last point and this one,
 * stepping in small increments so fast swipes don't skip tiles.
 */
export class Swipe {
  private x: number; private y: number;
  constructor(private board: BoardView, p: Phaser.Input.Pointer) { this.x = p.worldX; this.y = p.worldY; }
  move(p: Phaser.Input.Pointer, visit: (i: number) => void) {
    const dx = p.worldX - this.x, dy = p.worldY - this.y, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    for (let k = 1; k <= steps; k++) {
      const i = this.board.cellAt(this.x + dx * k / steps, this.y + dy * k / steps);
      if (i >= 0) visit(i);
    }
    this.x = p.worldX; this.y = p.worldY;
  }
}
