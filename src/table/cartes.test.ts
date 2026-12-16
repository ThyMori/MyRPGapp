// Tests de la bibliothèque de cartes (dossiers, déplacements, suppressions, nettoyage).
import { describe, expect, it } from 'vitest'; // outils de test
import { ajouterCarte, ajouterDossier, bibliothequeVide, cartesDe, chemin, deplacerCarte, deplacerDossier, dossiersDe, nettoyerBibliotheque, nomSansExtension, nomSur, renommerCarte, renommerDossier, supprimerCarte, supprimerDossier, type Carte } from './cartes'; // fonctions testées

const carte = (id: string, dossier: string | null, imageId = 'i' + id): Carte => ({ id, nom: 'C' + id, dossier, imageId, w: 10, h: 10, source: 'image' }); // carte d'essai

describe('cartes', () => {
  it('nettoie les noms', () => {
    expect(nomSur('  a   b ', 'x')).toBe('a b'); // espaces
    expect(nomSur('   ', 'x')).toBe('x'); // vide
    expect(nomSur(5, 'x')).toBe('x'); // pas un texte
    expect(nomSansExtension('donjon.final.PNG')).toBe('donjon.final'); // extension retirée
  });
  it('crée des sous-dossiers et donne le chemin', () => {
    let b = ajouterDossier(bibliothequeVide(), 'a', 'Campagne', null); // racine
    b = ajouterDossier(b, 'b', 'Donjons', 'a'); // sous-dossier
    expect(dossiersDe(b, null).map((d) => d.id)).toEqual(['a']); // à la racine
    expect(dossiersDe(b, 'a').map((d) => d.id)).toEqual(['b']); // dans a
    expect(chemin(b, 'b')).toBe('Campagne › Donjons'); // chemin
    expect(chemin(b, null)).toBe('Racine'); // racine
  });
  it('renomme et déplace un dossier sans jamais créer de cycle', () => {
    let b = ajouterDossier(ajouterDossier(bibliothequeVide(), 'a', 'A', null), 'b', 'B', 'a'); // a contient b
    expect(deplacerDossier(b, 'a', 'b')).toBe(b); // a dans son enfant : refusé
    expect(deplacerDossier(b, 'a', 'a')).toBe(b); // a dans lui-même : refusé
    b = deplacerDossier(b, 'b', null); // b à la racine
    expect(b.dossiers.find((d) => d.id === 'b')?.parent).toBeNull(); // déplacé
    b = renommerDossier(b, 'b', ' Nouveau '); // renommé
    expect(b.dossiers.find((d) => d.id === 'b')?.nom).toBe('Nouveau'); // nom net
  });
  it('déplace et renomme une carte', () => {
    let b = ajouterCarte(ajouterDossier(bibliothequeVide(), 'a', 'A', null), carte('1', null)); // une carte
    b = deplacerCarte(b, '1', 'a'); // dans a
    expect(cartesDe(b, 'a').map((c) => c.id)).toEqual(['1']); // y est
    expect(deplacerCarte(b, '1', 'inconnu')).toBe(b); // dossier inconnu : refusé
    expect(renommerCarte(b, '1', 'Port').cartes[0].nom).toBe('Port'); // renommée
  });
  it("supprime une carte et ne libère l'image que si personne d'autre ne l'utilise", () => {
    let b = ajouterCarte(ajouterCarte(bibliothequeVide(), carte('1', null, 'img')), carte('2', null, 'img')); // même image
    let r = supprimerCarte(b, '1'); // une des deux
    expect(r.images).toEqual([]); // l'image reste
    b = r.bib; // reste une carte
    r = supprimerCarte(b, '2'); // la dernière
    expect(r.images.sort()).toEqual(['img', 'img.mini']); // image et miniature libérées
    expect(r.bib.cartes).toHaveLength(0); // vide
  });
  it('supprime un dossier avec son contenu', () => {
    let b = ajouterDossier(ajouterDossier(bibliothequeVide(), 'a', 'A', null), 'b', 'B', 'a'); // a › b
    b = ajouterCarte(ajouterCarte(b, carte('1', 'b')), carte('2', null)); // une dedans, une dehors
    const r = supprimerDossier(b, 'a'); // supprime a
    expect(r.bib.dossiers).toHaveLength(0); // dossiers partis
    expect(r.bib.cartes.map((c) => c.id)).toEqual(['2']); // la carte dehors reste
    expect(r.images).toContain('i1'); // image de la carte supprimée
  });
  it('nettoie une bibliothèque abîmée', () => {
    const b = nettoyerBibliotheque({
      dossiers: [{ id: 'a', nom: 'A', parent: 'b' }, { id: 'b', nom: 'B', parent: 'a' }, { id: 'a', nom: 'doublon' }, { id: 'c', parent: 'zzz' }, 5], // cycle, doublon, orphelin
      cartes: [{ id: '1', imageId: 'x', dossier: 'zzz', w: -3, source: 'pdf' }, { id: '2' }, null], // dossier inconnu, sans image
    });
    expect(b.dossiers).toHaveLength(3); // le doublon et le nombre sont écartés
    expect(b.dossiers.filter((d) => d.parent === null).length).toBeGreaterThan(0); // le cycle est coupé
    expect(b.dossiers.find((d) => d.id === 'c')?.parent).toBeNull(); // orphelin à la racine
    expect(b.cartes).toHaveLength(1); // la carte sans image est écartée
    expect(b.cartes[0]).toMatchObject({ dossier: null, w: 1, source: 'pdf' }); // réparée
    expect(nettoyerBibliotheque('n importe quoi')).toEqual(bibliothequeVide()); // illisible
  });
});

describe('grille d\'une carte', () => {
  it('se règle et survit au nettoyage', async () => {
    const { reglerGrilleCarte } = await import('./cartes'); // fonction testée
    const { grilleDefaut } = await import('./grilleCarte'); // réglage
    let b = ajouterCarte(bibliothequeVide(), carte('a', null)); // une carte
    b = reglerGrilleCarte(b, 'a', { ...grilleDefaut(), actif: true, echelle: 6 }); // grille réglée
    const relue = nettoyerBibliotheque(JSON.parse(JSON.stringify(b))); // aller-retour
    expect(relue.cartes[0].grille?.actif).toBe(true); // gardée
    expect(relue.cartes[0].grille?.echelle).toBe(6); // gardée
    expect(nettoyerBibliotheque({ cartes: [{ ...carte('b', null), grille: 'abîmée' }] }).cartes[0].grille).toEqual(grilleDefaut()); // abîmée : neutre
  });
});
