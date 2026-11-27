"""Téléchargements HTTP avec reprise (certains serveurs publics coupent souvent la connexion)."""
import time
from pathlib import Path

import requests

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
RAW.mkdir(parents=True, exist_ok=True)


def get(url: str, tries: int = 8, timeout: int = 60, allow_404: bool = False, **kw) -> requests.Response:
    last = None
    for i in range(tries):
        try:
            r = requests.get(url, timeout=timeout, **kw)
            if allow_404 and r.status_code == 404:
                return r
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            last = e
            time.sleep(min(2 ** i, 20))
    raise RuntimeError(f"échec après {tries} essais : {url}") from last


def download(url: str, name: str) -> Path:
    """Télécharge une seule fois dans data/raw/ (cache)."""
    p = RAW / name
    if not p.exists():
        p.write_bytes(get(url, timeout=300).content)
    return p
