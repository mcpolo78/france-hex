"""Grille H3 couvrant la France métropolitaine, avec le département de chaque case."""
import geopandas as gpd
import h3
import pandas as pd

from .http import download

RES = 6
DEPTS_URL = "https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-avec-outre-mer.geojson"
DOM = ["971", "972", "973", "974", "976"]


def dep_of(insee: "pd.Series") -> "pd.Series":
    """Code département d'un code commune (3 caractères pour les DOM)."""
    return insee.str[:2].where(~insee.str.startswith("97"), insee.str[:3])


def departements() -> gpd.GeoDataFrame:
    return gpd.read_file(download(DEPTS_URL, "departements_om.geojson"))[["code", "nom", "geometry"]]


def build() -> pd.DataFrame:
    rows = []
    for d in departements().itertuples():
        cells = h3.geo_to_cells(d.geometry.__geo_interface__, RES)
        rows += [(c, d.code) for c in cells]
    df = pd.DataFrame(rows, columns=["h3", "dep"]).drop_duplicates("h3")
    lat_lng = df.h3.map(h3.cell_to_latlng)
    df["lat"] = [p[0] for p in lat_lng]
    df["lng"] = [p[1] for p in lat_lng]
    return df
