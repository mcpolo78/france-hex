import { useEffect, useMemo, useRef, useState } from "react";
import DeckGL, { type DeckGLRef } from "@deck.gl/react";
import { H3HexagonLayer } from "@deck.gl/geo-layers";
import { GeoJsonLayer } from "@deck.gl/layers";
import { FlyToInterpolator, MapView, type MapViewState, type PickingInfo } from "@deck.gl/core";
import { insetLayout } from "./insets";
import { cellToLatLng, gridDisk } from "h3-js";
import Recherche, { type Commune } from "./Recherche";
import { fmt, loadAll, type DepRow, type Layer, type Manifest, type Row, type Ville } from "./data";
import Explorer from "./Explorer";
import Lentilles from "./Lentilles";
import Tuile from "./Tuile";
import Legende from "./Legende";
import Comparer from "./Comparer";
import Recits, { RECITS } from "./Recits";
import Villes, { RAYON } from "./Villes";
import { makeScale, rgb, TERRAIN, terrainColor, type RGB } from "./color";

const TERRAIN_ID = "terrain";
const MAIN_VIEW = new MapView({ id: "main", controller: { dragRotate: true } });
const NARROW = typeof window !== "undefined" && window.innerWidth < 640;
const INITIAL_VIEW = NARROW
  ? { longitude: 2.6, latitude: 44.7, zoom: 4.1, pitch: 0, bearing: 0 }
  : { longitude: 2.6, latitude: 46.5, zoom: 5.1, pitch: 0, bearing: 0 };

// Indicateurs montrés dans la fiche d'une case
const FICHE = [
  "population", "densite", "niveau_vie_median", "taux_pauvrete", "altitude_moy", "mw_total",
  "part_renouvelable", "nb_catnat", "eq_total", "eq_generalistes", "eq_sup", "eq_gares",
];

