import { describe, expect, it } from 'vitest'; // outils de test
import { ficheVierge, nettoyerPj, type BibliothequePj } from './anneau'; // données
import { ajouterDossierPj, cheminPj, deplacerDossierPj, deplacerFichePj, descendantsPj, supprimerDossierPj } from './dossiersPj'; // fonctions testées

const base = (): BibliothequePj => { // un dossier A contenant B, deux personnages
  let b: BibliothequePj = { fiches: [ficheVierge('p1', 'Frodon', 0), ficheVierge('p2', 'Sam', 0)], dossiers: [] };
  b = ajouterDossierPj(b, 'A', 'Compagnie', null); b = ajouterDossierPj(b, 'B', 'Hobbits', 'A');
  return deplacerFichePj(b, 'p1', 'B');
};

describe('dossiers du menu PJ', () => {
  it('range un personnage et refuse un dossier inconnu', () => {
    const b = base();
    expect(b.fiches[0].dossier).toBe('B'); // rangé
    expect(deplacerFichePj(b, 'p1', 'inconnu')).toBe(b); // refusé
    expect(deplacerFichePj(b, 'p1', null).fiches[0].dossier).toBeNull(); // retour à la racine
  });
  it('interdit de mettre un dossier dans lui-même ou ses descendants', () => {
    const b = base();
    expect(deplacerDossierPj(b, 'A', 'A')).toBe(b); // dans lui-même
    expect(deplacerDossierPj(b, 'A', 'B')).toBe(b); // dans un descendant
    expect(deplacerDossierPj(b, 'B', null).dossiers.find((d) => d.id === 'B')?.parent).toBeNull(); // à la racine : permis
    expect([...descendantsPj(b.dossiers, 'A')].sort()).toEqual(['A', 'B']);
  });
  it('supprimer un dossier ne supprime aucun personnage', () => {
    const r = supprimerDossierPj(base(), 'B');
    expect(r.fiches).toHaveLength(2); // personne n'est perdu
    expect(r.fiches[0].dossier).toBe('A'); // remonté
    expect(cheminPj(base(), 'B')).toBe('Compagnie › Hobbits');
  });
  it('nettoie un stockage abîmé', () => {
    const b = nettoyerPj({ fiches: [{ id: 'x', nom: 'X', dossier: 'fantome' }], dossiers: [{ id: 'a', nom: 'A', parent: 'b' }, { id: 'b', nom: 'B', parent: 'a' }] });
    expect(b.fiches[0].dossier).toBeNull(); // dossier inconnu : racine
    expect(b.dossiers.some((d) => d.parent === null)).toBe(true); // cycle coupé
    expect(nettoyerPj(null)).toEqual({ fiches: [], dossiers: [] }); // rien
  });
});
