// Tests du trajet d'un voyage sur une carte à grille hexagonale.
import { describe, expect, it } from 'vitest';
import { grilleDefaut } from './grilleCarte';
import { HEX_COLONNES, HEX_LIGNES } from '../pj/voyage';
import { ajouterEtape, celluleDuPoint, centreCellule, distanceCellules, itineraireDeFiche, ligneCellules, pasDuTrajet, reseau, trajetDesEtapes, type Disposition } from './trajet';

const grille = (orientation: 'ns' | 'eo') => ({ ...grilleDefaut(), actif: true, orientation, taille: 0.1, dx: 0.3, dy: 0.7 });

describe('trajet sur la carte', () => {
  for (const o of ['ns', 'eo'] as const) {
    it(`le centre d'un hexagone retombe sur lui-même (${o})`, () => {
      const n = reseau(1.5, grille(o));
      for (const k of [{ c: 2, r: 3 }, { c: 5, r: 4 }, { c: 7, r: 1 }]) expect(celluleDuPoint(n, centreCellule(n, k))).toEqual(k);
    });
    it(`les voisins sont à une distance de taille (${o})`, () => {
      const n = reseau(1, grille(o)); const d: Disposition = n.plat ? 'odd-q' : 'odd-r';
      const a = { c: 4, r: 4 }; let voisins = 0;
      for (let dc = -2; dc <= 2; dc++) for (let dr = -2; dr <= 2; dr++) {
        const b = { c: a.c + dc, r: a.r + dr }; const pa = centreCellule(n, a), pb = centreCellule(n, b);
        if (Math.abs(Math.hypot(pa.x - pb.x, pa.y - pb.y) - n.t) < 1e-9) { voisins++; expect(distanceCellules(a, b, d)).toBe(1); }
      }
      expect(voisins).toBe(6);
    });
    it(`une ligne est une chaîne de voisins (${o})`, () => {
      const n = reseau(1, grille(o)); const d: Disposition = n.plat ? 'odd-q' : 'odd-r';
      const l = ligneCellules({ c: 1, r: 1 }, { c: 9, r: 6 }, d);
      expect(l[0]).toEqual({ c: 1, r: 1 }); expect(l[l.length - 1]).toEqual({ c: 9, r: 6 });
      for (let i = 1; i < l.length; i++) expect(distanceCellules(l[i - 1], l[i], d)).toBe(1);
    });
  }
  it('un trajet relie les étapes éloignées et ne répète pas les jonctions', () => {
    const t = trajetDesEtapes([{ c: 0, r: 0 }, { c: 4, r: 0 }, { c: 4, r: 3 }], 'odd-r');
    expect(pasDuTrajet(t)).toBe(distanceCellules({ c: 0, r: 0 }, { c: 4, r: 0 }, 'odd-r') + distanceCellules({ c: 4, r: 0 }, { c: 4, r: 3 }, 'odd-r'));
    expect(new Set(t.map((k) => `${k.c},${k.r}`)).size).toBe(t.length);
  });
  it('la même étape deux fois de suite est ignorée', () => {
    expect(ajouterEtape([{ c: 1, r: 1 }], { c: 1, r: 1 })).toHaveLength(1); expect(ajouterEtape([{ c: 1, r: 1 }], { c: 2, r: 1 })).toHaveLength(2);
  });
  it("l'itinéraire de la fiche reprend la forme du trajet, dans la grille, sans doublon", () => {
    const n = reseau(1, grille('eo')); const t = trajetDesEtapes([{ c: 1, r: 1 }, { c: 6, r: 2 }, { c: 8, r: 6 }], 'odd-r');
    const it = itineraireDeFiche(t.map((k) => centreCellule(n, k)), n.t);
    expect(it.length).toBe(t.length); expect(new Set(it).size).toBe(it.length);
    expect(it.every((i) => i >= 0 && i < HEX_COLONNES * HEX_LIGNES)).toBe(true);
  });
  it('un trajet trop grand est ramené à la fiche', () => {
    const n = reseau(1, { ...grille('eo'), taille: 0.01 }); const t = trajetDesEtapes([{ c: 0, r: 0 }, { c: 90, r: 0 }, { c: 90, r: 80 }], 'odd-r');
    const it = itineraireDeFiche(t.map((k) => centreCellule(n, k)), n.t);
    expect(it.length).toBeGreaterThan(5); expect(it.length).toBeLessThan(t.length); expect(it.every((i) => i >= 0 && i < HEX_COLONNES * HEX_LIGNES)).toBe(true);
  });
  it('rien à tracer : itinéraire vide', () => { expect(itineraireDeFiche([], 0.1)).toEqual([]); });
});
