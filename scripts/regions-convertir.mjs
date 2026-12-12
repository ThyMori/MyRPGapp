// Découpe les régions (Natural Earth, admin-1, domaine public) en un TopoJSON léger par pays.
// Usage : node scripts/regions-convertir.mjs <ne_10m_admin_1_states_provinces.geojson> <dossier de sortie>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; // fichiers
import { join } from 'node:path'; // chemins
import { topology } from 'topojson-server'; // GeoJSON → TopoJSON
import { quantize } from 'topojson-client'; // arrondi des coordonnées
import { presimplify, simplify, quantile } from 'topojson-simplify'; // simplification

const [entree, sortie] = process.argv.slice(2); // fichier et dossier
mkdirSync(sortie, { recursive: true }); // crée le dossier
const brut = JSON.parse(readFileSync(entree, 'utf8')); // toutes les régions du monde
const parPays = new Map(); // code pays à 2 lettres → régions
for (const f of brut.features) {
  const code = f.properties.iso_a2; // pays de la région
  if (!code || code === '-99' || !f.geometry) continue; // sans pays connu : ignorée
  const n = f.properties.name_fr || f.properties.name || ''; // nom français si connu
  if (!parPays.has(code)) parPays.set(code, []); // nouveau pays
  parPays.get(code).push({ type: 'Feature', properties: { n }, geometry: f.geometry }); // garde le nom seulement
}
let octets = 0; // taille totale
for (const [code, features] of parPays) {
  let topo = topology({ regions: { type: 'FeatureCollection', features } }); // arcs partagés
  topo = presimplify(topo); // poids des points
  topo = simplify(topo, quantile(topo, 0.5)); // retire les 50 % de points les moins utiles
  topo = quantize(topo, 2e4); // coordonnées arrondies (20000 pas par axe)
  const texte = JSON.stringify(topo); // fichier
  octets += texte.length; // cumul
  writeFileSync(join(sortie, `${code}.json`), texte); // un fichier par pays
}
writeFileSync(join(sortie, 'index.json'), JSON.stringify([...parPays.keys()].sort())); // pays disponibles
console.log(parPays.size, 'pays,', Math.round(octets / 1024), 'Ko');
