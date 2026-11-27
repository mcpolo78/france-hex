import { useMemo } from "react";
import { fmt, type Layer, type Row } from "./data";

// Les 4 jauges de la tuile : rang de la case parmi toutes les cases renseignées
const JAUGES = [
  { key: "densite", titre: "Peuplement" },
  { key: "niveau_vie_median", titre: "Richesse" },
  { key: "eq_total", titre: "Services" },
  { key: "nb_risques", titre: "Risques" },
];

type Props = {
  cells: Row[];
  cell: Row;
  layerById: Map<string, Layer>;
  color: string;
  titre: string;
  sousTitre: string;
  onLens: (id: string) => void;
};

export default function Tuile({ cells, cell, layerById, color, titre, sousTitre, onLens }: Props) {
  // valeurs triées par indicateur, calculées une fois
  const sorted = useMemo(
    () => new Map(JAUGES.map(({ key }) => [key, cells.map((c) => c[key]).filter((v) => v !== null && v !== undefined)
      .map(Number).sort((a, b) => a - b)])),
    [cells],
  );

  return (
    <div className="tuile">
      <div className="tuile-head">
        <svg viewBox="0 0 40 46" className="tuile-hex" aria-hidden="true">
          <path d="M20 1.5 38.5 12v22L20 44.5 1.5 34V12Z" style={{ fill: color }} />
        </svg>
        <div>
          <div className="tuile-titre">{titre}</div>
          <div className="muted tuile-sous">{sousTitre}</div>
        </div>
      </div>
      <div className="jauges">
        {JAUGES.map(({ key, titre: t }) => {
          const vals = sorted.get(key)!;
          const v = cell[key];
          const l = layerById.get(key);
          const ok = v !== null && v !== undefined && vals.length > 0;
          // rang centile : part des cases strictement en dessous, plus la moitié des ex aequo
          let pct = 0;
          if (ok) {
            const x = Number(v);
            let lo = 0, hi = 0;
            for (const y of vals) { if (y < x) lo++; else if (y === x) hi++; }
            pct = Math.round((100 * (lo + hi / 2)) / vals.length);
          }
          const med = vals[Math.floor(vals.length / 2)];
          return (
            <button key={key} className="jauge" onClick={() => onLens(key)}
              title={`${l?.label} : ${fmt(v, l?.unit)} (médiane des cases : ${fmt(med, l?.unit)})`}>
              <span className="jauge-titre">{t}</span>
              <span className="jauge-barre" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ok ? pct : undefined}
                aria-label={`${t} : ${ok ? `${pct}e centile des cases` : "non disponible"}`}>
                {ok && <span className="jauge-rempli" style={{ width: `${Math.max(pct, 2)}%` }} />}
                <span className="jauge-mediane" />
              </span>
              <span className="jauge-val">{ok ? `${pct}ᵉ` : "n.d."}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
