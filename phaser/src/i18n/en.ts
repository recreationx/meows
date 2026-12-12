// English text.
import type { Strings } from "./index";
import type { Unit } from "../logic/game";

const colors = ["purple", "yellow", "brown", "light green", "dark green", "red", "orange", "sky blue", "light blue", "grey", "pink", "magenta"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const list = (a: (string | number)[]) => a.length < 2 ? String(a[0]) : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const unit = (u: Unit) => u.type === "region" ? `the ${colors[u.k]} region` : u.type === "row" ? `row ${u.k + 1}` : `column ${u.k + 1}`;
const cell = (i: number, n: number) => `row ${Math.floor(i / n) + 1}, column ${i % n + 1}`;
const plural = (k: number, word: string) => k > 1 ? word + "s" : word;

export const en: Strings = {
  logo: ["M", "e", "o", "w", "s"],
  langBtn: "中文",
  startPlay: "🐾 Play", startEdit: "🎨 Edit",
  playBoard: "▶ Play", paint: "🎨 Paint the regions", newBtn: "🎲 New", dots: "Dots", music: "🎵 Music", sounds: "🔊 Sounds", reveal: "👀 Show solution", hint: "🐾 Hint",
  brush: "🖌️ Brush", fill: "🪣 Fill", solve: "✨ Solve", close: "Close", next: "🎲 Next",
  colors,
  generating: "Generating…",
  boardReset: "Board reset.",
  revealed: "Here's the solution. Press Reset or New to play again.",
  multi: "Heads up: this grid has more than one solution.",
  unplayable: "This grid has no solution, so it can't be played.",
  noSolution: "No solution exists for this grid.",
  newGrid: "New grid loaded. Press Solve, or ▶ Play to try it.",
  solvedPlay: (t, h) => `Solved in ${t}${h ? ` with ${h} ${plural(h, "hint")}` : " with no hints"}! 🐾`,
  unpainted: u => `${u} cell${u > 1 ? "s are" : " is"} still unpainted.`,
  missing: (n, m) => `A ${n}×${n} grid needs ${n} regions. Missing: ${list(m.map(k => colors[k]))}.`,
  solvedEdit: (ms, uniq) => `Solved in ${ms < 1 ? "under 1" : ms.toFixed(0)} ms. ${uniq ? "The solution is unique." : "Note: this grid has more than one solution."}`,
  winTitles: ["Nice meow!", "Purr-fect!", "Paw-some!"],
  winTime: (t, n) => `⏱ ${t} on ${n}×${n}`,
  winHints: h => h ? `🐾 ${h} ${plural(h, "hint")} used` : "💪 No hints!",
  wrongLock: l => `That cat can't go there. −1 ❤️ (${l} left)`,
  lost: "Out of lives. Try again, or start a new puzzle.",
  lostTitle: "Out of lives!", lostBody: "Every cat has to be right.\nDouble-tap only when you're sure!", retry: "↺ Try again",
  apply: { queen: () => "Place the cat", x: c => c > 1 ? `Mark these ${c} cells ✕` : "Mark it ✕", remove: () => "Remove the cat", unx: () => "Clear the ✕" },

  hintText(h, n) {
    switch (h.kind) {
      case "conflict": {
        const w = h.why;
        const why = w.type === "diag" ? "touch diagonally" : w.type === "region" ? `are both in the ${colors[w.k]} region`
          : `are both in ${w.type === "row" ? "row" : "column"} ${w.k + 1}`;
        return { title: "Two cats are fighting!",
          body: `The highlighted cats ${why}. Every row, column and region gets exactly one cat, and cats may never touch. Remove one of them.` };
      }
      case "wrongQueen": return { title: "This cat is in the wrong place",
        body: `It doesn't break a rule yet, but with a cat at ${cell(h.cell, n)} there's no way to fill every remaining row, column and region. It isn't part of the solution.` };
      case "wrongX": return { title: "This ✕ is on a cat's cell",
        body: `The solution needs a cat at ${cell(h.cell, n)}, but it's marked ✕. Clear it so you don't rule it out by mistake.` };
      case "single": {
        const u = unit(h.unit);
        return { title: `Only one spot left in ${u}`,
          body: `Every other cell in ${u} is either marked ✕ or blocked by a cat you've already placed (the dots). ${cap(u)} still needs a cat, so it has to go in the highlighted cell.` };
      }
      case "regLines": {
        const word = h.dim === 0 ? "row" : "column", ws = plural(h.k, word), ls = list(h.lines), names = list(h.regs.map(k => colors[k]));
        return { title: `${cap(names)} only fit${h.k > 1 ? "" : "s"} in ${ws} ${ls}`,
          body: h.k === 1
            ? `Every cell where the ${names} region could still take a cat is in ${word} ${ls} (dashed outline). So wherever the ${names} cat ends up, it will be ${word} ${ls}'s one and only cat. That means no other cell in ${word} ${ls} can have a cat.`
            : `Every cell where the ${names} regions could still take a cat is in ${ws} ${ls} (dashed outline). Those ${h.k} regions need ${h.k} cats, and they're squeezed into ${h.k} ${ws}, which hold exactly ${h.k} cats between them. So these regions use up every cat in ${ws} ${ls}, and no other region can place one there.` };
      }
      case "lineRegs": {
        const word = h.dim === 0 ? "row" : "column", ws = plural(h.k, word), ls = list(h.lines), names = list(h.regs.map(k => colors[k]));
        return { title: `${cap(ws)} ${ls} only ha${h.k > 1 ? "ve" : "s"} room in ${names}`,
          body: h.k === 1
            ? `Every cell in ${word} ${ls} that could still take a cat is inside the ${names} region (dashed outline). ${cap(word)} ${ls} needs a cat, so it will be the ${names} region's cat. Each region gets only one, so the rest of the ${names} region can't have a cat.`
            : `Every open cell in ${ws} ${ls} is inside the ${names} regions (dashed outline). Those ${h.k} ${ws} need ${h.k} cats, and only these ${h.k} regions can supply them, one each. So all of these regions' cats get used in ${ws} ${ls}, and the rest of those regions can't have a cat.` };
      }
      case "block": {
        const u = unit(h.unit);
        return { title: `A cat here would block ${u}`,
          body: `${cap(u)} can only take its cat in one of the dashed cells. A cat in the highlighted cell would rule out all of them (same row, column or region, or touching), leaving ${u} with nowhere to go. So this cell can't hold a cat.` };
      }
      case "chain": {
        let body = "Suppose a cat went in the highlighted cell. ";
        h.steps.forEach((s, i) => {
          body += i ? `Then ${unit(s)} would have only one spot, at ${cell(s.cell, n)}, forcing a cat there. `
                    : `That would leave ${unit(s)} with only one spot, at ${cell(s.cell, n)}, forcing a cat there. `;
        });
        body += h.steps.length ? `After that, ${unit(h.dead)} would have no room at all.` : `That would leave ${unit(h.dead)} with no room at all.`;
        body += " That's impossible, so this cell can't hold a cat.";
        return { title: "A cat here leads to a dead end", body };
      }
      case "free": return { title: "No simple deduction here",
        body: "None of the basic techniques find anything from this position. The solution has a cat in the highlighted cell, so here it is for free." };
    }
  },
};
