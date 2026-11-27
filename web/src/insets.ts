import { MapView } from "@deck.gl/core";

// Encarts des départements d'outre-mer, dessinés en bas à gauche de la carte principale.
export const INSET_SIZE = typeof window !== "undefined" && window.innerWidth < 640 ? 64 : 112;
const GAP = 8;
// sur mobile, le panneau replié occupe le bas de l'écran
const BOTTOM = typeof window !== "undefined" && window.innerWidth < 640 ? 60 : 16;

export const INSETS = [
  { id: "971", nom: "Guadeloupe", latitude: 16.2, longitude: -61.4, zoom: 6.1 },
  { id: "972", nom: "Martinique", latitude: 14.64, longitude: -61.02, zoom: 6.9 },
  { id: "973", nom: "Guyane", latitude: 4.0, longitude: -53.1, zoom: 4.2 },
  { id: "974", nom: "La Réunion", latitude: -21.12, longitude: 55.53, zoom: 6.9 },
  { id: "976", nom: "Mayotte", latitude: -12.82, longitude: 45.15, zoom: 7.4 },
];

export function insetLayout(height: number, show: boolean) {
  const s = INSET_SIZE;
  const zoomAdj = Math.log2(s / 112);
  return INSETS.map((d, i) => ({
    ...d,
    x: 16 + i * (s + GAP),
    y: height - BOTTOM - s,
    size: s,
    view: new MapView({
      id: `dom-${d.id}`, x: show ? 16 + i * (s + GAP) : -9999, y: height - BOTTOM - s, width: s, height: s,
      controller: false,
      // vue figée : le centre et le zoom sont portés par la vue elle-même
      viewState: { latitude: d.latitude, longitude: d.longitude, zoom: d.zoom + zoomAdj, pitch: 0, bearing: 0 },
    }),
  }));
}
