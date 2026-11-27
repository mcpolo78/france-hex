import { useMemo } from "react";
import { gridDisk } from "h3-js";
import { fmt, type Row, type Ville } from "./data";

export const RAYON = 3; // anneaux H3 autour de la ville (environ 20 km)

type Props = {
  villes: Ville[];
  cellById: Map<string, Row>;
  ville: Ville | null;
  setVille: (v: Ville | null) => void;
};

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

/** Bilan des cases dans un rayon d'environ 20 km autour de la ville. */
export function cityStats(v: Ville, cellById: Map<string, Row>) {
  const cells = gridDisk(v.h3, RAYON).map((h) => cellById.get(h)).filter((c): c is Row => !!c);
  const sum = (k: string) => cells.reduce((a, c) => a + n(c[k]), 0);
  const pop = sum("population");
  const rev = cells.filter((c) => c.niveau_vie_median !== null && n(c.population) > 0);
  const revW = rev.reduce((a, c) => a + n(c.population), 0);
  return {
    cells: cells.length,
    population: pop,
    niveau_vie: revW ? rev.reduce((a, c) => a + n(c.niveau_vie_median) * n(c.population), 0) / revW : null,
    generalistes_10k: pop ? (1e4 * sum("eq_generalistes")) / pop : null,
    equipements: sum("eq_total"),
    sup: sum("eq_sup"),
    lycees: sum("eq_lycees"),
    gares: sum("eq_gares"),
    urgences: sum("eq_urgences"),
    culture: sum("eq_culture"),
    mw: sum("mw_total"),
    catnat: sum("nb_catnat"),
    altitude: cells.reduce((a, c) => a + n(c.altitude_moy), 0) / Math.max(cells.length, 1),
  };
}

export default function Villes({ villes, cellById, ville, setVille }: Props) {
  const all = useMemo(() => villes.map((v) => ({ v, s: cityStats(v, cellById) })), [villes, cellById]);
  const rank = (key: keyof ReturnType<typeof cityStats>) => {
    if (!ville) return "";
    const sorted = [...all].sort((a, b) => n(b.s[key]) - n(a.s[key]));
    return `${sorted.findIndex((x) => x.v.insee === ville.insee) + 1}ᵉ/${all.length}`;
  };
  const s = ville ? all.find((x) => x.v.insee === ville.insee)?.s : null;

  return (
    <section className="villes">
      <h2>Villes</h2>
      <div className="ville-list">
        {villes.map((v) => (
          <button key={v.insee} className={ville?.insee === v.insee ? "on" : ""}
            onClick={() => setVille(ville?.insee === v.insee ? null : v)}>
            {v.nom}
          </button>
        ))}
      </div>
      {ville && s && (
        <div className="ville-card">
          <div className="fiche-head">
            <h2>{ville.nom}</h2>
            <button onClick={() => setVille(null)} aria-label="Fermer la vue ville">×</button>
          </div>
          <p className="muted">
            Commune : {fmt(ville.population)} hab. · Bassin de {s.cells} cases (environ 20 km autour du centre).
            Rang parmi les {all.length} plus grandes villes.
          </p>
          <table>
            <tbody>
              <tr><th>Population du bassin</th><td>{fmt(s.population)}</td><td className="rank">{rank("population")}</td></tr>
              <tr><th>Niveau de vie médian</th><td>{fmt(s.niveau_vie, "€")}</td><td className="rank">{rank("niveau_vie")}</td></tr>
              <tr><th>Généralistes pour 10 000 hab.</th><td>{fmt(s.generalistes_10k)}</td><td className="rank">{rank("generalistes_10k")}</td></tr>
              <tr><th>Équipements et services</th><td>{fmt(s.equipements)}</td><td className="rank">{rank("equipements")}</td></tr>
              <tr><th>Enseignement supérieur</th><td>{fmt(s.sup)}</td><td className="rank">{rank("sup")}</td></tr>
              <tr><th>Lycées</th><td>{fmt(s.lycees)}</td><td className="rank">{rank("lycees")}</td></tr>
              <tr><th>Services d'urgences</th><td>{fmt(s.urgences)}</td><td className="rank">{rank("urgences")}</td></tr>
              <tr><th>Gares de voyageurs</th><td>{fmt(s.gares)}</td><td className="rank">{rank("gares")}</td></tr>
              <tr><th>Équipements culturels</th><td>{fmt(s.culture)}</td><td className="rank">{rank("culture")}</td></tr>
              <tr><th>Puissance électrique installée</th><td>{fmt(s.mw, "MW")}</td><td className="rank">{rank("mw")}</td></tr>
              <tr><th>Arrêtés catastrophe naturelle</th><td>{fmt(s.catnat)}</td><td className="rank">{rank("catnat")}</td></tr>
              <tr><th>Altitude moyenne</th><td>{fmt(s.altitude, "m")}</td><td className="rank">{rank("altitude")}</td></tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
