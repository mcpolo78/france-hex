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
    cache = RAW / f"georisques_{ep}.jsonl"
    done = set()
    if cache.exists():
        for line in cache.read_text().splitlines():
            done.add(json.loads(line)["_batch"])
    def one(i: int) -> tuple[int, list[dict]]:
        chunk, page, rows = codes[i:i + batch], 1, []
        while True:
            d = get(API.format(ep=ep, codes=",".join(chunk), page=page)).json()
            rows += d["data"] or []
            if page >= d["total_pages"]:
                return i, rows
            page += 1

    todo = [i for i in range(0, len(codes), batch) if i not in done]
    with cache.open("a") as f, ThreadPoolExecutor(4) as pool:
        for i, rows in pool.map(one, todo):
            f.write(json.dumps({"_batch": i, "rows": rows}) + "\n")
            f.flush()
    out = []
    for line in cache.read_text().splitlines():
        out += json.loads(line)["rows"]
    return out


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
