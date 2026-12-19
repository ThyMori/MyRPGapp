// Tests de la fiche d'adversaire.
import { describe, expect, it } from 'vitest';
import { ajouterAdv, dupliquerAdv, ficheAdvVierge, nettoyerAdv, nettoyerAdvs, renommerAdv, supprimerAdv } from './adversaire';

describe('fiche d’adversaire', () => {
  it('fait un aller-retour sans perte', () => {
    const f = ficheAdvVierge('a', 'Larron', 1); f.niveau = 2; f.traits = 'Circonspect, Preste'; f.attaques[0] = { arme: 'Gourdin', niveau: 2, degats: '3', blessure: '12', note: '' };
    const g = nettoyerAdv(JSON.parse(JSON.stringify({ ...f, teinte: 10 }))); expect(g).toEqual({ ...f, teinte: 10 });
  });
  it('rejette ce qui n’est pas une fiche et borne les valeurs', () => {
    expect(nettoyerAdv(null)).toBeNull(); expect(nettoyerAdv({ nom: 'x' })).toBeNull();
    const g = nettoyerAdv({ id: 'a', niveau: 5000, moral: 'autre', attaques: 'oups' }); expect(g?.niveau).toBe(99); expect(g?.moral).toBe('determination'); expect(g?.attaques).toHaveLength(3);
  });
  it('envoie à la racine une fiche au dossier inconnu', () => {
    const b = nettoyerAdvs({ fiches: [{ id: 'a', dossier: 'zz' }], dossiers: [{ id: 'd', nom: 'Orques', parent: null }] }); expect(b.fiches[0]?.dossier).toBeNull(); expect(b.dossiers).toHaveLength(1);
  });
  it('ajoute, renomme, duplique, supprime', () => {
    let b = nettoyerAdvs(null); b = ajouterAdv(b, ficheAdvVierge('a', 'Orque', 1)); b = renommerAdv(b, 'a', 'Chef orque', 2); expect(b.fiches[0]?.nom).toBe('Chef orque');
    b = dupliquerAdv(b, 'a', 'b', 3); expect(b.fiches.map((f) => f.nom)).toEqual(['Chef orque', 'Chef orque (copie)']); b = supprimerAdv(b, 'a'); expect(b.fiches).toHaveLength(1);
  });
});
