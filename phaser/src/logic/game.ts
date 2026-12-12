// The game's state and rules, independent of how it is drawn.
import { solve, generatePuzzle } from "./solver";

export const EMPTY = 0, X = 1, Q = 2;
export type Mark = typeof EMPTY | typeof X | typeof Q;
export const MIN = 5, MAX = 12;
export const LIVES = 3;

/** What a double-tap did. */
export type CatResult = "placed" | "won" | "wrong" | "lost";

export type UnitType = "region" | "row" | "col";
export interface Unit { type: UnitType; k: number }
export type HintAction = "queen" | "x" | "remove" | "unx";

/** What a hint found, as data rather than sentences, so it can be explained in any language. */
export type HintFacts =
  | { kind: "conflict"; why: Unit | { type: "diag" } }        // two cats attack each other
  | { kind: "wrongQueen" | "wrongX"; cell: number }           // a cat (or ✕) that the solution contradicts
  | { kind: "single" | "block"; unit: Unit }                  // a unit with one spot left / a cell that would empty a unit
  | { kind: "regLines" | "lineRegs"; k: number; dim: 0 | 1; regs: number[]; lines: number[] } // k regions ↔ k lines
  | { kind: "chain"; steps: (Unit & { cell: number })[]; dead: Unit }                         // a cat here forces a dead end
  | { kind: "free" };                                         // nothing simple: a cat from the solution

export type Hint = HintFacts & {
  cells: Set<number>;          // the move
  reason: Set<number>;         // cells that explain why (dashed outline)
  area: Set<number>;           // the unit being discussed (lightened)
  action: HintAction | null;   // null = nothing to apply (e.g. fighting cats: you choose which to remove)
};

interface OpenUnit extends Unit { all: number[]; cand: number[] }

function* combos<T>(arr: T[], k: number, start = 0, pick: T[] = []): Generator<T[]> {
  if (pick.length === k) { yield pick.slice(); return; }
  for (let i = start; i < arr.length; i++) { pick.push(arr[i]); yield* combos(arr, k, i + 1, pick); pick.pop(); }
}

export class Game {
  n = 8;
  grid: number[] = [];          // region of each cell
  marks: Mark[] = [];           // what you've put on each cell: ✕ (tap) or a cat (double-tap; checked, so it stays for good)
  wrong: boolean[] = [];        // red ✕: a cat was tried here and couldn't be right. Permanent, even through undo
  history: Mark[][] = [];       // undo stack of earlier `marks`
  answer: number[] | null = null;
  unique = true;
  hint: Hint | null = null;
  hintsUsed = 0;
  lives = LIVES;                // a wrong cat costs one; at 0 the round is lost
  over: null | "won" | "revealed" | "lost" = null;
  private startT = Date.now();
  private elapsed = 0;

  /** Deal a fresh random puzzle of size n. */
  newPuzzle(n: number) { this.load(n, generatePuzzle(n)); }

  /** Play a given board. */
  load(n: number, grid: number[]) { this.n = n; this.grid = grid; this.start(); }

  /** Start (or restart) the current puzzle: empty board, clock from 0:00. */
  start() {
    const sols = solve(this.grid, this.n, 2);
    this.answer = sols[0] ?? null; this.unique = sols.length === 1;
    this.marks = new Array<Mark>(this.n * this.n).fill(EMPTY);
    this.wrong = new Array<boolean>(this.n * this.n).fill(false);
    this.history = []; this.hint = null; this.hintsUsed = 0; this.lives = LIVES; this.over = null;
    this.startT = Date.now(); this.elapsed = 0;
  }

  /** Milliseconds played (frozen once the game is over). */
  time() { return this.over ? this.elapsed : Date.now() - this.startT; }
  rc(i: number): [number, number] { return [Math.floor(i / this.n), i % this.n]; }

  /** Two cells that can't both hold a cat: same row, column or region, or touching. */
  attacks(a: number, b: number) {
    const [ra, ca] = this.rc(a), [rb, cb] = this.rc(b);
    return ra === rb || ca === cb || this.grid[a] === this.grid[b] || (Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1);
  }
  queens() { return this.marks.flatMap((v, i) => v === Q ? [i] : []); }

