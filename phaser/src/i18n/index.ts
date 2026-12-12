// The current language and its text. Hints are stored as data; each language turns them into sentences.
import type { Hint, HintAction } from "../logic/game";
import { en } from "./en";
import { zh } from "./zh";

export type Lang = "en" | "zh";

export interface Strings {
  logo: string[];                      // title letters, each drawn separately
  langBtn: string;                     // the button that switches to the OTHER language
  startPlay: string; startEdit: string;
  playBoard: string; paint: string; newBtn: string; dots: string; music: string; sounds: string; reveal: string; hint: string;
  brush: string; fill: string; solve: string; close: string; next: string;
  colors: string[];                    // region colour names, matching REGION_COLORS
  generating: string; boardReset: string; revealed: string; multi: string;
  unplayable: string; noSolution: string; newGrid: string;
  solvedPlay(time: string, hints: number): string;
  unpainted(cells: number): string;
  missing(n: number, regions: number[]): string;
  solvedEdit(ms: number, unique: boolean): string;
  winTitles: string[];
  winTime(time: string, n: number): string;
  winHints(hints: number): string;
  wrongLock(livesLeft: number): string;  // a cat that can't be right
  lost: string;                        // status line once the lives run out
  lostTitle: string; lostBody: string; retry: string;
  apply: Record<HintAction, (cells: number) => string>;
  /** Explain a hint on an n×n board. */
  hintText(h: Hint, n: number): { title: string; body: string };
}

const TABLES: Record<Lang, Strings> = { en, zh };
const KEY = "queens-lang";

export let lang: Lang = (() => {
  try { const s = localStorage.getItem(KEY); if (s === "en" || s === "zh") return s; } catch { /* storage blocked */ }
  return /^zh/i.test(navigator.language || "") ? "zh" : "en";
})();

export function setLang(l: Lang) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* storage blocked */ }
}

/** The text for the current language. */
export const T = () => TABLES[lang];

/** Every Chinese character the game can show (including the 中文 button), so the Chinese font is fully loaded before any text is laid out. */
export function allChineseText() {
  const src = (v: unknown): string => typeof v === "function" ? v.toString()
    : v && typeof v === "object" ? Object.values(v).map(src).join("") : String(v);
  return [...new Set(src({ zh, en }).match(/[⺀-鿿　-〿＀-￯]/g) ?? [])].join("");
}
