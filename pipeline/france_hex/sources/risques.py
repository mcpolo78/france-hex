"""Risques naturels et technologiques par commune.

Source : Géorisques (BRGM / ministère de la Transition écologique), base GASPAR, API publique.
https://www.georisques.gouv.fr/doc-api
- /gaspar/risques : risques recensés dans la commune
- /gaspar/catnat : arrêtés de catastrophe naturelle
"""
import json
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

from ..http import RAW, get

# l API accepte au plus 20 codes INSEE par appel
API = "https://www.georisques.gouv.fr/api/v1/gaspar/{ep}?code_insee={codes}&page_size=1000&page={page}"
# risques de premier niveau retenus comme couches binaires
RISQUES = {"11": "inondation", "117": "submersion_marine", "12": "mouvement_terrain", "16": "feu_foret",
           "21": "industriel", "22": "nucleaire", "23": "rupture_barrage"}


def _fetch(ep: str, codes: list[str], batch: int) -> list[dict]:
    """Télécharge par lots de communes ; le cache retient les codes déjà traités."""
    cache = RAW / f"georisques_{ep}.jsonl"
    done: set[str] = set()
    rows_all: list[dict] = []
    if cache.exists():
        for line in cache.read_text().splitlines():
            d = json.loads(line)
            done.update(d.get("codes", []))
            rows_all += d["rows"]
    todo = [c for c in codes if c not in done]

    def one(chunk: list[str]) -> tuple[list[str], list[dict]]:
        page, rows = 1, []
        while True:
            d = get(API.format(ep=ep, codes=",".join(chunk), page=page)).json()
            rows += d["data"] or []
            if page >= d["total_pages"]:
                return chunk, rows
            page += 1

    chunks = [todo[i:i + batch] for i in range(0, len(todo), batch)]
    with cache.open("a") as f, ThreadPoolExecutor(4) as pool:
        for chunk, rows in pool.map(one, chunks):
            f.write(json.dumps({"codes": chunk, "rows": rows}) + "\n")
            f.flush()
            rows_all += rows
    return rows_all


def load(codes: list[str]) -> pd.DataFrame:
    codes = sorted(set(codes))
    rq = []
    for r in _fetch("risques", codes, 20):
        nums = {x["num_risque"] for x in r.get("risques_detail", [])}
        rq.append({"insee": r["code_insee"], "nb_risques": len({n[:2] for n in nums}),
                   **{f"risque_{v}": int(k in nums) for k, v in RISQUES.items()}})
    df = pd.DataFrame(rq).drop_duplicates("insee")
    cat = pd.DataFrame(_fetch("catnat", codes, 20))
    nb = cat.drop_duplicates(["code_insee", "code_national_catnat"]).groupby("code_insee").size()
    df = df.merge(nb.rename("nb_catnat").rename_axis("insee").reset_index(), on="insee", how="outer")
    return df
