// State shared by every screen: the current game, plus small preferences remembered in this browser.
import { Game, MIN, MAX } from "./logic/game";

export const game = new Game();

/** A board being designed in the editor. -1 = unpainted cell. */
export interface Draft { n: number; grid: number[] }

const read = <T>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
};
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } };
const validSize = (n: unknown): n is number => typeof n === "number" && n >= MIN && n <= MAX;

export const prefs = {
  /** Grid size for new puzzles: the last size you picked. */
  get size(): number { const s = read<unknown>("meows-size", 8); return validSize(s) ? s : 8; },
  set size(v: number) { write("meows-size", v); },

  /** Dot the cells a placed cat already blocks. */
  get dots(): boolean { return read<unknown>("meows-dots", true) !== false; },
  set dots(v: boolean) { write("meows-dots", v); },

  /** Background music on/off. */
  get music(): boolean { return read<unknown>("meows-music", true) !== false; },
  set music(v: boolean) { write("meows-music", v); },

  /** Sound effects on/off. */
  get sfx(): boolean { return read<unknown>("meows-sfx", true) !== false; },
  set sfx(v: boolean) { write("meows-sfx", v); },

  /** The board you're designing in Edit, or null if none yet. */
  get draft(): Draft | null {
    const d = read<Partial<Draft> | null>("meows-draft", null);
    return d && validSize(d.n) && Array.isArray(d.grid) && d.grid.length === d.n * d.n ? { n: d.n, grid: d.grid } : null;
  },
  set draft(v: Draft | null) { write("meows-draft", v); },
};
