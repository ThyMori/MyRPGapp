// Réduit les villes de Natural Earth (lieux habités, domaine public) à une liste compacte pour le globe.
// Usage : node scripts/villes-convertir.mjs <ne_10m_populated_places.geojson> <fichier de sortie .json>
import { readFileSync, writeFileSync } from 'node:fs'; // fichiers

const [entree, sortie] = process.argv.slice(2); // fichier et sortie
const brut = JSON.parse(readFileSync(entree, 'utf8')); // toutes les villes
const villes = []; // résultat : [lon, lat, nom, population en milliers, capitale (1) ou non (0)]
for (const f of brut.features) {
  const p = f.properties; // propriétés
  const pop = p.POP_MAX || 0; // population (agglomération)
  const capitale = String(p.FEATURECLA).includes('capital') ? 1 : 0; // capitale de pays ?
  if (pop < 100000 && !capitale) continue; // on garde les villes d'au moins 100 000 habitants et les capitales
  const [lon, lat] = f.geometry.coordinates; // position
  villes.push([Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000, p.NAME_FR || p.NAME, Math.round(pop / 1000), capitale]); // ligne compacte
}
villes.sort((a, b) => b[3] - a[3]); // les plus peuplées d'abord
writeFileSync(sortie, JSON.stringify(villes)); // écrit
console.log(villes.length, 'villes');
