// Tests des sols OpenStreetMap (sans réseau).
import { describe, expect, it } from 'vitest'; // outils de test
import { lireOverpass, solsDesCases } from './osmLecture'; // lecture
import { echantillonsDeCase } from './echantillons'; // points de lecture
import { cellDe, centreDe } from '../monde/grille'; // grille mondiale
import { choisirSol, dansPolygone, difficulteCase, distanceLigne, solDeTags } from './sol'; // sols

const origine = { lat: 44.76, lon: -0.64 }; // départ

describe('sols', () => {
  it('classe les étiquettes OSM', () => {
    expect(solDeTags({ landuse: 'forest' })).toBe('foret'); // bois
    expect(solDeTags({ natural: 'water' })).toBe('eau'); // eau
    expect(solDeTags({ building: 'yes' })).toBe('urbain'); // bâtiment
    expect(solDeTags({ landuse: 'vineyard' })).toBe('champ'); // vigne
    expect(solDeTags({ highway: 'path' })).toBeNull(); // pas une surface
  });
  it('géométrie : point dans polygone et distance à une ligne', () => {
    const carre = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]; // un carré
    expect(dansPolygone(5, 5, carre)).toBe(true); // dedans
    expect(dansPolygone(15, 5, carre)).toBe(false); // dehors
    expect(distanceLigne(5, 3, [{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBeCloseTo(3); // à 3 du segment
  });
  it('choisit le sol le plus fréquent, à égalité le plus prioritaire', () => {
    expect(choisirSol(['foret', 'foret', 'champ', null])).toBe('foret'); // majorité
    expect(choisirSol(['champ', 'eau'])).toBe('eau'); // égalité : l'eau gagne
    expect(choisirSol([null, null])).toBeNull(); // rien
  });
  it('la difficulté ajoute le sol et un chemin allège', () => {
    expect(difficulteCase(0, { sol: 'foret', route: false })).toBe(1); // forêt
    expect(difficulteCase(1, { sol: 'marais', route: false })).toBe(3); // pente + marais
    expect(difficulteCase(2, { sol: 'foret', route: true })).toBe(2); // chemin en forêt
    expect(difficulteCase(0, { sol: 'eau', route: true })).toBe(3); // l'eau reste très difficile
    expect(difficulteCase(2, undefined)).toBe(2); // sol inconnu
  });
  it('lit une réponse Overpass et donne le sol des cases', () => {
    const c0 = cellDe(origine); // case de départ
    const ctr = centreDe(c0); // son centre
    const loin = cellDe({ lat: 44.9, lon: -0.64 }); // une case bien plus au nord
    // Une forêt qui couvre largement l'origine (± 0,01°) et un chemin qui passe par le centre de la case.
    const json = { elements: [
      { type: 'way', tags: { landuse: 'forest' }, geometry: [{ lat: 44.75, lon: -0.65 }, { lat: 44.75, lon: -0.63 }, { lat: 44.77, lon: -0.63 }, { lat: 44.77, lon: -0.65 }, { lat: 44.75, lon: -0.65 }] },
      { type: 'way', tags: { highway: 'track' }, geometry: [{ lat: ctr.lat, lon: ctr.lon - 0.005 }, { lat: ctr.lat, lon: ctr.lon + 0.005 }] },
    ] };
    const d = lireOverpass(json, origine); // lecture
    expect(d.surfaces.length).toBe(1); // une surface
    expect(d.chemins.length).toBe(1); // un chemin
    const s = solsDesCases(d, { [c0]: echantillonsDeCase(c0, origine), [loin]: echantillonsDeCase(loin, origine) }); // une case dans la forêt, une très loin
    expect(s[c0]).toEqual({ sol: 'foret', route: true }); // forêt avec chemin
    expect(s[loin].sol).toBeNull(); // hors forêt : rien de renseigné
  });
  it('une réponse absurde ne casse rien', () => {
    expect(lireOverpass(null, origine).surfaces).toEqual([]); // rien
    expect(lireOverpass({ elements: [{ type: 'way', geometry: 'x' }] }, origine).chemins).toEqual([]); // géométrie illisible
  });
});
