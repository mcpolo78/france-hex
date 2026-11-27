# France Hex

Carte de la France métropolitaine en grille hexagonale (H3, résolution 6, ~36 km² par case),
construite uniquement à partir de données publiques.

## Pipeline de données

```bash
cd pipeline
uv run python -m france_hex.build
```

Les téléchargements sont mis en cache dans `data/raw/` (ignoré par git). Les sorties légères
servies au site sont dans `data/out/` :

- `cells.parquet` : une ligne par case H3 (département, centre, indicateurs)
- `departements.parquet` : les mêmes indicateurs par département
- `manifest.json` : liste des couches, unités et liens vers les sources

## Sources intégrées

| Couche | Source |
| --- | --- |
| Contours des communes | france-geojson (dérivé d'IGN Admin Express) |
| Population | INSEE, populations légales 2022 |
| Niveau de vie médian, taux de pauvreté | INSEE, Filosofi 2021 |
| Puissance électrique installée par filière | ODRE, registre national au 31/12/2024 |
| Altitude moyenne, maximale, dénivelé | IGN, service altimétrique de la Géoplateforme (RGE ALTI) |
| Risques recensés et arrêtés de catastrophe naturelle | Géorisques, base GASPAR (API) |
| Équipements (santé, enseignement, gares, aéroports, commerces, sport, culture, ski) | INSEE, BPE 2025 |

La liste complète des 38 couches, avec unités et liens, est dans `data/out/manifest.json`.

## Limites connues

- Les contours de communes datent d'avant certaines fusions : environ 1 % des communes du fichier
  n'ont pas de population associée, et 1,7 % de la puissance électrique n'est pas rattachée.
- Chaque commune est rattachée à une seule case (celle de son point intérieur).
- Les valeurs Filosofi agrégées sont des moyennes de médianes pondérées par la population.
- Le relief est échantillonné en 7 points par case : c'est un ordre de grandeur, pas un MNT.
- L'API Géorisques accepte 20 communes par appel : le premier téléchargement prend environ 30 minutes
  (mis en cache ensuite). L'API Géo et data.gouv.fr coupent souvent la connexion depuis certains
  réseaux, d'où le recours aux fichiers INSEE et au miroir france-geojson.
- L'occupation du sol (Corine Land Cover) n'est pas encore intégrée.