  /** Cats that break a rule. */
  conflicts() {
    const q = this.queens(), bad = new Set<number>();
    for (let a = 0; a < q.length; a++)
      for (let b = a + 1; b < q.length; b++)
        if (this.attacks(q[a], q[b])) { bad.add(q[a]); bad.add(q[b]); }
    return bad;
  }

  /** Cells a placed cat already rules out (shown as dots). */
  blocked() {
    const q = this.queens(), s = new Set<number>();
    for (let i = 0; i < this.n * this.n; i++) if (this.marks[i] !== Q && q.some(j => this.attacks(i, j))) s.add(i);
    return s;
  }

  /** A cell nothing but ↺ can change: a cat (always a right one) or a red ✕. */
  fixed(i: number) { return this.marks[i] === Q || this.wrong[i]; }

  /** Record a finished move (`before` = the marks before it). Returns true if it just won the game. */
  commit(before: Mark[]) {
    if (before.every((v, i) => v === this.marks[i])) return false;
    this.history.push(before);
    this.hint = null;
    if (this.queens().length === this.n && this.conflicts().size === 0) { this.finish("won"); return true; }
    return false;
  }

  undo() {
    if (!this.history.length || this.over) return false;
    const cats = this.queens();
    this.marks = this.history.pop()!;
    this.wrong.forEach((w, i) => { if (w) this.marks[i] = X; });   // red ✕s stay
    for (const i of cats) this.marks[i] = Q;                       // and so do cats: undo only takes back ✕s
    this.hint = null;
    return true;
  }

  /**
   * Double-tap: put a cat on cell i. It's checked straight away: a right cat stays for good; one that can't be part
   * of any solution (together with the cats already placed) isn't placed, the cell gets a red ✕ instead and it costs
   * a life. Returns null if nothing happened (the cell already has a cat or a red ✕).
   */
  placeCat(i: number): CatResult | null {
    // neither goes on the undo stack: undo can't take them back anyway (see undo)
    if (this.over || this.fixed(i)) return null;
    this.hint = null;
    if (!this.catFits(i)) {
      this.wrong[i] = true; this.marks[i] = X;
      this.lives--;
      if (this.lives <= 0) { this.finish("lost"); return "lost"; }
      return "wrong";
    }
    this.marks[i] = Q;
    if (this.queens().length === this.n) { this.finish("won"); return "won"; }   // every cat is a checked one
    return "placed";
  }

  /** Is there a solution with a cat on cell i and on every cell that already has one? */
  private catFits(i: number) {
    const forced = new Array<number>(this.n).fill(-1);
    for (const j of [i, ...this.queens()]) {
      const [r, c] = this.rc(j);
      if (forced[r] >= 0 && forced[r] !== c) return false;     // two cats in one row
      forced[r] = c;
    }
    return solve(this.grid, this.n, 1, forced, null).length > 0;
  }

  /** Give up (or, after losing, just look): show the solution. */
  reveal() {
    if (!this.answer || (this.over && this.over !== "lost")) return;
    this.history.push(this.marks.slice());
    this.marks = new Array<Mark>(this.n * this.n).fill(EMPTY);
    this.answer.forEach((c, r) => this.marks[r * this.n + c] = Q);
    this.hint = null;
    this.finish("revealed");
  }

  private finish(how: "won" | "revealed" | "lost") { this.over = how; this.elapsed = Date.now() - this.startT; }

  /** Apply the open hint's move. Returns true if it won the game. */
  applyHint() {
    const h = this.hint;
    if (!h?.action) return false;
    const before = this.marks.slice(), to: Mark = h.action === "queen" ? Q : h.action === "x" ? X : EMPTY;
    for (const i of h.cells) if (!this.fixed(i)) this.marks[i] = to;
    return this.commit(before);
  }

