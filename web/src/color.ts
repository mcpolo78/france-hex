// Rampe séquentielle bleue (un seul ton) validée pour fond sombre :
// faibles valeurs sombres, fortes valeurs claires.
export type RGB = [number, number, number];

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

export const RAMP: RGB[] = ["#1757ac", "#2370cd", "#338ced", "#519ced", "#84b9f3", "#b6d5f8", "#e6f1fe"].map(hex);
export const ZERO: RGB = hex("#2a3442"); // valeur nulle : neutre, distincte de la rampe
export const NODATA: RGB = hex("#1c232d");
// mode clair : rampe inversée (fortes valeurs foncées), neutres clairs
const ZERO_L: RGB = hex("#d6d0c3");
const NODATA_L: RGB = hex("#ebe6dc");
export const zeroOf = (light: boolean) => (light ? ZERO_L : ZERO);
export const nodataOf = (light: boolean) => (light ? NODATA_L : NODATA);

export type Scale = {
  breaks: number[]; // bornes hautes des classes (sauf la dernière)
  zeroClass: boolean;
  color: (v: number | null) => RGB;
  classes: { color: RGB; from: number; to: number }[];
};

function quantile(sorted: number[], q: number) {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
}

/** Classes par quantiles ; si beaucoup de zéros, le zéro forme sa propre classe. */
export function makeScale(values: (number | null)[], light = false): Scale {
  const RAMP_ = light ? [...RAMP].reverse() : RAMP;
  const zero = zeroOf(light), nodata = nodataOf(light);
  const v = values.filter((x): x is number => x !== null && Number.isFinite(x));
  const zeros = v.filter((x) => x === 0).length;
  const zeroClass = zeros / Math.max(v.length, 1) > 0.15;
  const pool = (zeroClass ? v.filter((x) => x !== 0) : v).sort((a, b) => a - b);
  const n = RAMP_.length;
  const raw = Array.from({ length: n - 1 }, (_, i) => quantile(pool, (i + 1) / n));
  const breaks = raw.filter((b, i) => i === 0 || b > raw[i - 1]);
  const ramp = breaks.length + 1 < n ? RAMP_.slice(n - breaks.length - 1) : RAMP_;
  const min = pool[0] ?? 0;
  const max = pool[pool.length - 1] ?? 0;
  const classes = ramp.map((color, i) => ({ color, from: i === 0 ? min : breaks[i - 1], to: i < breaks.length ? breaks[i] : max }));
  const color = (x: number | null): RGB => {
    if (x === null || !Number.isFinite(x)) return nodata;
    if (zeroClass && x === 0) return zero;
    let i = 0;
    while (i < breaks.length && x > breaks[i]) i++;
    return ramp[i];
  };
  return { breaks, zeroClass, color, classes };
}

// Lentille « Terrain » : paliers d'altitude, couleurs de plateau de jeu.
export const TERRAIN: { max: number; label: string; color: RGB }[] = [
  { max: 50, label: "Littoral et basses plaines (< 50 m)", color: hex("#7fae6a") },
  { max: 200, label: "Plaines (50 à 200 m)", color: hex("#9cbf6b") },
  { max: 500, label: "Collines (200 à 500 m)", color: hex("#c8c27a") },
  { max: 1000, label: "Moyenne montagne (500 à 1 000 m)", color: hex("#b8925f") },
  { max: 1800, label: "Montagne (1 000 à 1 800 m)", color: hex("#8d6e54") },
  { max: Infinity, label: "Haute montagne (> 1 800 m)", color: hex("#e9e4dc") },
];

export function terrainColor(alt: number | null, light = false): RGB {
  if (alt === null || !Number.isFinite(alt)) return nodataOf(light);
  return (TERRAIN.find((t) => alt < t.max) ?? TERRAIN[TERRAIN.length - 1]).color;
}

export const rgb = (c: RGB) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
