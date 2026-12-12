// Convertit les cartes historiques (aourednik/historical-basemaps, GeoJSON) en TopoJSON léger pour l'app.
// Usage : node scripts/histoire-convertir.mjs <dossier geojson> <dossier de sortie>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'; // fichiers
import { join } from 'node:path'; // chemins
import { topology } from 'topojson-server'; // GeoJSON → TopoJSON
import { presimplify, simplify, quantile } from 'topojson-simplify'; // simplification
import { quantize } from 'topojson-client'; // arrondi des coordonnées

const [entree, sortie] = process.argv.slice(2); // dossiers
const annees = []; // années converties
for (const f of readdirSync(entree)) {
  const m = /^world_(bc)?(\d+)\.geojson$/.exec(f); // world_1492.geojson ou world_bc300.geojson
  if (!m) continue; // ignore places.geojson et autres
  const annee = (m[1] ? -1 : 1) * Number(m[2]); // année négative avant J.-C.
  const brut = JSON.parse(readFileSync(join(entree, f), 'utf8')); // fichier d'origine
  const features = brut.features.filter((x) => x.geometry && x.properties.NAME).map((x) => ({ type: 'Feature', properties: { n: x.properties.NAME ?? '' }, geometry: x.geometry })); // garde le nom seulement ; les territoires sans nom sont ignorés
  let topo = topology({ pays: { type: 'FeatureCollection', features } }, 1e5); // fusionne les arcs communs
  topo = presimplify(topo); // poids des points
  topo = simplify(topo, quantile(topo, 0.35)); // retire les 35 % de points les moins utiles
  topo = quantize(topo, 1e4); // coordonnées arrondies
  writeFileSync(join(sortie, `monde_${annee}.json`), JSON.stringify(topo)); // écrit
  annees.push(annee);
}
annees.sort((a, b) => a - b); // ordre chronologique
writeFileSync(join(sortie, 'index.json'), JSON.stringify(annees)); // liste des années disponibles
console.log(annees.length, 'cartes');
