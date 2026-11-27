"""Puissance électrique installée par commune et par filière.

Source : ODRE (RTE, Enedis et autres gestionnaires), registre national des installations de
production et de stockage d'électricité au 31/12/2024, Licence Ouverte.
https://odre.opendatasoft.com/explore/dataset/registre-national-installation-production-stockage-electricite-agrege-311224/
"""
import pandas as pd

from ..http import download

DATASET = "registre-national-installation-production-stockage-electricite-agrege-311224"
URL = (f"https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/{DATASET}/exports/csv"
       "?select=codeinseecommune,codeinseecommuneimplantation,filiere,puismaxinstallee&delimiter=%3B")
FILIERES = {"Nucléaire": "nucleaire", "Hydraulique": "hydraulique", "Eolien": "eolien", "Solaire": "solaire",
            "Thermique non renouvelable": "thermique", "Bioénergies": "bioenergies"}
RENOUV = ["hydraulique", "eolien", "solaire", "bioenergies"]


def load() -> pd.DataFrame:
    """Une ligne par commune : MW installés par filière, total et part renouvelable."""
    df = pd.read_csv(download(URL, "energie.csv"), sep=";", dtype=str, encoding="utf-8-sig")
    df["insee"] = df.codeinseecommuneimplantation.fillna(df.codeinseecommune).fillna("")
    # arrondissements de Paris, Marseille et Lyon ramenés à la commune
    plm = df.insee.str.match(r"^(751|132|6938)")
    df.loc[plm, "insee"] = df.loc[plm, "insee"].str[:3].map({"751": "75056", "132": "13055", "693": "69123"})
    df["mw"] = pd.to_numeric(df.puismaxinstallee, errors="coerce").fillna(0) / 1000
    df = df[df.filiere.isin(FILIERES)]
    wide = df.pivot_table(index="insee", columns="filiere", values="mw", aggfunc="sum", fill_value=0)
    wide = wide.rename(columns=FILIERES).reindex(columns=list(FILIERES.values()), fill_value=0)
    wide = wide.add_prefix("mw_")
    wide["mw_total"] = wide.sum(axis=1)
    return wide.reset_index()
