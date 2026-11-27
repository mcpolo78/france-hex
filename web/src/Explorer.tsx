import { useMemo, useState } from "react";
import { fmt, type DepRow, type Layer } from "./data";

type Props = {
  deps: DepRow[];
  layers: Layer[];
  x: string;
  y: string;
  setX: (v: string) => void;
  setY: (v: string) => void;
  hoverDep: string | null;
  setHoverDep: (d: string | null) => void;
  onPick: (dep: string) => void;
};

const W = 560;
const H = 330;
const M = { top: 12, right: 16, bottom: 44, left: 64 };

const num = (v: unknown) => (v === null || v === undefined ? NaN : Number(v));

/** Échelle linéaire ou log (log choisi automatiquement pour les valeurs très étalées et positives). */
function makeAxis(vals: number[], range: [number, number]) {
  const ok = vals.filter(Number.isFinite);
  let min = Math.min(...ok);
  let max = Math.max(...ok);
  const log = min > 0 && max / min > 50;
  const t = (v: number) => (log ? Math.log10(v) : v);
  if (!log) {
    const pad = (max - min) * 0.05 || 1;
    min = Math.max(min >= 0 ? 0 : -Infinity, min - pad);
    max += pad;
  }
  const [a, b] = [t(min), t(max)];
  const scale = (v: number) => range[0] + ((t(v) - a) / (b - a || 1)) * (range[1] - range[0]);
  let ticks: number[];
  if (log) {
    ticks = [];
    for (let e = Math.floor(a); e <= Math.ceil(b); e++) for (const m of [1, 3]) {
      const v = m * 10 ** e;
      if (v >= min && v <= max) ticks.push(v);
    }
  } else {
    const step0 = (max - min) / 5;
    const p = 10 ** Math.floor(Math.log10(step0));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= step0) ?? step0;
    ticks = [];
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  }
  return { scale, ticks, log };
}

function pearson(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

export default function Explorer({ deps, layers, x, y, setX, setY, hoverDep, setHoverDep, onPick }: Props) {
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: y, desc: true });
  const lx = layers.find((l) => l.id === x)!;
  const ly = layers.find((l) => l.id === y)!;

  const pts = useMemo(
    () => deps.map((d) => ({ dep: d.dep, nom: d.nom, x: num(d[x]), y: num(d[y]) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    [deps, x, y],
  );
  const ax = useMemo(() => makeAxis(pts.map((p) => p.x), [M.left, W - M.right]), [pts]);
  const ay = useMemo(() => makeAxis(pts.map((p) => p.y), [H - M.bottom, M.top]), [pts]);
  const r = pts.length > 2 ? pearson(pts.map((p) => p.x), pts.map((p) => p.y)) : NaN;

  const rows = useMemo(() => {
    const k = sort.key;
    const val = (d: DepRow) => (k === "nom" ? String(d.nom) : num(d[k]));
    return [...deps].sort((a, b) => {
      const va = val(a), vb = val(b);
      const c = typeof va === "string" ? va.localeCompare(vb as string, "fr")
        : (Number.isFinite(va) ? va : -Infinity) - (Number.isFinite(vb as number) ? (vb as number) : -Infinity);
      return sort.desc ? -c : c;
    });
  }, [deps, sort]);

  const hovered = pts.find((p) => p.dep === hoverDep);
  const short = (t: string) => (t.length > 22 ? t.slice(0, 20) + "…" : t);
  const header = (key: string, label: string) => (
    <th title={label}
      onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : key !== "nom" })}
      aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}
    >
      {short(label)}{sort.key === key ? (sort.desc ? " ▾" : " ▴") : ""}
    </th>
  );

  const pickers = (
    <div className="axis-pickers">
      {([["Axe horizontal", x, setX], ["Axe vertical", y, setY]] as const).map(([lbl, v, set]) => (
        <label key={lbl}>
          <span>{lbl}</span>
          <select value={v} onChange={(e) => set(e.target.value)}>
            {[...new Set(layers.map((l) => l.theme))].map((t) => (
              <optgroup key={t} label={t}>
                {layers.filter((l) => l.theme === t).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      ))}
    </div>
  );

  return (
    <div className="explorer">
      <div className="explorer-head">
        <h2>Explorateur · 96 départements</h2>
        <span className="muted">
          Corrélation r = {Number.isFinite(r) ? r.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : "n.d."}
        </span>
      </div>
      {pickers}
      <div className="explorer-body">
        <svg viewBox={`0 0 ${W} ${H}`} className="scatter" role="img"
          aria-label={`${ly.label} en fonction de ${lx.label}, par département`}
          onMouseLeave={() => setHoverDep(null)}>
          {ay.ticks.map((t) => (
            <g key={`y${t}`}>
              <line x1={M.left} x2={W - M.right} y1={ay.scale(t)} y2={ay.scale(t)} className="grid" />
              <text x={M.left - 6} y={ay.scale(t)} className="tick" textAnchor="end" dominantBaseline="middle">{fmt(t)}</text>
            </g>
          ))}
          {ax.ticks.map((t) => (
            <text key={`x${t}`} x={ax.scale(t)} y={H - M.bottom + 16} className="tick" textAnchor="middle">{fmt(t)}</text>
          ))}
          <line x1={M.left} x2={W - M.right} y1={H - M.bottom} y2={H - M.bottom} className="baseline" />
          <text x={(M.left + W - M.right) / 2} y={H - 6} className="axis-title" textAnchor="middle">
            {lx.label} ({lx.unit}{ax.log ? ", échelle log" : ""})
          </text>
          <text transform={`translate(14 ${(M.top + H - M.bottom) / 2}) rotate(-90)`} className="axis-title" textAnchor="middle">
            {ly.label}{ay.log ? " (log)" : ""}
          </text>
          {pts.map((p) => (
            <circle key={p.dep} cx={ax.scale(p.x)} cy={ay.scale(p.y)} r={p.dep === hoverDep ? 7 : 5}
              className={`dot ${p.dep === hoverDep ? "on" : ""}`}
              onMouseEnter={() => setHoverDep(p.dep)} onClick={() => onPick(p.dep)}>
              <title>{p.nom}</title>
            </circle>
          ))}
          {hovered && (
            <g className="dot-label" transform={`translate(${ax.scale(hovered.x)} ${ay.scale(hovered.y) - 12})`}>
              <text textAnchor="middle">{hovered.nom} : {fmt(hovered.x)} · {fmt(hovered.y)}</text>
            </g>
          )}
        </svg>
        <div className="table-wrap">
          <table className="dep-table">
            <thead>
              <tr>{header("nom", "Département")}{header(x, lx.label)}{header(y, ly.label)}</tr>
            </thead>
            <tbody onMouseLeave={() => setHoverDep(null)}>
              {rows.map((d) => (
                <tr key={d.dep} className={d.dep === hoverDep ? "on" : ""}
                  onMouseEnter={() => setHoverDep(d.dep)} onClick={() => onPick(d.dep)}>
                  <td>{d.nom} <span className="muted">{d.dep}</span></td>
                  <td>{fmt(d[x])}</td>
                  <td>{fmt(d[y])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
