import { useEffect, useMemo, useRef, useState } from "react";
import DeckGL, { type DeckGLRef } from "@deck.gl/react";
import { H3HexagonLayer } from "@deck.gl/geo-layers";
import { GeoJsonLayer } from "@deck.gl/layers";
import type { PickingInfo } from "@deck.gl/core";
import { fmt, loadAll, type DepRow, type Layer, type Manifest, type Row } from "./data";
import { makeScale, rgb, TERRAIN, terrainColor, type RGB } from "./color";

const TERRAIN_ID = "terrain";
const NARROW = typeof window !== "undefined" && window.innerWidth < 640;
const INITIAL_VIEW = NARROW
  ? { longitude: 2.6, latitude: 45.2, zoom: 4.1, pitch: 0, bearing: 0 }
  : { longitude: 2.6, latitude: 46.5, zoom: 5.1, pitch: 0, bearing: 0 };

// Indicateurs montrés dans la fiche d'une case
const FICHE = [
  "population", "densite", "niveau_vie_median", "taux_pauvrete", "altitude_moy", "mw_total",
  "part_renouvelable", "nb_catnat", "eq_total", "eq_generalistes", "eq_sup", "eq_gares",
];

type Data = { manifest: Manifest; cells: Row[]; deps: DepRow[]; contours: unknown };

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lens, setLens] = useState<string>(TERRAIN_ID);
  const [relief3d, setRelief3d] = useState(false);
  const [selected, setSelected] = useState<Row | null>(null);
  const [panelOpen, setPanelOpen] = useState(!NARROW);
  const deckRef = useRef<DeckGLRef>(null);
  const downAt = useRef<[number, number]>([0, 0]);

  useEffect(() => {
    loadAll().then(setData).catch((e) => setError(String(e)));
  }, []);

  const layerById = useMemo(() => new Map(data?.manifest.layers.map((l) => [l.id, l]) ?? []), [data]);
  const depByCode = useMemo(() => new Map(data?.deps.map((d) => [d.dep, d]) ?? []), [data]);
  const current: Layer | undefined = layerById.get(lens);

  const scale = useMemo(() => {
    if (!data || lens === TERRAIN_ID) return null;
    return makeScale(data.cells.map((c) => num(c[lens])));
  }, [data, lens]);

  // rang (0..1) de chaque case pour l'extrusion 3D
  const rank = useMemo(() => {
    if (!data) return new Map<string, number>();
    const key = lens === TERRAIN_ID ? "altitude_moy" : lens;
    // les cases à 0 ou sans donnée restent au ras du plateau
    const vals = data.cells.map((c) => [c.h3, num(c[key])] as const).filter((x) => x[1] !== null && x[1] !== 0);
    vals.sort((a, b) => (a[1] as number) - (b[1] as number));
    return new Map(vals.map(([h, ], i) => [h, i / Math.max(vals.length - 1, 1)]));
  }, [data, lens]);

  const fill = (c: Row): RGB =>
    lens === TERRAIN_ID ? terrainColor(num(c.altitude_moy)) : scale!.color(num(c[lens]));

  const layers = data
    ? [
        new H3HexagonLayer<Row>({
          id: "cases",
          data: data.cells,
          getHexagon: (d) => d.h3,
          getFillColor: (d) => fill(d),
          getElevation: (d) => (relief3d ? (rank.has(d.h3) ? 3000 + 60000 * rank.get(d.h3)! ** 2 : 800) : 0),
          extruded: relief3d,
          coverage: 0.9,
          elevationScale: 1,
          material: { ambient: 0.55, diffuse: 0.6, shininess: 20 },
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 214, 102, 220],
          updateTriggers: { getFillColor: [lens, scale], getElevation: [relief3d, rank] },
          transitions: { getFillColor: 300, getElevation: 400 },
        }),
        new GeoJsonLayer({
          id: "departements",
          data: data.contours as never,
          stroked: true,
          filled: false,
          getLineColor: [240, 230, 210, 90],
          lineWidthMinPixels: 1,
          pickable: false,
          parameters: { depthTest: false },
        }),
      ]
    : [];

  const tooltip = ({ object }: PickingInfo<Row>) => {
    if (!object) return null;
    const dep = depByCode.get(object.dep);
    const key = lens === TERRAIN_ID ? "altitude_moy" : lens;
    const l = layerById.get(key);
    return {
      html: `<div class="tt-title">${dep?.nom ?? "?"} (${object.dep})</div>
             <div class="tt-row"><span>${l?.label ?? key}</span><b>${fmt(object[key], l?.unit)}</b></div>
             <div class="tt-row"><span>Population</span><b>${fmt(object.population)}</b></div>`,
      className: "tooltip",
      style: { background: "none", padding: "0" },
    };
  };

  if (error) return <div className="splash">Impossible de charger les données : {error}</div>;
  if (!data) return <div className="splash"><div className="spinner" />Chargement de 16 000 cases…</div>;

  const themes = data.manifest.themes;
  const selDep = selected ? depByCode.get(selected.dep) : undefined;

  return (
    <div className="app">
      <div
        className="map"
        onPointerDown={(e) => (downAt.current = [e.clientX, e.clientY])}
        onClick={(e) => {
          // sélection au clic (sans glisser) : on prend la case survolée
          const [x, y] = downAt.current;
          if (Math.hypot(e.clientX - x, e.clientY - y) > 5) return;
          const r = e.currentTarget.getBoundingClientRect();
          const pick = deckRef.current?.pickObject({ x: e.clientX - r.left, y: e.clientY - r.top, radius: 2 });
          const obj = (pick?.layer?.id === "cases" ? pick.object : null) as Row | null;
          setSelected(obj);
          if (obj) setPanelOpen(true);
        }}
      >
      <DeckGL
        initialViewState={{ ...INITIAL_VIEW, pitch: relief3d ? 45 : 0 }}
        controller={{ dragRotate: true }}
        layers={layers}
        getTooltip={tooltip as never}
        ref={deckRef}
        style={{ position: "absolute", inset: "0" }}
      />
      </div>

      <header className="title">
        <h1>France Hex</h1>
        <p>{fmt(data.manifest.cells)} cases · {data.manifest.layers.length} couches de données publiques</p>
      </header>

      <aside className={`panel ${panelOpen ? "open" : ""}`}>
        <button className="panel-toggle" onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}>
          {panelOpen ? "Masquer" : "Lentilles"}
        </button>
        <div className="panel-body">
          <section>
            <h2>Lentille</h2>
            <select value={lens} onChange={(e) => setLens(e.target.value)} aria-label="Choisir une lentille">
              <option value={TERRAIN_ID}>Terrain (relief)</option>
              {themes.map((t) => (
                <optgroup key={t} label={t}>
                  {data.manifest.layers.filter((l) => l.theme === t).map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <label className="toggle">
              <input type="checkbox" checked={relief3d} onChange={(e) => setRelief3d(e.target.checked)} />
              Vue 3D (hauteur selon la valeur)
            </label>
          </section>

          <section className="legend" aria-label="Légende">
            {lens === TERRAIN_ID ? (
              TERRAIN.map((t) => (
                <div key={t.label} className="legend-row">
                  <span className="swatch" style={{ background: rgb(t.color) }} />
                  {t.label}
                </div>
              ))
            ) : (
              <>
                <div className="legend-unit">{current?.unit}</div>
                {scale?.zeroClass && (
                  <div className="legend-row">
                    <span className="swatch" style={{ background: "#2a3442" }} />Aucun (0)
                  </div>
                )}
                {scale?.classes.map((c, i) => (
                  <div key={i} className="legend-row">
                    <span className="swatch" style={{ background: rgb(c.color) }} />
                    {fmt(c.from)} à {fmt(c.to)}
                  </div>
                ))}
                <div className="legend-row muted">
                  <span className="swatch" style={{ background: "#1c232d" }} />Non disponible
                </div>
              </>
            )}
            <p className="source">
              Source :{" "}
              {lens === TERRAIN_ID ? (
                <a href={layerById.get("altitude_moy")?.url} target="_blank" rel="noreferrer">IGN, RGE ALTI</a>
              ) : (
                <a href={current?.url} target="_blank" rel="noreferrer">{current?.source}</a>
              )}
            </p>
          </section>

          {selected && (
            <section className="fiche">
              <div className="fiche-head">
                <h2>{selDep?.nom ?? selected.dep}</h2>
                <button onClick={() => setSelected(null)} aria-label="Fermer la fiche">×</button>
              </div>
              <p className="muted">Case {selected.h3} · {Number(selected.lat).toFixed(2)}°N, {Number(selected.lng).toFixed(2)}°E</p>
              <table>
                <tbody>
                  {FICHE.map((k) => {
                    const l = layerById.get(k);
                    return (
                      <tr key={k} className={k === lens ? "active" : ""} onClick={() => setLens(k)}>
                        <th>{l?.label ?? k}</th>
                        <td>{fmt(selected[k], l?.unit)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {selDep && (
                <p className="muted">
                  Département : {fmt(selDep.population)} hab., niveau de vie médian {fmt(selDep.niveau_vie_median, "€")}
                </p>
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
