"""Communes : contours, population légale et revenus.

Sources :
- Contours simplifiés des communes : github.com/gregoiredavid/france-geojson (dérivé d'IGN Admin Express, Licence Ouverte)
- Populations légales 2022 (millésime publié fin 2024) : INSEE, https://www.insee.fr/fr/statistiques/8290591
- Filosofi 2021, niveau de vie et pauvreté par commune : INSEE, https://www.insee.fr/fr/statistiques/7756729
"""
import zipfile

import geopandas as gpd
import h3
import pandas as pd

from ..grid import RES
from ..http import download

CONTOURS = "https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/communes-avec-outre-mer.geojson"
POP = "https://www.insee.fr/fr/statistiques/fichier/8290591/ensemble.zip"
FILOSOFI = "https://www.insee.fr/fr/statistiques/fichier/7756729/base-cc-filosofi-2021-geo2025_csv.zip"
FILOSOFI_MEASURES = {"MED_SL": "niveau_vie_median", "PR_MD60": "taux_pauvrete"}


def population() -> pd.DataFrame:
    with zipfile.ZipFile(download(POP, "pop_legales.zip")) as z:
        df = pd.read_csv(z.open("donnees_communes.csv"), sep=";", dtype=str)
    df = pd.DataFrame({"insee": df.COM, "nom": df.Commune, "population": df.PMUN.astype(int)})
    # Paris, Marseille et Lyon sont publiées par arrondissement municipal : on les regroupe.
    plm = df.insee.str.match(r"^(751|132|6938)")
    df.loc[plm, "insee"] = df.loc[plm, "insee"].str[:3].map({"751": "75056", "132": "13055", "693": "69123"})
    df.loc[plm, "nom"] = df.loc[plm, "insee"].map({"75056": "Paris", "13055": "Marseille", "69123": "Lyon"})
    return df.groupby(["insee", "nom"], as_index=False).population.sum()


def revenus() -> pd.DataFrame:
    with zipfile.ZipFile(download(FILOSOFI, "filosofi.zip")) as z:
        df = pd.read_csv(z.open("DS_FILOSOFI_CC_data.csv"), sep=";", dtype={"GEO": str})
    df = df[(df.GEO_OBJECT == "COM") & df.FILOSOFI_MEASURE.isin(FILOSOFI_MEASURES)]
    wide = df.pivot_table(index="GEO", columns="FILOSOFI_MEASURE", values="OBS_VALUE", aggfunc="first")
    return wide.rename(columns=FILOSOFI_MEASURES).rename_axis("insee").reset_index()


def load() -> pd.DataFrame:
    geo = gpd.read_file(download(CONTOURS, "communes_om.geojson")).rename(columns={"code": "insee"})
    geo = geo[geo.geometry.notna() & ~geo.geometry.is_empty]
    pts = geo.geometry.representative_point()
    geo["lat"], geo["lng"] = pts.y, pts.x
    geo["surface_km2"] = geo.to_crs(2154).area / 1e6
    df = (
        pd.DataFrame(geo.drop(columns=["geometry"]).rename(columns={"nom": "nom_geo"}))
        .merge(population(), on="insee", how="left")
        .merge(revenus(), on="insee", how="left")
    )
    # Mayotte n'a pas de populations légales : le nom vient alors des contours
    df["nom"] = df.nom.fillna(df.pop("nom_geo"))
    df["h3"] = [h3.latlng_to_cell(a, b, RES) for a, b in zip(df.lat, df.lng)]
    return df
