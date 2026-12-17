// Tests des formes de dés : chaque face a une valeur, les lectures sont cohérentes avec la table.
import { describe, expect, it } from 'vitest'; // outils de test
import type { Forme } from '../table/des'; // formes
import { FORMES, gravure, indiceFace, valeurCherchee } from './formes'; // fonctions testées
import { desPhysiques, faceEcrite, tirerUn } from '../table/des'; // dés de la table

describe('formes 3D', () => {
  it('donne à chaque face une valeur, sans doublon (sauf le d2)', () => {
    const nb: Record<string, number> = { d2: 6, d4: 4, d6: 6, d6s: 6, d8: 8, d10: 10, dizaines: 10, unites: 10, d12: 12, d12a: 12, d20: 20 };
    for (const [nom, f] of Object.entries(FORMES)) {
      const faces = f.faces(), v = f.valeurs(faces);
      expect(faces.length, nom).toBe(nb[nom]); expect(v.length, nom).toBe(nb[nom]);
      if (nom !== 'd2') expect(new Set(v).size, nom).toBe(nb[nom]);
    }
  });
  it('trouve une face pour chaque résultat possible de la table', () => {
    const rng = (): number => Math.random();
    for (const t of ['d4', 'd6', 'd6s', 'd8', 'd10', 'd12', 'd12a', 'd20', 'd100', 'd2'] as const) {
      for (let k = 0; k < 40; k++) for (const p of desPhysiques([tirerUn(t, rng)])) {
        const f = FORMES[p.forme as Forme], v = f.valeurs(f.faces());
        expect(v, `${t}`).toContain(valeurCherchee(p.forme, p.face));
        expect(indiceFace(p.forme, v, p.face)).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('grave la même chose que le dessin 2D', () => {
    for (const forme of ['d6s', 'd12a', 'unites', 'dizaines', 'd10'] as const) {
      for (let face = 0; face <= 12; face++) {
        const e = faceEcrite({ forme, face }), g = gravure(forme, valeurCherchee(forme, face));
        if ('texte' in e) expect(g.texte).toBe(e.texte);
      }
    }
    expect(gravure('d12a', 11).glyphe).toBe('eye'); expect(gravure('d12a', 12).glyphe).toBe('gandalf');
    expect(gravure('d6s', 6).petiteRune).toBe(true);
  });
  it("les faces opposées du d12 Anneau font 11 sauf l'Œil et Gandalf", () => {
    const f = FORMES.d12a, faces = f.faces(), v = f.valeurs(faces);
    for (let i = 0; i < 12; i++) { const j = faces.findIndex((x, k) => k !== i && x.normal.dot(faces[i].normal) < -0.999); if (v[i] < 11) expect(v[i] + v[j]).toBe(11); }
  });
});
