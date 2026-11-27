"""Construit les fichiers servis au site : data/out/{cells,departements}.parquet + manifest.json."""
import json
from pathlib import Path

import pandas as pd

from . import grid
from .sources import communes, energie, equipements, occupation, relief, risques

OUT = Path(__file__).resolve().parents[2] / "data" / "out"
CELL_KM2 = 36.13  # surface moyenne d'une case H3 de résolution 6

INSEE_POP = "https://www.insee.fr/fr/statistiques/8290591"
FILOSOFI = "https://www.insee.fr/fr/statistiques/7756729"
ODRE = f"https://odre.opendatasoft.com/explore/dataset/{energie.DATASET}/"
IGN_ALTI = "https://geoservices.ign.fr/documentation/services/services-geoplateforme/altimetrie"
GEORISQUES = "https://www.georisques.gouv.fr/doc-api"
BPE = "https://www.insee.fr/fr/statistiques/8217525"


def layer(id, label, unit, theme, source, url, agg="sum"):
    return {"id": id, "label": label, "unit": unit, "theme": theme, "agg": agg, "source": source, "url": url}


FILIERE_LABELS = {"total": "toutes filières", "nucleaire": "nucléaire", "hydraulique": "hydraulique",
                  "eolien": "éolien", "solaire": "solaire", "thermique": "thermique fossile",
                  "bioenergies": "bioénergies"}
RISQUE_LABELS = {"inondation": "inondation", "submersion_marine": "submersion marine",
                 "mouvement_terrain": "mouvement de terrain", "feu_foret": "feu de forêt",
                 "industriel": "risque industriel", "nucleaire": "risque nucléaire",
                 "rupture_barrage": "rupture de barrage"}

SOL_LABELS = {"artificialise": "artificialisé", "agricole": "agricole", "foret": "forêts",
              "naturel": "milieux semi-naturels", "humide": "zones humides", "eau": "surfaces en eau"}
CLC = "https://www.statistiques.developpement-durable.gouv.fr/corine-land-cover-0"

LAYERS = [
    layer("population", "Population", "habitants", "Population", "INSEE, populations légales 2022", INSEE_POP),
    layer("densite", "Densité", "hab./km²", "Population", "INSEE, populations légales 2022", INSEE_POP, "derived"),
    layer("niveau_vie_median", "Niveau de vie médian", "€/an", "Revenus", "INSEE, Filosofi 2021", FILOSOFI, "mean_pop"),
    layer("taux_pauvrete", "Taux de pauvreté", "%", "Revenus", "INSEE, Filosofi 2021", FILOSOFI, "mean_pop"),
    *[layer(f"mw_{f}", f"Puissance électrique installée ({lbl})", "MW", "Énergie",
            "ODRE, registre national des installations au 31/12/2024", ODRE) for f, lbl in FILIERE_LABELS.items()],
    layer("part_renouvelable", "Part renouvelable de la puissance installée", "%", "Énergie",
          "ODRE, registre national des installations au 31/12/2024", ODRE, "derived"),
    layer("altitude_moy", "Altitude moyenne", "m", "Relief", "IGN, RGE ALTI (7 points par case)", IGN_ALTI, "cell"),
    layer("altitude_max", "Altitude maximale", "m", "Relief", "IGN, RGE ALTI (7 points par case)", IGN_ALTI, "cell"),
    layer("denivele", "Dénivelé", "m", "Relief", "IGN, RGE ALTI (7 points par case)", IGN_ALTI, "cell"),
    layer("nb_catnat", "Arrêtés de catastrophe naturelle", "arrêtés", "Risques", "Géorisques, base GASPAR", GEORISQUES),
    layer("nb_risques", "Nombre moyen de familles de risques par commune", "risques", "Risques",
          "Géorisques, base GASPAR", GEORISQUES, "mean"),
    *[layer(f"risque_{k}", f"Communes exposées : {lbl}", "% des communes", "Risques", "Géorisques, base GASPAR",
            GEORISQUES, "share") for k, lbl in RISQUE_LABELS.items()],
    *[layer(f"sol_{k}", f"Occupation du sol : {lbl}", "% de la surface", "Occupation du sol",
            "CORINE Land Cover 2018 (Copernicus, SDES), tuiles IGN", CLC, "cell_mean")
      for k, lbl in SOL_LABELS.items()],
    *[layer(k, lbl, "équipements", "Équipements", "INSEE, Base permanente des équipements 2025", BPE, "cell_sum")
      for k, (lbl, _) in equipements.CATEGORIES.items()],
    layer("generalistes_10k", "Médecins généralistes pour 10 000 habitants", "pour 10 000 hab.", "Équipements",
          "INSEE, BPE 2025 et populations légales", BPE, "derived"),
]


