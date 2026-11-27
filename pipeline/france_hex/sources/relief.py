"""Altitude par case H3 : moyenne, maximum et dénivelé sur 7 points (centre + 6 sommets).

Source : IGN, service de calcul altimétrique de la Géoplateforme (RGE ALTI), Licence Ouverte.
https://geoservices.ign.fr/documentation/services/services-geoplateforme/altimetrie
"""
import json
from concurrent.futures import ThreadPoolExecutor

import h3
import numpy as np
import pandas as pd

from ..http import RAW, get

API = "https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon={lon}&lat={lat}&resource=ign_rge_alti_wld&zonly=true"
BATCH = 150


def _points(c: str) -> list[tuple[float, float]]:
    lat, lng = h3.cell_to_latlng(c)
    # centre + sommets ramenés à mi-chemin du centre pour rester dans la case
    return [(lat, lng)] + [((lat + a) / 2, (lng + b) / 2) for a, b in h3.cell_to_boundary(c)]


def load(cells: list[str]) -> pd.DataFrame:
    """Altitudes par case ; le cache (une ligne par case) évite de redemander les cases connues."""
    cache = RAW / "relief_cells.parquet"
    known = pd.read_parquet(cache) if cache.exists() else pd.DataFrame(columns=["h3", "z"])
    have = set(known.h3)
    todo = [c for c in dict.fromkeys(cells) if c not in have]
    per = 7
    step = BATCH // per  # cases par appel

    def one(chunk: list[str]) -> pd.DataFrame:
        pts = [p for c in chunk for p in _points(c)]
        z = get(API.format(lon="|".join(f"{p[1]:.5f}" for p in pts),
                           lat="|".join(f"{p[0]:.5f}" for p in pts))).json()["elevations"]
        return pd.DataFrame({"h3": chunk, "z": [z[i * per:(i + 1) * per] for i in range(len(chunk))]})

    chunks = [todo[i:i + step] for i in range(0, len(todo), step)]
    if chunks:
        with ThreadPoolExecutor(4) as pool:
            new = list(pool.map(one, chunks))
        known = pd.concat([known, *new], ignore_index=True)
        known.to_parquet(cache, index=False)
    df = known[known.h3.isin(set(cells))].explode("z")
    df["z"] = df.z.astype(float)
    df.loc[df.z < -1000, "z"] = np.nan  # -99999 : hors couverture (mer)
    g = df.groupby("h3").z
    return pd.DataFrame({"altitude_moy": g.mean(), "altitude_max": g.max(),
                         "denivele": g.max() - g.min()}).reset_index()
