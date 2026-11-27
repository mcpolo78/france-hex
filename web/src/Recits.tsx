import type { MapViewState } from "@deck.gl/core";

export type Etape = {
  titre: string;
  texte: string;
  lens: string;
  relief3d?: boolean;
  vue: Partial<MapViewState>;
};

// Chiffres tirés des données du site (cases de métropole, millésimes du manifeste)
export const RECITS: Etape[] = [
  {
    titre: "La diagonale du vide",
    texte: "La moitié des cases de métropole (51 %) compte moins de 30 habitants au km², mais elles n'abritent que 5 % de la population. "
      + "Elles dessinent une large bande peu peuplée, des Ardennes aux Landes en passant par le Massif central.",
    lens: "densite",
    vue: { latitude: 46.5, longitude: 2.6, zoom: 5.1, pitch: 0, bearing: 0 },
  },
  {
    titre: "Dix-huit cases nucléaires",
    texte: "18 cases seulement concentrent 61 GW, soit 39 % de la puissance électrique installée. "
      + "Elles longent la Loire, le Rhône, la Garonne, la Meuse et la Moselle, ou les côtes : il faut de l'eau pour refroidir les réacteurs.",
    lens: "mw_nucleaire",
    relief3d: true,
    vue: { latitude: 45.6, longitude: 2.8, zoom: 5.0, pitch: 45, bearing: -10 },
  },
  {
    titre: "Voisins, mais pas égaux",
    texte: "Les Hauts-de-Seine ont le niveau de vie médian le plus élevé (30 390 € par an), devant Paris. "
      + "La Seine-Saint-Denis, juste à côté, est à 19 370 € avec 28 % de pauvreté. En Haute-Savoie, les frontaliers qui travaillent à Genève tirent les revenus vers le haut.",
    lens: "niveau_vie_median",
    vue: { latitude: 48.85, longitude: 2.75, zoom: 8.6, pitch: 0, bearing: 0 },
  },
  {
    titre: "Où trouver un médecin",
    texte: "L'Eure-et-Loir, le Cher et la Saône-et-Loire comptent à peine plus de 5 généralistes pour 10 000 habitants, la Guyane 3. "
      + "Les Hautes-Alpes en ont 14. La carte laisse sans couleur les cases de moins de 500 habitants, où le ratio n'aurait pas de sens.",
    lens: "generalistes_10k",
    vue: { latitude: 46.9, longitude: 2.4, zoom: 6.0, pitch: 0, bearing: 0 },
  },
  {
    titre: "Châteaux d'eau et panneaux",
    texte: "Près de la moitié (49 %) de la puissance installée en métropole est renouvelable. "
      + "En Savoie, les barrages fournissent 98 % de la puissance renouvelable ; dans le Gers ou les Landes, c'est le solaire, à 90 % ou plus.",
    lens: "part_renouvelable",
    vue: { latitude: 45.2, longitude: 3.2, zoom: 5.6, pitch: 0, bearing: 0 },
  },
  {
    titre: "La France des forêts",
    texte: "L'Ardèche (49 % de forêts), les Vosges (48 %) et le Territoire de Belfort (47 %) sont les départements les plus boisés de métropole. "
      + "À l'opposé, la Manche, pays de bocage, n'en a que 2 %.",
    lens: "sol_foret",
    vue: { latitude: 45.8, longitude: 4.6, zoom: 5.8, pitch: 0, bearing: 0 },
  },
  {
    titre: "Catastrophes à répétition",
    texte: "Depuis la création du régime en 1982, les communes de Gironde et de Haute-Garonne ont chacune fait l'objet de plus de 5 000 reconnaissances "
      + "de catastrophe naturelle. Les inondations et la sécheresse, qui fissure les maisons bâties sur argile, en sont les motifs les plus courants en France.",
    lens: "nb_catnat",
    relief3d: true,
    vue: { latitude: 44.6, longitude: 0.6, zoom: 6.3, pitch: 40, bearing: 0 },
  },
];

type Props = { i: number; setI: (i: number) => void };

export default function Recits({ i, setI }: Props) {
  const e = RECITS[i];
  return (
    <section className="recits" aria-live="polite">
      <div className="recits-head">
        <h2>Récit {i + 1} / {RECITS.length}</h2>
        <div className="recits-points">
          {RECITS.map((r, k) => (
            <button key={k} className={k === i ? "on" : ""} aria-label={r.titre} title={r.titre} onClick={() => setI(k)} />
          ))}
        </div>
      </div>
      <h3>{e.titre}</h3>
      <p>{e.texte}</p>
      <div className="recits-nav">
        <button onClick={() => setI(i - 1)} disabled={i === 0}>← Précédent</button>
        <button className="primary" onClick={() => setI((i + 1) % RECITS.length)}>
          {i === RECITS.length - 1 ? "Recommencer" : "Suivant →"}
        </button>
      </div>
    </section>
  );
}