  /**
   * Rows, columns and regions you've finished: one cat (that isn't fighting anything) and a ✕ on every other cell.
   * Each comes with its cells and its cat.
   */
  clearedUnits() {
    const bad = this.conflicts(), out: { key: string; cells: number[]; cat: number }[] = [];
    for (const type of ["region", "row", "col"] as const)
      for (let k = 0; k < this.n; k++) {
        const cells = this.unitCells(type, k), cats = cells.filter(i => this.marks[i] === Q);
        if (cats.length === 1 && !bad.has(cats[0]) && cells.every(i => this.marks[i] !== EMPTY))
          out.push({ key: `${type}:${k}`, cells, cat: cats[0] });
      }
    return out;
  }

  unitCells(type: UnitType, k: number) {
    const out: number[] = [];
    for (let i = 0; i < this.n * this.n; i++) {
      const [r, c] = this.rc(i);
      if (type === "region" ? this.grid[i] === k : (type === "row" ? r : c) === k) out.push(i);
    }
    return out;
  }

  private setHint(facts: HintFacts, action: HintAction | null, cells: number[], reason: number[] = [], area: number[] = []) {
    this.hint = { ...facts, action, cells: new Set(cells), reason: new Set(reason), area: new Set(area) };
    this.hintsUsed++;
    return this.hint;
  }

  /** Find the next helpful step, from simplest to cleverest. */
  giveHint(): Hint | null {
    if (this.over || !this.answer) return null;
    const { n, grid, marks } = this, rc = (i: number) => this.rc(i);
    const q = this.queens();

    // 1. cats that attack each other
    const bad = [...this.conflicts()];
    if (bad.length) {
      const [a, b] = bad.flatMap(a => bad.filter(b => a < b && this.attacks(a, b)).map(b => [a, b]))[0];
      const [ra, ca] = rc(a), [rb, cb] = rc(b);
      const why: Unit | { type: "diag" } = ra === rb ? { type: "row", k: ra } : ca === cb ? { type: "col", k: ca }
        : grid[a] === grid[b] ? { type: "region", k: grid[a] } : { type: "diag" };
      return this.setHint({ kind: "conflict", why }, null, [a, b]);
    }

    // 2. is the current position still solvable?
    const forced = new Array<number>(n).fill(-1);
    q.forEach(i => { const [r, c] = rc(i); forced[r] = c; });
    const ref = solve(grid, n, 1, forced, marks.map(v => v === X))[0];
    if (!ref) {
      const withCats = solve(grid, n, 1, forced, null)[0];
      if (!withCats) {
        const wrong = q.find(i => { const [r, c] = rc(i); return this.answer![r] !== c; }) ?? q[0];
        return this.setHint({ kind: "wrongQueen", cell: wrong }, "remove", [wrong]);
      }
      const wrongX = marks.findIndex((v, i) => v === X && withCats[rc(i)[0]] === rc(i)[1]);
      return this.setHint({ kind: "wrongX", cell: wrongX }, "unx", [wrongX]);
    }

    // 3. logical deductions from the current position
    const blk = this.blocked();
    const isCand = (i: number) => marks[i] === EMPTY && !blk.has(i);
    const hasCat = (type: UnitType, k: number) => q.some(i => type === "region" ? grid[i] === k : rc(i)[type === "row" ? 0 : 1] === k);
    const units: OpenUnit[] = [];
    for (const type of ["region", "row", "col"] as const)
      for (let k = 0; k < n; k++) {
        if (hasCat(type, k)) continue;
        const all = this.unitCells(type, k);
        units.push({ type, k, all, cand: all.filter(isCand) });
      }

    // 3a. a unit with only one possible cell
    for (const u of units)
      if (u.cand.length === 1) return this.setHint({ kind: "single", unit: { type: u.type, k: u.k } }, "queen", u.cand, [], u.all);

    // 3b. k regions squeezed into k rows/columns, or k rows/columns that only have room in k regions
    const trySubsets = (k: number): Hint | null => {
      const regions = units.filter(u => u.type === "region");
      for (const dim of [0, 1] as const) {
        for (const set of combos(regions, k)) {
          const cands = set.flatMap(u => u.cand), lines = new Set(cands.map(i => rc(i)[dim]));
          if (lines.size !== k) continue;
          const ks = new Set(set.map(u => u.k));
          const elim = this.cellsWhere(i => isCand(i) && lines.has(rc(i)[dim]) && !ks.has(grid[i]));
          if (!elim.length) continue;
          return this.setHint({ kind: "regLines", k, dim, regs: [...ks], lines: [...lines].sort((a, b) => a - b).map(x => x + 1) },
            "x", elim, cands, set.flatMap(u => u.all));
        }
        for (const set of combos(units.filter(u => u.type === (dim === 0 ? "row" : "col")), k)) {
          const cands = set.flatMap(u => u.cand), regs = new Set(cands.map(i => grid[i]));
          if (regs.size !== k) continue;
          const ls = new Set(set.map(u => u.k));
          const elim = this.cellsWhere(i => isCand(i) && regs.has(grid[i]) && !ls.has(rc(i)[dim]));
          if (!elim.length) continue;
          return this.setHint({ kind: "lineRegs", k, dim, regs: [...regs], lines: [...ls].sort((a, b) => a - b).map(x => x + 1) },
            "x", elim, cands, set.flatMap(u => u.all));
        }
      }
      return null;
    };
    let h = trySubsets(1);
    if (h) return h;

    // 3c. a cell that, if it held a cat, would wipe out every spot in some unit
    const byFewest = units.slice().sort((a, b) => a.cand.length - b.cand.length);
    for (const u of byFewest)
      for (let i = 0; i < n * n; i++)
        if (isCand(i) && !u.cand.includes(i) && u.cand.every(j => this.attacks(i, j)))
          return this.setHint({ kind: "block", unit: { type: u.type, k: u.k } }, "x", [i], u.cand, u.all);

    for (let k = 2; k <= Math.min(4, n - 2); k++) if ((h = trySubsets(k))) return h;

    // 3d. short chain: a cat here forces other cats, until some unit runs out of room
    for (const u of byFewest)
      for (const start of u.cand) {
        const res = this.chainContradiction(start, q);
        if (res) return this.setHint({ kind: "chain", steps: res.steps, dead: { type: res.dead.type, k: res.dead.k } },
          "x", [start], res.steps.map(s => s.cell), res.dead.all);
      }

    // 4. no simple deduction: give away a cat from the solution
    const r = ref.findIndex((_c, row) => forced[row] < 0);
    return this.setHint({ kind: "free" }, "queen", [r * n + ref[r]]);
  }

