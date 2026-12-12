// Sizes, colours and depths shared by every screen.

/** Logical width. Everything is laid out in these units; the height follows the phone's shape. */
export const W = 390;
/** Render resolution multiplier, so text and art stay crisp on 2x/3x phone screens. */
export const R = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
export const logicalHeight = () => Math.round(Math.min(900, Math.max(640, W * innerHeight / innerWidth)));

export const INK = 0x3b2f4a;          // outlines, shadows and text
export const CREAM = 0xfff1e3;        // page background
export const C = {
  white: 0xffffff, empty: 0xf6efe9, hintCard: 0xefebff, track: 0xe4dcea, highlight: 0x7a5cff, error: 0xff4d6d,
  pink: 0xff9cc0, yellow: 0xffd84d, green: 0x7ddc9f, blue: 0x8fd3ff, purple: 0xbba6f7, red: 0xff9a94, orange: 0xffb062,
  starOff: 0xddd3e6,
};
/** Text colours. */
export const TEXT = { ink: 0x3b2f4a, ok: 0x22a861, error: 0xff4d6d };

/** One colour per region: purple, yellow, brown, light green, dark green, red, orange, sky blue, light blue, grey, pink, magenta. */
export const REGION_COLORS = [0x9b7fe6, 0xe9cf3f, 0xa0724a, 0x98d46a, 0x469656, 0xf26b60,
                              0xf59840, 0x4f9ee3, 0x9bd3f2, 0xb5b0bf, 0xec7db2, 0xc95ed0];

export const CAT_ASPECT = 986 / 738;  // the cat drawing's viewBox

/** Stacking order of things that float above the screen. */
export const DEPTH = { card: 20, sheet: 30, popup: 50, effects: 60 };

export const css = (c: number) => "#" + c.toString(16).padStart(6, "0");
export const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
/** Mix colour `c` toward `to`, keeping `keep` of it. */
export function mix(c: number, to: number, keep: number) {
  const [r1, g1, b1] = rgb(c), [r2, g2, b2] = rgb(to), m = (a: number, b: number) => Math.round(a * keep + b * (1 - keep));
  return (m(r1, r2) << 16) | (m(g1, g2) << 8) | m(b1, b2);
}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
