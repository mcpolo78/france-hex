import { asyncBufferFromUrl, parquetReadObjects } from "hyparquet";

export type Layer = {
  id: string;
  label: string;
  unit: string;
  theme: string;
  agg: string;
  source: string;
  url: string;
};

export type Manifest = {
  h3_resolution: number;
  cells: number;
  departements: number;
  themes: string[];
  layers: Layer[];
  notes: string[];
};

export type Row = Record<string, string | number | null> & { h3: string; dep: string };
export type DepRow = Record<string, string | number | null> & { dep: string; nom: string };

export type Ville = { insee: string; nom: string; population: number; lat: number; lng: number; h3: string; dep: string };

const base = `${import.meta.env.BASE_URL}data/`;

async function readParquet<T>(name: string): Promise<T[]> {
  const file = await asyncBufferFromUrl({ url: base + name });
  const rows = await parquetReadObjects({ file });
  // hyparquet renvoie les entiers en BigInt : on les ramène en nombres
  for (const r of rows) {
    for (const k in r) if (typeof r[k] === "bigint") r[k] = Number(r[k]);
  }
  return rows as T[];
}

export async function loadAll() {
  const [manifest, cells, deps, contours, villes] = await Promise.all([
    fetch(base + "manifest.json").then((r) => r.json() as Promise<Manifest>),
    readParquet<Row>("cells.parquet"),
    readParquet<DepRow>("departements.parquet"),
    fetch(base + "departements.geojson").then((r) => r.json()),
    fetch(base + "villes.json").then((r) => r.json() as Promise<Ville[]>),
  ]);
  return { manifest, cells, deps, contours, villes };
}

const fr = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const fr0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export function fmt(v: unknown, unit?: string): string {
  if (v === null || v === undefined || (typeof v === "number" && Number.isNaN(v))) return "n.d.";
  const n = Number(v);
  const s = Math.abs(n) >= 100 ? fr0.format(n) : fr.format(n);
  return unit ? `${s} ${unit}` : s;
}
