"""Construit les fichiers servis au site : data/out/{cells,departements}.parquet + manifest.json."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

from . import grid
from .sources import communes, energie

OUT = Path(__file__).resolve().parents[2] / "data" / "out"

LAYERS = [
    {"id": "population", "label": "Population", "unit": "habitants", "agg": "sum",
     "source": "INSEE, populations légales 2022", "url": "https://www.insee.fr/fr/statistiques/8290591"},
    {"id": "densite", "label": "Densité", "unit": "hab./km²", "agg": "derived",
     "source": "INSEE + IGN", "url": "https://www.insee.fr/fr/statistiques/8290591"},
    {"id": "niveau_vie_median", "label": "Niveau de vie médian", "unit": "€/an", "agg": "mean_pop",
     "source": "INSEE, Filosofi 2021", "url": "https://www.insee.fr/fr/statistiques/7756729"},
    *[{"id": f"mw_{f}", "label": f"Puissance installée : {f}", "unit": "MW", "agg": "sum",
       "source": "ODRE, registre national des installations électriques au 31/12/2024",
       "url": "https://odre.opendatasoft.com/explore/dataset/" + energie.DATASET + "/"}
      for f in ["total", *energie.FILIERES.values()]],
    {"id": "part_renouvelable", "label": "Part renouvelable de la puissance installée", "unit": "%",
     "agg": "derived", "source": "ODRE", "url": "https://odre.opendatasoft.com/explore/dataset/" + energie.DATASET + "/"},
    {"id": "taux_pauvrete", "label": "Taux de pauvreté", "unit": "%", "agg": "mean_pop",
     "source": "INSEE, Filosofi 2021", "url": "https://www.insee.fr/fr/statistiques/7756729"},
]


def weighted(df: pd.DataFrame, key: str, col: str) -> pd.Series:
    """Moyenne pondérée par la population (approximation : médianes communales moyennées)."""
    ok = df[col].notna() & df.population.notna()
    w = df[ok].assign(_w=df.population * df[col])
    g = w.groupby(key)
    return g._w.sum() / g.population.sum()


def aggregate(com: pd.DataFrame, key: str) -> pd.DataFrame:
    out = com.groupby(key).agg(population=("population", "sum"), surface_km2=("surface_km2", "sum"),
                               communes=("insee", "count"))
    sums = [l["id"] for l in LAYERS if l["agg"] == "sum" and l["id"] != "population"]
    out = out.join(com.groupby(key)[sums].sum())
    out["part_renouvelable"] = 100 * com.groupby(key)[[f"mw_{f}" for f in energie.RENOUV]].sum().sum(axis=1) / out.mw_total.where(out.mw_total > 0)
    for layer in LAYERS:
        if layer["agg"] == "mean_pop":
            out[layer["id"]] = weighted(com, key, layer["id"])
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    cells = grid.build()
    com = communes.load()
    en = energie.load()
    print(f"énergie : {en.insee.isin(com.insee).mean():.1%} des communes du registre rattachées, "
          f"{en[en.insee.isin(com.insee)].mw_total.sum() / en.mw_total.sum():.1%} de la puissance")
    com = com.merge(en, on="insee", how="left")
    mw = [c for c in com.columns if c.startswith("mw_")]
    com[mw] = com[mw].fillna(0)
    # cases côtières dont le centre tombe en mer : on les ajoute si une commune y est rattachée
    extra = com.loc[~com.h3.isin(cells.h3), ["h3", "insee"]].drop_duplicates("h3")
    if len(extra):
        ll = extra.h3.map(grid.h3.cell_to_latlng)
        cells = pd.concat([cells, pd.DataFrame({"h3": extra.h3, "dep": extra.insee.str[:2],
                                                "lat": [p[0] for p in ll], "lng": [p[1] for p in ll]})],
                          ignore_index=True)

    c = cells.set_index("h3").join(aggregate(com, "h3"))
    c["population"] = c.population.fillna(0)
    # surface d'une case H3 r6 ≈ 36 km² ; on l'utilise pour la densité des cases
    c["densite"] = c.population / 36.13
    c = c.round({"part_renouvelable": 1, **{m: 2 for m in mw}, "niveau_vie_median": 0, "taux_pauvrete": 1, "densite": 1, "lat": 5, "lng": 5})
    c.drop(columns=["surface_km2"]).reset_index().to_parquet(OUT / "cells.parquet", index=False)

    deps = grid.departements().set_index("code")[["nom"]]
    com["dep"] = com.insee.str[:2].where(~com.insee.str.startswith("97"), com.insee.str[:3])
    d = deps.join(aggregate(com, "dep"))
    d["densite"] = d.population / d.surface_km2
    d = d.round({"part_renouvelable": 1, **{m: 1 for m in mw}, "niveau_vie_median": 0, "taux_pauvrete": 1, "densite": 1, "surface_km2": 0})
    d.rename_axis("dep").reset_index().to_parquet(OUT / "departements.parquet", index=False)

    manifest = {"h3_resolution": grid.RES, "cells": len(c), "layers": LAYERS,
                "notes": "Valeurs Filosofi des cases et départements : moyenne des médianes communales "
                         "pondérée par la population (approximation)."}
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print(f"{len(c)} cases, {len(d)} départements, population {int(c.population.sum()):,}")
    print(d.sort_values("niveau_vie_median").iloc[[0, -1]][["nom", "niveau_vie_median", "taux_pauvrete"]])
    print(f"puissance totale : {d.mw_total.sum():,.0f} MW, dont nucléaire {d.mw_nucleaire.sum():,.0f} MW")
    print(d.nlargest(3, "mw_total")[["nom", "mw_total", "part_renouvelable"]])


if __name__ == "__main__":
    main()
