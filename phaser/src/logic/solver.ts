// Solver and random puzzle generator.

/**
 * Row-by-row backtracking with bitmasks. One cat per row means "no touching"
 * only needs checking against the previous row's column.
 * Returns up to `limit` solutions; each is an array: solution[row] = column.
 * forced[r] = column a cat must be in (or -1); banned[i] = cell may not hold a cat.
 */
export function solve(g: number[], n: number, limit = 2, forced: number[] | null = null, banned: boolean[] | null = null): number[][] {
  const sols: number[][] = [], cols = new Array<number>(n);
  const lastRow = new Array<number>(n).fill(-1);
  for (let i = 0; i < n * n; i++) lastRow[g[i]] = Math.max(lastRow[g[i]], Math.floor(i / n));
  // regions that end before row r must already have their cat
  const closedBefore = new Array<number>(n + 1).fill(0);
  for (let r = 0; r <= n; r++)
    for (let k = 0; k < n; k++) if (lastRow[k] < r) closedBefore[r] |= 1 << k;
  const full = (1 << n) - 1;

  const bt = (r: number, colMask: number, regMask: number, prev: number): boolean => {
    if (r === n) { sols.push(cols.slice()); return sols.length >= limit; }
    if (closedBefore[r] & ~regMask & full) return false;
    const base = r * n, f = forced ? forced[r] : -1;
    for (let c = 0; c < n; c++) {
      if (f >= 0 && c !== f) continue;
      if (colMask & (1 << c)) continue;
      if (c >= prev - 1 && c <= prev + 1) continue;
      if (banned && banned[base + c]) continue;
      const k = g[base + c];
      if (regMask & (1 << k)) continue;
      cols[r] = c;
      if (bt(r + 1, colMask | (1 << c), regMask | (1 << k), c)) return true;
    }
    return false;
  };
  bt(0, 0, 0, -10);
  return sols;
}

/** 0..n-1 in random order (Fisher–Yates). */
function shuffled(n: number) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** A random valid cat placement: one per row and column, none touching. */
function randomQueens(n: number): number[] {
  const cols: number[] = [], used = new Array<boolean>(n).fill(false);
  const bt = (r: number): boolean => {
    if (r === n) return true;
    for (const c of shuffled(n)) {
      if (used[c] || (r && Math.abs(c - cols[r - 1]) <= 1)) continue;
      used[c] = true; cols[r] = c;
      if (bt(r + 1)) return true;
      used[c] = false;
    }
    return false;
  };
  bt(0);
  return cols;
}

/** Grow n colour regions outward from the given cats until every cell is painted. */
function growRegions(n: number, qs: number[]): number[] {
  const g = new Array<number>(n * n).fill(-1), frontier: number[] = [];
  qs.forEach((c, r) => { g[r * n + c] = r; frontier.push(r * n + c); });
  let left = n * n - n;
  while (left > 0) {
    const fi = Math.floor(Math.random() * frontier.length), i = frontier[fi];
    const r = Math.floor(i / n), c = i % n, nb: number[] = [];
    if (r > 0 && g[i - n] < 0) nb.push(i - n);
    if (r < n - 1 && g[i + n] < 0) nb.push(i + n);
    if (c > 0 && g[i - 1] < 0) nb.push(i - 1);
    if (c < n - 1 && g[i + 1] < 0) nb.push(i + 1);
    if (!nb.length) { frontier.splice(fi, 1); continue; }
    const j = nb[Math.floor(Math.random() * nb.length)];
    g[j] = g[i]; frontier.push(j); left--;
  }
  const perm = shuffled(n);
  return g.map(v => perm[v]);
}

const neighbours = (i: number, n: number) => {
  const r = Math.floor(i / n), c = i % n, out: number[] = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
};

/** Cells of region g[i] that would be cut off from `keep` (the region's cat) if cell i left it. */
function cutOff(g: number[], n: number, i: number, keep: number) {
  const k = g[i], seen = new Set([i, keep]), stack = [keep];
  while (stack.length) for (const j of neighbours(stack.pop()!, n)) if (g[j] === k && !seen.has(j)) { seen.add(j); stack.push(j); }
  const out: number[] = [];
  for (let j = 0; j < n * n; j++) if (g[j] === k && !seen.has(j)) out.push(j);
  return out;
}

/**
 * Reshape the regions until `cats` is the only solution. Each round takes a cell where some other solution puts a cat
 * and gives it to a neighbouring region: that other solution now has two cats in one region, so it's gone, while
 * `cats` is untouched (its cells never move). If moving the cell would split its region, the cut-off piece (which
 * never holds a cat) goes along with it. Returns false if it gets stuck.
 */
function makeUnique(g: number[], n: number, cats: number[]) {
  const catCells = cats.map((c, r) => r * n + c), isCat = new Set(catCells);
  const catOf = new Map(catCells.map(i => [g[i], i]));          // region → its cat's cell
  const size = (k: number) => g.reduce((s, v) => s + (v === k ? 1 : 0), 0);
  for (let round = 0; round < n * n; round++) {
    const others = solve(g, n, 4).filter(sol => sol.some((c, r) => c !== cats[r]));
    if (!others.length) return true;
    // every way to break one of those solutions, cheapest first: move as few cells as possible, into small regions,
    // so the regions stay reasonably even
    const cells = [...new Set(others.flatMap(sol => sol.map((c, r) => r * n + c)))].filter(i => !isCat.has(i));
    const moves = cells.flatMap(i => {
      const piece = cutOff(g, n, i, catOf.get(g[i])!);
      return [...new Set(neighbours(i, n).map(j => g[j]).filter(k => k !== g[i]))]
        .map(to => ({ cells: [i, ...piece], to, cost: piece.length * 10 + size(to) + Math.random() * 3 }));
    });
    if (!moves.length) return false;                            // every such cell is deep inside its region
    moves.sort((a, b) => a.cost - b.cost);
    const m = moves[Math.floor(Math.random() * Math.min(3, moves.length))];
    for (const j of m.cells) g[j] = m.to;
  }
  return false;
}


/** A random puzzle with exactly one solution: grow random regions around a random answer, then reshape them until it's unique. */
export function generatePuzzle(n: number): number[] {
  let g: number[] = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    const cats = randomQueens(n);
    g = growRegions(n, cats);
    if (makeUnique(g, n, cats)) return g;
  }
  return g;                                                       // practically never reached
}
