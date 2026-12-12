// Découpe les localités du monde (GeoNames, via le paquet npm all-the-cities, au moins 1000 habitants) en petits fichiers par carré de 5°.
// Usage : node scripts/localites-convertir.mjs <dossier du paquet all-the-cities, avec ses dépendances> <dossier de sortie>
import { createRequire } from 'node:module'; // chargement du paquet
import { mkdirSync, writeFileSync } from 'node:fs'; // fichiers
import { join, resolve } from 'node:path'; // chemins

const [paquet, sortie] = process.argv.slice(2); // dossiers
const require = createRequire(join(resolve(paquet), 'index.js')); // résout pbf depuis le dossier du paquet
const villes = require(join(resolve(paquet), 'index.js')); // toutes les localités
mkdirSync(sortie, { recursive: true }); // crée le dossier
const carres = new Map(); // « ix_iy » → localités
for (const c of villes) {
  const [lon, lat] = c.loc.coordinates; // position
  const cle = `${Math.floor((lon + 180) / 5)}_${Math.floor((lat + 90) / 5)}`; // carré de 5° ; ix de 0 à 71, iy de 0 à 35
  if (!carres.has(cle)) carres.set(cle, []); // nouveau carré
  carres.get(cle).push([Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000, c.name, c.population, c.featureCode === 'PPLC' ? 1 : 0]); // lon, lat, nom, habitants, capitale
}
let octets = 0; // taille totale
for (const [cle, liste] of carres) {
  liste.sort((a, b) => b[3] - a[3]); // les plus peuplées d'abord
  const texte = JSON.stringify(liste); // fichier du carré
  octets += texte.length; // cumul
  writeFileSync(join(sortie, `${cle}.json`), texte); // écrit
}
console.log(villes.length, 'localités,', carres.size, 'carrés,', Math.round(octets / 1024), 'Ko');
