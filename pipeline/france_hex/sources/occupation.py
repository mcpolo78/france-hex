"""Occupation du sol par case : part artificialisée, agricole, forêt, milieux naturels, zones humides, eau.

Source : CORINE Land Cover 2018 (Copernicus / SDES), diffusé en tuiles par la Géoplateforme IGN
(couches LANDCOVER.CLC18_FR et LANDCOVER.CLC18_DOM), Licence Ouverte.
https://www.statistiques.developpement-durable.gouv.fr/corine-land-cover-0

Méthode : on télécharge les tuiles colorées au niveau de zoom 9 (pixel d'environ 200 m), on lit la
couleur aux 49 centres des sous-cases H3 de résolution 8 de chaque case, et on la ramène à sa
classe CLC grâce à la palette officielle.
"""
import io
import math
from concurrent.futures import ThreadPoolExecutor

import h3
import numpy as np
import pandas as pd
from PIL import Image

from ..http import RAW, get

ZOOM = 9
STYLES = {"FR": "CORINE Land Cover - France métropolitaine", "DOM": "CORINE Land Cover - DOM"}
URL = ("https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=LANDCOVER.CLC18_{zone}"
       "&STYLE={style}&TILEMATRIXSET=PM_0_16&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/png")

# palette officielle CLC (niveau 3) -> grande classe
PALETTE = {
    "artificialise": ["e6004d", "ff0000", "cc4df2", "cc0000", "e6cccc", "e6cce6", "a600cc", "a64d00",
                      "ff4dff", "ffa6ff", "ffe6ff"],
    "agricole": ["ffffa8", "ffff00", "e6e600", "e68000", "f2a64d", "e6a600", "e6e64d", "ffe6a6", "ffe64d",
                 "e6cc4d", "f2cca6"],
    "foret": ["80ff00", "00a600", "4dff00"],
    "naturel": ["ccf24d", "a6ff80", "a6e64d", "a6f200", "e6e6e6", "cccccc", "ccffcc", "000000", "a6e6cc"],
    "humide": ["a6a6ff", "4d4dff", "ccccff", "e6e6ff", "a6a6e6"],
    "eau": ["00ccf2", "80f2e6", "00ffa6", "a6ffe6", "e6f2ff"],
}
CLASSES = list(PALETTE)
_COLORS = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for c in CLASSES for h in PALETTE[c]], dtype=float)
_CLASS_OF = np.array([k for k, c in enumerate(CLASSES) for _ in PALETTE[c]])


def _tile_xy(lat, lng, z):
    n = 2 ** z
    x = (lng + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def _tile(zone: str, x: int, y: int) -> np.ndarray:
    p = RAW / "clc" / zone / str(ZOOM) / f"{x}_{y}.png"
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        r = get(URL.format(zone=zone, style=STYLES[zone], z=ZOOM, x=x, y=y), allow_404=True)
        # 404 « No data found » : tuile entièrement en mer, on garde une tuile transparente
        p.write_bytes(r.content if r.status_code == 200 else b"")
    if p.stat().st_size == 0:
        return np.zeros((256, 256, 4), dtype=np.uint8)
    return np.asarray(Image.open(io.BytesIO(p.read_bytes())).convert("RGBA"))


def load(cells: list[str], zone: str = "FR") -> pd.DataFrame:
    pts = [(c, *h3.cell_to_latlng(s)) for c in cells for s in h3.cell_to_children(c, 8)]
    xy = [_tile_xy(lat, lng, ZOOM) for _, lat, lng in pts]
    keys = sorted({(int(x), int(y)) for x, y in xy})
    with ThreadPoolExecutor(4) as pool:
        tiles = dict(zip(keys, pool.map(lambda k: _tile(zone, *k), keys)))
    rgba = np.array([tiles[(int(x), int(y))][min(int((y % 1) * 256), 255), min(int((x % 1) * 256), 255)]
                     for x, y in xy], dtype=float)
    d = ((rgba[:, None, :3] - _COLORS[None, :, :]) ** 2).sum(axis=2)
    cls = _CLASS_OF[d.argmin(axis=1)].astype(float)
    cls[(rgba[:, 3] < 128) | (d.min(axis=1) > 30 ** 2)] = np.nan  # transparent ou couleur inconnue
    df = pd.DataFrame({"h3": [p[0] for p in pts], "cls": cls})
    known = df.dropna()
    share = pd.crosstab(known.h3, known.cls, normalize="index").mul(100)
    share.columns = [f"sol_{CLASSES[int(k)]}" for k in share.columns]
    for c in CLASSES:
        share[f"sol_{c}"] = share.get(f"sol_{c}", 0.0)
    return share[[f"sol_{c}" for c in CLASSES]].reset_index()
