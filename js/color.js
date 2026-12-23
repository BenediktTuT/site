// low to high, gets darker as the value goes up so it also reads in greyscale
const STOPS = ["#b3cfcd", "#6cb2ac", "#238f8a", "#125f6b", "#0b2a3a"].map(rgb);

function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function ramp(t) {
  const p = Math.max(0, Math.min(1, t)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(p));
  return mix(STOPS[i], STOPS[i + 1], p - i);
}

export const css = c => `rgb(${c.map(v => Math.round(255 * v)).join(" ")})`;
export const BELOW = rgb("#0b2a3a");
export const ABOVE = rgb("#12a594");
export const QUIET = rgb("#dbe1e4");
