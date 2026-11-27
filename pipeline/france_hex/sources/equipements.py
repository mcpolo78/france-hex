"""Équipements géolocalisés : santé, enseignement, transports, commerces, sport, culture.

Source : INSEE, Base permanente des équipements (BPE) 2025, fichier détail géolocalisé.
https://www.insee.fr/fr/statistiques/8217525
"""
import duckdb
import h3
import pandas as pd

from ..grid import RES
from ..http import download

URL = "https://www.insee.fr/fr/statistiques/fichier/8217525/BPE25.parquet"

# id de couche -> (libellé, condition SQL sur TYPEQU)
CATEGORIES = {
    "eq_total": ("Équipements et services (tous)", "TRUE"),
    "eq_generalistes": ("Médecins généralistes", "TYPEQU = 'D265'"),
    "eq_hopitaux": ("Établissements de soins de courte durée", "TYPEQU = 'D101'"),
    "eq_urgences": ("Services d'urgences", "TYPEQU = 'D106'"),
    "eq_lycees": ("Lycées", "TYPEQU IN ('C301', 'C302', 'C303')"),
    "eq_sup": ("Enseignement supérieur", "TYPEQU LIKE 'C5%'"),
    "eq_gares": ("Gares de voyageurs", "TYPEQU IN ('E107', 'E108', 'E109')"),
    "eq_gares_nationales": ("Gares d'intérêt national", "TYPEQU = 'E107'"),
    "eq_aeroports": ("Aéroports", "TYPEQU = 'E102'"),
    "eq_alimentaire": ("Commerces alimentaires", "TYPEQU LIKE 'B1%' OR TYPEQU LIKE 'B2%'"),
    "eq_sport": ("Équipements sportifs", "TYPEQU LIKE 'F1%'"),
    "eq_culture": ("Équipements culturels", "TYPEQU LIKE 'F3%'"),
    "eq_ski": ("Domaines skiables", "TYPEQU = 'F105'"),
}


def load() -> pd.DataFrame:
    """Une ligne par case H3 avec le nombre d'équipements par catégorie."""
    path = download(URL, "bpe.parquet")
    flags = ", ".join(f"({cond})::INT AS {k}" for k, (_, cond) in CATEGORIES.items())
    df = duckdb.sql(f"""
        SELECT TRY_CAST(LATITUDE AS DOUBLE) AS lat, TRY_CAST(LONGITUDE AS DOUBLE) AS lng, {flags}
        FROM '{path}'
        WHERE DEP NOT LIKE '97%' AND TRY_CAST(LATITUDE AS DOUBLE) IS NOT NULL
    """).df()
    df["h3"] = [h3.latlng_to_cell(a, b, RES) for a, b in zip(df.lat, df.lng)]
    return df.groupby("h3")[list(CATEGORIES)].sum().reset_index()
