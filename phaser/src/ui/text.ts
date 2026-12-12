// Text in the game's fonts, plus measuring and line-wrapping that understands Chinese.
import Phaser from "phaser";
import { R, TEXT, css } from "../theme";
import { lang } from "../i18n";

const DISPLAY = 'Fredoka, Nunito, "ZCOOL KuaiLe", system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
const BODY = 'Nunito, "ZCOOL KuaiLe", system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';

export interface TextStyle {
  size?: number;                       // px before the Chinese boost
  weight?: string;
  body?: boolean;                      // the reading font (hint explanations) instead of the rounded display font
  color?: number;
  align?: "left" | "center" | "right";
}

/** Chinese runs small in these fonts, so it gets a little extra size. */
const px = (o: TextStyle) => Math.round((o.size ?? 16) * (lang === "zh" ? 1.12 : 1));
const weight = (o: TextStyle) => o.weight ?? (o.body ? "700" : "600");

export function text(scene: Phaser.Scene, x: number, y: number, s: string, o: TextStyle = {}) {
  return scene.add.text(x, y, s, {
    fontFamily: o.body ? BODY : DISPLAY, fontSize: `${px(o)}px`, fontStyle: weight(o),
    color: css(o.color ?? TEXT.ink), align: o.align ?? "left", resolution: R,
  });
}

const ctx = document.createElement("canvas").getContext("2d")!;
const setFont = (o: TextStyle) => { ctx.font = `${weight(o)} ${px(o)}px ${o.body ? BODY : DISPLAY}`; };

/** Width of a single line of text, without creating anything. */
export function measure(s: string, o: TextStyle = {}) { setFont(o); return ctx.measureText(s).width; }

const CJK = "⺀-鿿　-〿＀-￯";
const TOKENS = new RegExp(`[${CJK}]|[^\\s${CJK}]+|\\s+`, "g");   // one Chinese character, one word, or a run of spaces
const NO_LINE_START = /^[，。！？、；：）」』》,.!?;:)]/;

/** Break text into lines no wider than `width`. Phaser's own wrap only breaks at spaces, which never happens in Chinese. */
export function wrap(s: string, width: number, o: TextStyle = {}) {
  setFont(o);
  width -= 6;                          // the browser's fake bold for Chinese draws a little wider than it measures
  return s.split("\n").map(par => {
    const lines: string[] = [];
    let line = "";
    for (const t of par.match(TOKENS) ?? []) {
      if (ctx.measureText(line + t).width <= width || !line.trim()) { line += t; continue; }
      if (NO_LINE_START.test(t) && line.length > 1) {
        lines.push(line.slice(0, -1).trimEnd());      // punctuation can't start a line: carry the last character down with it
        line = line.slice(-1) + t;
      } else {
        lines.push(line.trimEnd());
        line = /^\s+$/.test(t) ? "" : t;
      }
    }
    if (line) lines.push(line.trimEnd());
    return lines.join("\n");
  }).join("\n");
}
