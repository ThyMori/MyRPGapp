// Tests des pages du classeur posées sur la table.
import { describe, expect, it } from 'vitest';
import { carnetNeuf } from '../lonelog/neuf';
import { OUI_NON } from '../oracles/oracles';
import { sanitizeTable } from './sanitize';
import { actualiserPieces, creerPiece, entreeCarnet, entreeOracle, pieceDeja } from './pieces';
import type { TableJeu } from './model';

describe('pages du classeur', () => {
  it("un carnet donne un extrait de ses dernières lignes", () => {
    const c = carnetNeuf();
    c.titre = 'Mon histoire';
    const e = entreeCarnet(c);
    expect(e.source).toBe('carnet');
    expect(e.nom).toBe('Mon histoire');
    expect(e.lignes.length).toBeLessThanOrEqual(16);
  });
  it("un oracle donne sa description", () => {
    const e = entreeOracle(OUI_NON);
    expect(e.source).toBe('oracle');
    expect(e.lignes[0]).toContain('question');
  });
  it('la pose, la détection et la mise à jour', () => {
    const e = entreeOracle(OUI_NON);
    const p = creerPiece([], 0, 0, e, 'p1');
    expect(pieceDeja([p], 'oracle', OUI_NON.id)).toBe(p);
    expect(actualiserPieces([p], [e])).toEqual([p]); // même liste si rien n'a changé
    const apres = actualiserPieces([p], [{ ...e, nom: 'Autre' }]);
    expect(apres[0]).toMatchObject({ nom: 'Autre' });
  });
  it('survit à la sauvegarde et refuse une page sans lien', () => {
    const e = entreeOracle(OUI_NON);
    const p = creerPiece([], 10, 10, e, 'p1');
    const t = sanitizeTable({ id: 't', nom: 'T', objets: [p, { ...p, id: 'p2', refId: '' }, { ...p, id: 'p3', source: 'x' }], vue: { tx: 0, ty: 0, zoom: 1 } }) as TableJeu;
    expect(t.objets.map((o) => o.id)).toEqual(['p1']);
  });
});