def by(agg: str) -> list[str]:
    return [l["id"] for l in LAYERS if l["agg"] == agg]


def weighted(df: pd.DataFrame, key: str, col: str) -> pd.Series:
    """Moyenne pondérée par la population (approximation : médianes communales moyennées)."""
    w = df[df[col].notna() & df.population.notna()].assign(_w=lambda x: x.population * x[col])
    g = w.groupby(key)
    return g._w.sum() / g.population.sum()


def aggregate(com: pd.DataFrame, key: str) -> pd.DataFrame:
    """Agrège les indicateurs communaux sur une clé (case H3 ou département)."""
    g = com.groupby(key)
    out = g.agg(surface_km2=("surface_km2", "sum"), communes=("insee", "count"))
    # min_count=1 : une zone sans aucune donnée reste « non disponible » plutôt que 0
    out = out.join(g[by("sum")].sum(min_count=1)).join(g[by("mean")].mean())
    out = out.join(100 * g[by("share")].mean())
    renouv = g[[f"mw_{f}" for f in energie.RENOUV]].sum().sum(axis=1)
    out["part_renouvelable"] = 100 * renouv / out.mw_total.where(out.mw_total > 0)
    for col in by("mean_pop"):
        out[col] = weighted(com, key, col)
    return out


def load_sol(cells: pd.DataFrame) -> pd.DataFrame:
    dom = cells.dep.isin(grid.DOM)
    parts = [occupation.load(list(cells.h3[~dom]), "FR")]
    if dom.any():
        parts.append(occupation.load(list(cells.h3[dom]), "DOM"))
    return pd.concat(parts).set_index("h3")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    cells = grid.build()

    com = communes.load()
    en = energie.load()
    print(f"énergie : {en[en.insee.isin(com.insee)].mw_total.sum() / en.mw_total.sum():.1%} de la puissance rattachée")
    rq = risques.load(list(com.insee))
    print(f"risques : {com.insee.isin(rq.insee).mean():.1%} des communes renseignées")
    com = com.merge(en, on="insee", how="left").merge(rq, on="insee", how="left")
    com["dep"] = grid.dep_of(com.insee)
    mw = [c for c in com.columns if c.startswith("mw_")]
    com[mw + ["nb_catnat"]] = com[mw + ["nb_catnat"]].fillna(0)

    # cases côtières dont le centre tombe en mer : on les ajoute si une commune y est rattachée
    extra = com.loc[~com.h3.isin(cells.h3), ["h3", "insee"]].drop_duplicates("h3")
    ll = extra.h3.map(grid.h3.cell_to_latlng)
    cells = pd.concat([cells, pd.DataFrame({"h3": extra.h3, "dep": grid.dep_of(extra.insee),
                                            "lat": [p[0] for p in ll], "lng": [p[1] for p in ll]})],
                      ignore_index=True)

    eq = equipements.load().set_index("h3")
    c = (cells.set_index("h3")
         .join(aggregate(com, "h3"))
         .join(relief.load(list(cells.h3)).set_index("h3"))
         .join(eq)
         .join(load_sol(cells)))
    # 0 là où la source couvre le département, « non disponible » sinon (Mayotte : pas de
    # populations légales ni d'équipements géolocalisés dans ces millésimes)
    pop_ok = c.dep.isin(com.loc[com.population.notna(), "dep"])
    eq_ok = c.dep.isin(c.loc[c.eq_total > 0, "dep"])
    c.loc[pop_ok, "population"] = c.loc[pop_ok, "population"].fillna(0)
    c.loc[eq_ok, by("cell_sum")] = c.loc[eq_ok, by("cell_sum")].fillna(0)
    c["densite"] = c.population / CELL_KM2
    c["generalistes_10k"] = 1e4 * c.eq_generalistes / c.population.where(c.population >= 500)
    c = c.drop(columns=["surface_km2"]).round(2)
    c.reset_index().to_parquet(OUT / "cells.parquet", index=False)

    d = grid.departements().set_index("code")[["nom"]].join(aggregate(com, "dep"))
    d = d.join(c.groupby("dep")[["altitude_moy", "altitude_max"]].agg({"altitude_moy": "mean", "altitude_max": "max"}))
    d = d.join(c.groupby("dep")[by("cell_sum")].sum(min_count=1))
    d = d.join(c.groupby("dep")[by("cell_mean")].mean())
    d["densite"] = d.population / d.surface_km2
    d["generalistes_10k"] = 1e4 * d.eq_generalistes / d.population
    d = d.round(2)
    d.rename_axis("dep").reset_index().to_parquet(OUT / "departements.parquet", index=False)

    manifest = {
        "h3_resolution": grid.RES, "cells": len(c), "departements": len(d),
        "themes": list(dict.fromkeys(l["theme"] for l in LAYERS)), "layers": LAYERS,
        "notes": [
            "Chaque commune est rattachée à la case qui contient son point intérieur.",
            "Revenus des cases et départements : moyenne des médianes communales pondérée par la population.",
            "Relief : altitude échantillonnée en 7 points par case (centre et mi-chemin des sommets).",
            "Généralistes pour 10 000 habitants : non calculé pour les cases de moins de 500 habitants.",
            "Occupation du sol en Guyane : l'intérieur n'est pas couvert par les tuiles CORINE utilisées.",
            "Mayotte : pas de populations légales ni d'équipements géolocalisés dans ces millésimes.",
        ],
    }
    # grandes villes pour les « vues villes » du site
    villes = com.nlargest(30, "population")[["insee", "nom", "population", "lat", "lng", "h3", "dep"]]
    villes.round({"lat": 5, "lng": 5}).to_json(OUT / "villes.json", orient="records", force_ascii=False, indent=1)

    # index de recherche des communes (tableaux compacts : nom, insee, h3, population)
    idx = com.sort_values("population", ascending=False)
    rows = [[r.nom, r.insee, r.h3, None if pd.isna(r.population) else int(r.population)]
            for r in idx.itertuples()]
    (OUT / "communes.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))

    # contours des départements pour le site (bordures de la carte), simplifiés (~300 m)
    deps_geo = grid.departements()
    deps_geo["geometry"] = deps_geo.geometry.simplify(0.003)
    deps_geo.to_file(OUT / "departements.geojson", driver="GeoJSON", COORDINATE_PRECISION=4)
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))

    print(f"{len(c)} cases, {len(d)} départements, {len(LAYERS)} couches, population {int(c.population.sum()):,}")
    print(d.sort_values("niveau_vie_median").iloc[[0, -1]][["nom", "niveau_vie_median", "taux_pauvrete"]])
    print(d.nlargest(3, "nb_catnat")[["nom", "nb_catnat"]])
    print(d.nlargest(3, "altitude_max")[["nom", "altitude_max"]])
    print(d.nsmallest(3, "generalistes_10k")[["nom", "generalistes_10k"]])


if __name__ == "__main__":
    main()
