import { useEffect, useMemo, useRef, useState } from "react";
import { fmt } from "./data";

/** [nom, insee, h3, population] */
export type Commune = [string, string, string, number | null];

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-'’]/g, " ").trim();

let cache: Promise<{ c: Commune; n: string }[]> | null = null;
function loadCommunes() {
  // chargé à la première frappe seulement (~550 Ko compressés)
  cache ??= fetch(`${import.meta.env.BASE_URL}data/communes.json`)
    .then((r) => r.json())
    .then((rows: Commune[]) => rows.map((c) => ({ c, n: norm(c[0]) })));
  return cache;
}

type Props = { depNom: (code: string) => string; onPick: (c: Commune) => void };

export default function Recherche({ depNom, onPick }: Props) {
  const [q, setQ] = useState("");
  const [all, setAll] = useState<{ c: Commune; n: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, []);

  const results = useMemo(() => {
    const k = norm(q);
    if (!all || k.length < 2) return [];
    // code postal / INSEE tapé en chiffres, sinon début du nom d'abord, puis contenu ; triés par population (ordre du fichier)
    if (/^\d/.test(k)) return all.filter((x) => x.c[1].startsWith(k)).slice(0, 8);
    const starts = [], contains = [];
    for (const x of all) {
      if (x.n.startsWith(k)) { starts.push(x); if (starts.length >= 8) break; }
      else if (contains.length < 8 && x.n.includes(k)) contains.push(x);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [q, all]);

  const pick = (c: Commune) => {
    onPick(c);
    setQ(c[0]);
    setOpen(false);
  };

  return (
    <div className="recherche" ref={box}>
      <input
        type="search" value={q} placeholder="Chercher une commune…" aria-label="Chercher une commune"
        role="combobox" aria-expanded={open && results.length > 0} aria-controls="recherche-liste"
        onFocus={() => { loadCommunes().then(setAll); setOpen(true); }}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { setActive((a) => Math.min(a + 1, results.length - 1)); e.preventDefault(); }
          if (e.key === "ArrowUp") { setActive((a) => Math.max(a - 1, 0)); e.preventDefault(); }
          if (e.key === "Enter" && results[active]) pick(results[active].c);
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && q.length >= 2 && (
        <ul id="recherche-liste" role="listbox">
          {!all && <li className="muted">Chargement…</li>}
          {all && results.length === 0 && <li className="muted">Aucune commune</li>}
          {results.map(({ c }, i) => {
            const dep = c[1].startsWith("97") ? c[1].slice(0, 3) : c[1].slice(0, 2);
            return (
              <li key={c[1]} role="option" aria-selected={i === active} className={i === active ? "on" : ""}
                onPointerEnter={() => setActive(i)} onPointerDown={(e) => { e.preventDefault(); pick(c); }}>
                <span>{c[0]} <span className="muted">{depNom(dep)}</span></span>
                <span className="muted">{c[3] === null ? "" : `${fmt(c[3])} hab.`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
