import type { Layer } from "./data";

// Pictogrammes des thèmes (traits 1,6 px, 24×24)
const ICONS: Record<string, string> = {
  Relief: "M3 19 9.5 8l4 6.5L16 11l5 8Z M8 11.5l1.5-1.5 1.5 1.5",
  Population: "M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11Zm-5.5 8c0-3.2 2.5-5.4 5.5-5.4s5.5 2.2 5.5 5.4 M16 11a2.6 2.6 0 1 0 0-5.2 M17.5 13.8c1.9.6 3 2.4 3 4.6",
  Revenus: "M16.5 6.5A6.5 6.5 0 1 0 16.5 17.5 M4.5 10.5h8 M4.5 13.5h8",
  "Énergie": "M13.5 3 5.5 13.5h6L10.5 21l8-10.5h-6Z",
  Risques: "M12 3.5 21 19.5H3Z M12 9.5v4.5 M12 16.6v.4",
  "Occupation du sol": "M12 21v-6 M12 15c-4 0-6.5-2.6-6.5-5.8C5.5 6 8.4 3.5 12 3.5s6.5 2.5 6.5 5.7c0 3.2-2.5 5.8-6.5 5.8Z M12 15l-3-3 M12 12.5l2.5-2.5",
  "Équipements": "M4 20.5h16 M5.5 20.5V8.5L12 4l6.5 4.5v12 M12 9.5v6 M9 12.5h6",
};

const SHORT: Record<string, string> = { "Occupation du sol": "Sol", "Équipements": "Services", "Énergie": "Énergie" };

type Props = {
  themes: string[];
  layers: Layer[];
  lens: string;
  terrainId: string;
  setLens: (id: string) => void;
};

/** Choix de la lentille : une rangée de thèmes en pictogrammes, puis les couches du thème actif. */
export default function Lentilles({ themes, layers, lens, terrainId, setLens }: Props) {
  const themeOf = (id: string) => (id === terrainId ? "Relief" : layers.find((l) => l.id === id)?.theme ?? "Relief");
  const active = themeOf(lens);
  const items = [
    ...(active === "Relief" ? [{ id: terrainId, label: "Terrain (couleurs du relief)" }] : []),
    ...layers.filter((l) => l.theme === active).map((l) => ({ id: l.id, label: l.label.replace(/^Occupation du sol : /, "").replace(/^Puissance électrique installée \((.*)\)$/, "Puissance installée : $1") })),
  ];
  const first = (t: string) => (t === "Relief" ? terrainId : layers.find((l) => l.theme === t)!.id);

  return (
    <div className="lentilles">
      <div className="themes" role="tablist" aria-label="Thèmes">
        {themes.map((t) => (
          <button key={t} role="tab" aria-selected={t === active} className={t === active ? "on" : ""}
            title={t} onClick={() => t !== active && setLens(first(t))}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[t] ?? "M4 4h16v16H4Z"} /></svg>
            <span>{SHORT[t] ?? t}</span>
          </button>
        ))}
      </div>
      <ul className="couches" role="radiogroup" aria-label={`Couches : ${active}`}>
        {items.map((l) => (
          <li key={l.id}>
            <button role="radio" aria-checked={l.id === lens} className={l.id === lens ? "on" : ""} onClick={() => setLens(l.id)}>
              {l.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
