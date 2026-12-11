// Tests des rivières, bâtiments et reliefs.
import { describe, expect, it } from 'vitest'; // outils de test
import { lisser, typeRelief } from './decor3d'; // module testé
import { alleger, empreinte, habitatDesCases, lireDetails } from './osmLecture'; // lecture
import { cellDe } from '../monde/grille'; // grille mondiale

describe('décor 3D', () => {
  it('lisser garde les extrémités et ajoute des points', () => {
    const l = lisser([0, 0, 10, 0, 10, 10], 1); // un coude
    expect(l.slice(0, 2)).toEqual([0, 0]); // départ conservé
    expect(l.slice(-2)).toEqual([10, 10]); // arrivée conservée
    expect(l.length).toBeGreaterThan(6); // plus de points
  });
  it('classe le relief', () => {
    expect(typeRelief(30, 2)).toBe('plat'); // plaine
    expect(typeRelief(200, 20)).toBe('colline'); // bosse
    expect(typeRelief(600, 60)).toBe('montagne'); // forte pente
    expect(typeRelief(1500, 0)).toBe('montagne'); // haute altitude
  });
  it('allège une ligne et mesure un bâtiment', () => {
    const l = alleger([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }, { x: 15, y: 0 }, { x: 16, y: 0 }], 10); // points serrés
    expect(l.length).toBe(3); // 0, 15, 16
    const e = empreinte([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 0 }]); // rectangle 20 × 10
    expect(Math.round(e.l)).toBe(20); // longueur
    expect(Math.round(e.w)).toBe(10); // largeur
  });
  it('lit rivières et bâtiments d\'une réponse', () => {
    const o = { lat: 44.76, lon: -0.64 }; // origine
    const d = lireDetails({ elements: [
      { type: 'way', id: 1, tags: { waterway: 'river' }, geometry: [{ lat: 44.76, lon: -0.64 }, { lat: 44.761, lon: -0.639 }, { lat: 44.762, lon: -0.64 }] },
      { type: 'way', id: 2, tags: { building: 'yes' }, geometry: [{ lat: 44.7600, lon: -0.6400 }, { lat: 44.7600, lon: -0.6398 }, { lat: 44.7601, lon: -0.6398 }, { lat: 44.7601, lon: -0.6400 }, { lat: 44.7600, lon: -0.6400 }] },
    ] }, o); // lecture
    expect(d.rivieres.length).toBe(1); // une rivière
    expect(d.batiments.length).toBe(1); // un bâtiment
    expect(lireDetails(null, o)).toEqual({ rivieres: [], routes: [], batiments: [] }); // réponse absurde
  });
  it('ne garde que les routes qui comptent et regroupe les bâtiments par case', () => {
    const o = { lat: 44.76, lon: -0.64 }; // origine
    const ligne = [{ lat: 44.76, lon: -0.64 }, { lat: 44.761, lon: -0.639 }, { lat: 44.762, lon: -0.64 }]; // un tracé
    const d = lireDetails({ elements: [
      { type: 'way', id: 10, tags: { highway: 'primary' }, geometry: ligne },
      { type: 'way', id: 11, tags: { highway: 'track' }, geometry: ligne },
      { type: 'way', id: 12, tags: { highway: 'residential' }, geometry: ligne },
      { type: 'way', id: 13, tags: { highway: 'footway' }, geometry: ligne },
    ] }, o); // lecture
    expect(d.routes.map((r) => r.id)).toEqual([10, 11]); // ni rues ni sentiers
    expect(d.routes[1].piste).toBe(true); // la piste est signalée
    const c0 = cellDe(o); // case de départ
    const bats: [number, number, number, number, number, number][] = [[1, 0, 0, 8, 10, 0], [2, 10, 10, 8, 10, 0], [3, 20, 0, 8, 10, 0]]; // trois maisons proches de l'origine
    const h = habitatDesCases(bats, o, new Set([c0])); // regroupées par case
    expect(h.length).toBe(1); // une seule case
    expect(h[0][0]).toBe(c0); // la bonne
    expect(h[0][1]).toBe(3); // trois bâtiments
    expect(habitatDesCases(bats, o, new Set())).toEqual([]); // case non demandée : rien
  });
});
