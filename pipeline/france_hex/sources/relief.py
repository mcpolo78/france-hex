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


def load(cells: list[str]) -> pd.DataFrame:
    pts = []
    for c in cells:
        lat, lng = h3.cell_to_latlng(c)
        # sommets ramenés à mi-chemin du centre pour rester dans la case
        pts.append((c, lat, lng))
        pts += [(c, (lat + a) / 2, (lng + b) / 2) for a, b in h3.cell_to_boundary(c)]
    cache = RAW / "relief.jsonl"
    done = {}
    if cache.exists():
        for line in cache.read_text().splitlines():
            d = json.loads(line)
            done[d["i"]] = d["z"]
    def one(i: int) -> tuple[int, list[float]]:
        chunk = pts[i:i + BATCH]
        return i, get(API.format(lon="|".join(f"{p[2]:.5f}" for p in chunk),
                                 lat="|".join(f"{p[1]:.5f}" for p in chunk))).json()["elevations"]

    todo = [i for i in range(0, len(pts), BATCH) if len(done.get(i, [])) != len(pts[i:i + BATCH])]
    with cache.open("a") as f, ThreadPoolExecutor(4) as pool:
        for i, z in pool.map(one, todo):
            done[i] = z
            f.write(json.dumps({"i": i, "z": z}) + "\n")
            f.flush()
    z = np.concatenate([done[i] for i in sorted(done)])
    df = pd.DataFrame({"h3": [p[0] for p in pts], "z": z})
    df.loc[df.z < -1000, "z"] = np.nan  # -99999 : hors couverture (mer)
    g = df.groupby("h3").z
    return pd.DataFrame({"altitude_moy": g.mean(), "altitude_max": g.max(),
                         "denivele": g.max() - g.min()}).reset_index()
