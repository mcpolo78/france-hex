# France Hex : site

Carte « plateau de jeu » de la France en hexagones H3, sans fond de carte.

```bash
npm install
npm run dev      # copie ../data/out dans public/data puis lance Vite
npm run build    # site statique dans dist/
```

- `src/data.ts` : lecture des Parquet dans le navigateur (hyparquet) et du manifest
- `src/color.ts` : classes par quantiles sur une rampe bleue, lentille « Terrain »
- `src/App.tsx` : carte deck.gl (H3HexagonLayer + contours des départements), lentilles, légende, fiche au clic, vue 3D