  private cellsWhere(test: (i: number) => boolean) {
    const out: number[] = [];
    for (let i = 0; i < this.n * this.n; i++) if (test(i)) out.push(i);
    return out;
  }

  /** Place a cat at `start`, then keep adding cats wherever a unit has a single spot left, until a unit has none. */
  private chainContradiction(start: number, placed: number[]) {
    const n = this.n, open = this.marks.map(v => v === EMPTY), cats: number[] = [];
    const steps: (Unit & { cell: number })[] = [];
    const all: (Unit & { all: number[] })[] = [];
    for (const type of ["region", "row", "col"] as const) for (let k = 0; k < n; k++) all.push({ type, k, all: this.unitCells(type, k) });
    const add = (i: number) => {
      cats.push(i);
      for (let j = 0; j < n * n; j++) if (open[j] && this.attacks(i, j)) open[j] = false;
      open[i] = false;
    };
    placed.forEach(add);
    add(start);
    for (let guard = 0; guard < n; guard++) {
      let next: (Unit & { cell: number }) | null = null;
      for (const u of all) {
        if (u.all.some(i => cats.includes(i))) continue;
        const spots = u.all.filter(i => open[i]);
        if (!spots.length) return { dead: u, steps };
        if (spots.length === 1 && !next) next = { type: u.type, k: u.k, cell: spots[0] };
      }
      if (!next) return null;
      steps.push(next);
      add(next.cell);
    }
    return null;
  }
}