type Data = { manifest: Manifest; cells: Row[]; deps: DepRow[]; contours: { features: { properties: { code: string } }[] }; villes: Ville[] };
type Mode = "carte" | "explorateur" | "villes" | "comparer" | "recits";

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
  const [height, setHeight] = useState(window.innerHeight);
  useEffect(() => {
    const on = () => setHeight(window.innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const [mode, setMode] = useState<Mode>("carte");
  const [view, setView] = useState<MapViewState>(INITIAL_VIEW);
  const liveView = useRef<MapViewState>(INITIAL_VIEW);
  const [zoomed, setZoomed] = useState(false);
  const [legendHover, setLegendHover] = useState<number | null>(null);
  useEffect(() => setLegendHover(null), [lens]);
  const [hoverDep, setHoverDep] = useState<string | null>(null);
  const [ex, setEx] = useState("niveau_vie_median");
  const [ey, setEy] = useState("generalistes_10k");
  const [ville, setVille] = useState<Ville | null>(null);
  const [commune, setCommune] = useState<Commune | null>(null);
  const [cmpA, setCmpA] = useState<string | null>("75");
  const [cmpB, setCmpB] = useState<string | null>("48");
  const nextSlot = useRef<"A" | "B">("A");
  const [recitI, setRecitI] = useState(0);
  const goRecit = (i: number) => {
    const e = RECITS[i];
    setRecitI(i);
    setSelected(null);
    setLens(e.lens);
    setRelief3d(!!e.relief3d);
    // sur mobile, le panneau couvre le bas : on dézoome et on décale la vue vers le haut
    const v = NARROW && e.vue.zoom
      ? { ...e.vue, zoom: e.vue.zoom - 1.2, latitude: (e.vue.latitude ?? 46) - 2.5 / 2 ** (e.vue.zoom - 5) }
      : e.vue;
    flyTo({ pitch: 0, bearing: 0, ...v });
  };

  const flyTo = (v: Partial<MapViewState>) =>
    setView({ ...liveView.current, ...v, transitionDuration: 1200, transitionInterpolator: new FlyToInterpolator() } as MapViewState);
  const downAt = useRef<[number, number]>([0, 0]);

  useEffect(() => {
    loadAll().then(setData).catch((e) => setError(String(e)));
  }, []);

  const layerById = useMemo(() => new Map(data?.manifest.layers.map((l) => [l.id, l]) ?? []), [data]);
  const depByCode = useMemo(() => new Map(data?.deps.map((d) => [d.dep, d]) ?? []), [data]);
  const current: Layer | undefined = layerById.get(lens);
  const cellById = useMemo(() => new Map(data?.cells.map((c) => [c.h3, c]) ?? []), [data]);
  // couches disponibles au niveau département (pour l'explorateur)
  const depLayers = useMemo(
    () => (data ? data.manifest.layers.filter((l) => l.id in data.deps[0] && l.id !== "denivele") : []),
    [data],
  );
  const depCenter = useMemo(() => {
    const acc = new Map<string, [number, number, number]>();
    for (const c of data?.cells ?? []) {
      const a = acc.get(c.dep) ?? [0, 0, 0];
      acc.set(c.dep, [a[0] + Number(c.lat), a[1] + Number(c.lng), a[2] + 1]);
    }
    return new Map([...acc].map(([d, [la, ln, k]]) => [d, [la / k, ln / k] as const]));
  }, [data]);
  const villeCells = useMemo(
    () => (ville ? gridDisk(ville.h3, RAYON).map((h) => cellById.get(h)).filter((c): c is Row => !!c) : []),
    [ville, cellById],
  );

  const pickDep = (dep: string) => {
    const c = depCenter.get(dep);
    // décalé vers le sud pour que le département reste visible au-dessus de l'explorateur
    if (c) flyTo({ latitude: c[0] - (NARROW ? 0.9 : 0.6), longitude: c[1], zoom: 7.4, pitch: 0 });
    setLens(ex);
  };
  const pickCommune = (c: Commune) => {
    const [lat, lng] = cellToLatLng(c[2]);
    setCommune(c);
    setSelected(cellById.get(c[2]) ?? null);
    setPanelOpen(true);
    flyTo({ latitude: NARROW ? lat - 0.25 : lat, longitude: lng, zoom: NARROW ? 7.2 : 7.8, pitch: 0 });
  };
  const pickVille = (v: Ville | null) => {
    setVille(v);
    if (v) flyTo({ latitude: v.lat, longitude: v.lng, zoom: 8.6 });
    else flyTo({ ...INITIAL_VIEW });
  };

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

  const domCells = useMemo(() => data?.cells.filter((c) => c.dep.startsWith("97")) ?? [], [data]);

  const classOf = (c: Row): number | null => {
    if (lens === TERRAIN_ID) {
      const a = num(c.altitude_moy);
      return a === null ? null : TERRAIN.findIndex((t) => a < t.max);
    }
    const v = num(c[lens]);
    if (v === null || !scale) return null;
    if (scale.zeroClass && v === 0) return -1;
    let i = 0;
    while (i < scale.breaks.length && v > scale.breaks[i]) i++;
    return i;
  };
  const alpha = (c: Row) => (legendHover === null || classOf(c) === legendHover ? 255 : 35);

  const fill = (c: Row): RGB =>
    lens === TERRAIN_ID ? terrainColor(num(c.altitude_moy)) : scale!.color(num(c[lens]));

  const layers = data
    ? [
        new H3HexagonLayer<Row>({
          id: "cases",
          data: data.cells,
          getHexagon: (d) => d.h3,
          getFillColor: (d) => [...fill(d), alpha(d)] as [number, number, number, number],
          getElevation: (d) => (relief3d ? (rank.has(d.h3) ? 3000 + 60000 * rank.get(d.h3)! ** 2 : 800) : 0),
          extruded: relief3d,
          coverage: 0.9,
          elevationScale: 1,
          material: { ambient: 0.55, diffuse: 0.6, shininess: 20 },
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 214, 102, 220],
          updateTriggers: { getFillColor: [lens, scale, legendHover], getElevation: [relief3d, rank] },
          transitions: { getFillColor: 200, getElevation: 400 },
        }),
        // copie légère pour les encarts outre-mer (seules les cases des DOM, à plat)
        new H3HexagonLayer<Row>({
          id: "dom-cases",
          data: domCells,
          getHexagon: (d) => d.h3,
          getFillColor: (d) => [...fill(d), alpha(d)] as [number, number, number, number],
          extruded: false,
          coverage: 0.9,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 214, 102, 220],
          updateTriggers: { getFillColor: [lens, scale, legendHover] },
        }),
        new GeoJsonLayer({
          id: "departements",
          data: data.contours as never,
          stroked: true,
          filled: false,
          getLineColor: [240, 230, 210, 90],
          lineWidthMinPixels: 1,
          pickable: false,
          parameters: { depthCompare: "always", depthWriteEnabled: false },
        }),
        new GeoJsonLayer({
          id: "departement-survole",
          data: { type: "FeatureCollection", features: data.contours.features.filter((f) => f.properties.code === hoverDep) } as never,
          stroked: true,
          filled: true,
          getFillColor: [255, 214, 102, 40],
          getLineColor: [255, 214, 102, 255],
          lineWidthMinPixels: 3,
          parameters: { depthCompare: "always", depthWriteEnabled: false },
        }),
        new GeoJsonLayer({
          id: "comparaison",
          data: {
            type: "FeatureCollection",
            features: mode === "comparer" ? data.contours.features.filter((f) => f.properties.code === cmpA || f.properties.code === cmpB) : [],
          } as never,
          stroked: true,
          filled: true,
          getFillColor: (f: { properties: { code: string } }) => (f.properties.code === cmpA ? [255, 214, 102, 50] : [111, 180, 255, 50]),
          getLineColor: (f: { properties: { code: string } }) => (f.properties.code === cmpA ? [255, 214, 102, 255] : [111, 180, 255, 255]),
          lineWidthMinPixels: 3,
          updateTriggers: { getFillColor: [cmpA, cmpB], getLineColor: [cmpA, cmpB] },
          parameters: { depthCompare: "always", depthWriteEnabled: false },
        }),
        new H3HexagonLayer<Row>({
          id: "case-choisie",
          data: selected ? [selected] : [],
          getHexagon: (d) => d.h3,
          filled: false,
          stroked: true,
          extruded: false,
          getLineColor: [255, 214, 102, 255],
          lineWidthMinPixels: 3,
          coverage: 1,
          parameters: { depthCompare: "always", depthWriteEnabled: false },
        }),
        new H3HexagonLayer<Row>({
          id: "bassin-ville",
          data: villeCells,
          getHexagon: (d) => d.h3,
          filled: false,
          stroked: true,
          extruded: false,
          getLineColor: [255, 214, 102, 255],
          lineWidthMinPixels: 1.5,
          coverage: 0.9,
          parameters: { depthCompare: "always", depthWriteEnabled: false },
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

  const showInsets = mode !== "explorateur" && !zoomed;
  const insets = insetLayout(height, showInsets);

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
          const obj = (pick?.layer?.id === "cases" || pick?.layer?.id === "dom-cases" ? pick.object : null) as Row | null;
          if (mode === "comparer") {
            if (obj) {
              (nextSlot.current === "A" ? setCmpA : setCmpB)(obj.dep);
              nextSlot.current = nextSlot.current === "A" ? "B" : "A";
            }
            return;
          }
          setSelected(obj);
          setCommune(null);
          if (obj) setPanelOpen(true);
        }}
      >
      <DeckGL
        views={[MAIN_VIEW, ...insets.map((i) => i.view)]}
        layerFilter={({ layer, viewport }) =>
          viewport.id === "main" ? layer.id !== "dom-cases" : layer.id === "dom-cases" || layer.id === "bassin-ville" || layer.id === "case-choisie" || layer.id === "comparaison"}
        initialViewState={{ main: view }}
        onViewStateChange={({ viewId, viewState }) => {
          if (viewId !== "main") return;
          liveView.current = viewState as MapViewState;
          const z = (viewState as MapViewState).zoom > INITIAL_VIEW.zoom + 1;
          if (z !== zoomed) setZoomed(z);
        }}
        layers={layers}
        getTooltip={tooltip as never}
        ref={deckRef}
        style={{ position: "absolute", inset: "0" }}
      />
      </div>

      {showInsets && insets.map((i) => (
        <div key={i.id} className="inset" style={{ left: i.x, top: i.y, width: i.size, height: i.size }}>
          <span>{i.nom}</span>
        </div>
      ))}

      {mode !== "explorateur" && (
        <Legende titre={lens === TERRAIN_ID ? "Terrain (altitude moyenne)" : current?.label ?? lens}
          unit={lens === TERRAIN_ID ? "m" : current?.unit} scale={scale}
          hover={legendHover} setHover={setLegendHover} />
      )}

      <header className="title">
        <h1>France Hex</h1>
        <p>{fmt(data.manifest.cells)} cases · {data.manifest.layers.length} couches de données publiques</p>
        <nav className="modes" aria-label="Mode">
          {(["carte", "explorateur", "villes", "comparer", "recits"] as Mode[]).map((m) => (
            <button key={m} className={mode === m ? "on" : ""} aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                if (m === "explorateur") {
                  setLens(ex);
                  flyTo(NARROW ? { latitude: 42.5, longitude: 2.6, zoom: 3.9 } : { latitude: 44.6, longitude: 2.0, zoom: 4.8 });
                }
                if (m === "carte" || m === "comparer") flyTo({ ...INITIAL_VIEW });
                if (m === "comparer") { setSelected(null); setPanelOpen(true); }
                if (m === "recits") { setPanelOpen(true); goRecit(recitI); }
                else if (mode === "recits") setRelief3d(false);
                if (m !== "villes" && ville) pickVille(null);
              }}>
              {{ carte: "Carte", explorateur: "Explorateur", villes: "Villes", comparer: "Comparer", recits: "Récits" }[m]}
            </button>
          ))}
        </nav>
        {mode !== "explorateur" && (
          <Recherche depNom={(d) => depByCode.get(d)?.nom ?? d} onPick={pickCommune} />
        )}
      </header>

      {mode === "explorateur" && (
        <Explorer deps={data.deps} layers={depLayers} x={ex} y={ey}
          setX={(v) => { setEx(v); setLens(v); }} setY={setEy}
          hoverDep={hoverDep} setHoverDep={setHoverDep} onPick={pickDep} />
      )}

      <aside className={`panel ${panelOpen ? "open" : ""}`}>
        <button className="panel-toggle" onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}>
          {panelOpen ? "Masquer" : "Lentilles"}
        </button>
        <div className="panel-body">
          {mode === "recits" && <Recits i={recitI} setI={goRecit} />}
          {mode === "comparer" && (
            <Comparer deps={data.deps} layerById={layerById} a={cmpA} b={cmpB} setA={setCmpA} setB={setCmpB} onLens={setLens} />
          )}
          {selected && (
            <section className="fiche">
              <div className="fiche-head">
                <Tuile cells={data.cells} cell={selected} layerById={layerById} color={rgb(fill(selected))}
                  titre={commune?.[2] === selected.h3 ? commune[0] : selDep?.nom ?? selected.dep}
                  sousTitre={commune?.[2] === selected.h3
                    ? `${selDep?.nom ?? ""} · ${fmt(commune[3])} hab. dans la commune`
                    : `Case de ~36 km² · ${fmt(selected.population)} hab.`}
                  onLens={setLens} />
                <button onClick={() => { setSelected(null); setCommune(null); }} aria-label="Fermer la fiche">×</button>
              </div>
              <p className="muted">Jauges : centile de la case parmi toutes les cases (le trait marque la médiane ; cliquer pour afficher la lentille). Case {selected.h3} · {Number(selected.lat).toFixed(2)}°N, {Number(selected.lng).toFixed(2)}°E</p>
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
          <section>
            <h2>Lentille</h2>
            <Lentilles themes={themes} layers={data.manifest.layers} lens={lens} terrainId={TERRAIN_ID} setLens={setLens} />
            <label className="toggle">
              <input type="checkbox" checked={relief3d} onChange={(e) => {
                setRelief3d(e.target.checked);
                flyTo({ pitch: e.target.checked ? 45 : 0 });
              }} />
              Vue 3D (hauteur selon la valeur)
            </label>
          </section>

          <section className="legend" aria-label="Source">
            <p className="source">
              Source :{" "}
              {lens === TERRAIN_ID ? (
                <a href={layerById.get("altitude_moy")?.url} target="_blank" rel="noreferrer">IGN, RGE ALTI</a>
              ) : (
                <a href={current?.url} target="_blank" rel="noreferrer">{current?.source}</a>
              )}
            </p>
          </section>

          {mode === "villes" && (
            <Villes villes={data.villes} cellById={cellById} ville={ville} setVille={pickVille} />
          )}

        </div>
      </aside>
    </div>
  );
}
