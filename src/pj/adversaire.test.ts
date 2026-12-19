// Tests de la fiche d'adversaire.
import { describe, expect, it } from 'vitest';
import { garderCopiesPosees, photocopierAdv, ajouterAdv, dupliquerAdv, ficheAdvVierge, nettoyerAdv, nettoyerAdvs, renommerAdv, supprimerAdv } from './adversaire';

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
  it('photocopie avec un numéro qui monte, et nettoie les copies non posées', () => {
    let b = ajouterAdv(nettoyerAdvs(null), ficheAdvVierge('o', 'Orque', 1));
    const a = photocopierAdv(b, 'o', 'c1', 2); b = a.bib; expect(a.copie?.nom).toBe('Orque #1');
    const c = photocopierAdv(b, 'o', 'c2', 3); b = c.bib; expect(c.copie?.nom).toBe('Orque #2'); expect(c.copie?.copieDe).toBe('o');
    expect(photocopierAdv(b, 'c1', 'c3', 4).copie).toBeNull(); // on ne photocopie pas une photocopie
    b = garderCopiesPosees(b, new Set(['c2'])); expect(b.fiches.map((f) => f.id)).toEqual(['o', 'c2']);
    expect(nettoyerAdv(JSON.parse(JSON.stringify(b.fiches[1])))?.numero).toBe(2);
  });
});
