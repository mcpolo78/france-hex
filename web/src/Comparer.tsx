import { fmt, type DepRow, type Layer } from "./data";

// Indicateurs comparés, par thème
const LIGNES: [string, string[]][] = [
  ["Population", ["population", "densite"]],
  ["Revenus", ["niveau_vie_median", "taux_pauvrete"]],
  ["Énergie", ["mw_total", "part_renouvelable"]],
  ["Relief", ["altitude_moy", "altitude_max"]],
  ["Risques", ["nb_catnat", "nb_risques"]],
  ["Occupation du sol", ["sol_artificialise", "sol_agricole", "sol_foret"]],
  ["Équipements", ["eq_total", "generalistes_10k", "eq_sup", "eq_gares"]],
];

const COURT: Record<string, string> = {
  population: "Population", densite: "Densité (hab./km²)", niveau_vie_median: "Niveau de vie médian (€)",
  taux_pauvrete: "Taux de pauvreté (%)", mw_total: "Puissance installée (MW)", part_renouvelable: "Part renouvelable (%)",
  altitude_moy: "Altitude moyenne (m)", altitude_max: "Altitude maximale (m)", nb_catnat: "Arrêtés CatNat",
  nb_risques: "Familles de risques / commune", sol_artificialise: "Artificialisé (%)", sol_agricole: "Agricole (%)",
  sol_foret: "Forêts (%)", eq_total: "Équipements et services", generalistes_10k: "Généralistes / 10 000 hab.",
  eq_sup: "Enseignement supérieur", eq_gares: "Gares de voyageurs",
};

export const COULEUR_A = "#ffd666";
export const COULEUR_B = "#6fb4ff";

type Props = {
  deps: DepRow[];
  layerById: Map<string, Layer>;
  a: string | null;
  b: string | null;
  setA: (d: string | null) => void;
  setB: (d: string | null) => void;
  onLens: (id: string) => void;
};

const num = (v: unknown) => (v === null || v === undefined ? NaN : Number(v));

export default function Comparer({ deps, layerById, a, b, setA, setB, onLens }: Props) {
  const byCode = new Map(deps.map((d) => [d.dep, d]));
  const da = a ? byCode.get(a) : undefined;
  const db = b ? byCode.get(b) : undefined;
  const sorted = [...deps].sort((x, y) => String(x.dep).localeCompare(String(y.dep)));

  const picker = (v: string | null, set: (d: string | null) => void, color: string, lbl: string) => (
    <label className="cmp-pick" style={{ borderColor: color }}>
      <span style={{ color }}>{lbl}</span>
      <select value={v ?? ""} onChange={(e) => set(e.target.value || null)}>
        <option value="">Choisir…</option>
        {sorted.map((d) => <option key={d.dep} value={d.dep}>{d.dep} · {d.nom}</option>)}
      </select>
    </label>
  );

  return (
    <section className="comparer">
      <h2>Comparer deux départements</h2>
      <div className="cmp-pickers">
        {picker(a, setA, COULEUR_A, "A")}
        {picker(b, setB, COULEUR_B, "B")}
      </div>
      <p className="muted cmp-aide">Ou cliquer sur la carte : chaque clic remplit A puis B.</p>
      {da && db && (
        <table className="cmp-table">
          <tbody>
            {LIGNES.map(([theme, keys]) => [
              <tr key={theme} className="cmp-theme"><th colSpan={3}>{theme}</th></tr>,
              ...keys.filter((k) => layerById.has(k)).map((k) => {
                const l = layerById.get(k)!;
                const va = num(da[k]), vb = num(db[k]);
                const m = Math.max(Math.abs(va) || 0, Math.abs(vb) || 0) || 1;
                return (
                  <tr key={k} onClick={() => onLens(k)} title={`${l.label} (${l.unit}) : afficher sur la carte`}>
                    <td className="cmp-v">{fmt(da[k])}</td>
                    <td className="cmp-mid">
                      <div className="cmp-label">{COURT[k] ?? l.label}</div>
                      <div className="cmp-bars">
                        <span className="cmp-bar a" style={{ width: `${Number.isFinite(va) ? (50 * Math.abs(va)) / m : 0}%`, background: COULEUR_A }} />
                        <span className="cmp-bar b" style={{ width: `${Number.isFinite(vb) ? (50 * Math.abs(vb)) / m : 0}%`, background: COULEUR_B }} />
                      </div>
                    </td>
                    <td className="cmp-v">{fmt(db[k])}</td>
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      )}
    </section>
  );
}
