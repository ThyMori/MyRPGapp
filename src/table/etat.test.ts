// Tests de l'état de la table (fonds, nettoyage).
import { describe, expect, it } from 'vitest'; // outils de test
import { COULEUR_DEPART, FONDS, couleurSure, etatDepart, fondDe, nettoyerEtat, tailleFond } from './etat'; // fonctions testées

describe('état de la table', () => {
  it('propose uni, bois, tapis bleu et tapis vert', () => {
    expect(FONDS.map((f) => f.id)).toEqual(['uni', 'bois', 'tapis-bleu', 'tapis-vert']); // les quatre fonds demandés
  });
  it("retombe sur « uni » pour un fond inconnu", () => {
    expect(fondDe('nimporte-quoi').id).toBe('uni'); // repli
    expect(fondDe(42).id).toBe('uni'); // pas un texte
    expect(fondDe('bois').fichier).toBe('bois.jpg'); // connu
  });
  it('accepte seulement #rrggbb comme couleur', () => {
    expect(couleurSure('#A0b1C2')).toBe('#a0b1c2'); // minuscules
    expect(couleurSure('red')).toBe(COULEUR_DEPART); // nom refusé
    expect(couleurSure('#12345')).toBe(COULEUR_DEPART); // trop court
    expect(couleurSure('url(x)')).toBe(COULEUR_DEPART); // jamais de CSS libre
  });
  it('nettoie un état abîmé sans erreur', () => {
    expect(nettoyerEtat(undefined)).toEqual(etatDepart()); // rien
    expect(nettoyerEtat('texte')).toEqual(etatDepart()); // pas un objet
    const e = nettoyerEtat({ fond: 'bois', vue: { tx: 'x', ty: 5, zoom: 2 }, volet: 'oui' }); // mélange
    expect(e.fond).toBe('bois'); // gardé
    expect(e.vue).toEqual({ tx: 0, ty: 0, zoom: 1 }); // vue illisible : neutre
    expect(e.volet).toBe(true); // valeur de départ
  });
  it('garde une vue valide', () => {
    expect(nettoyerEtat({ vue: { tx: 10, ty: -20, zoom: 2 }, volet: false }).vue).toEqual({ tx: 10, ty: -20, zoom: 2 }); // intacte
  });
  it('borne la taille de la texture', () => {
    expect(tailleFond(1)).toBe(512); // taille réelle
    expect(tailleFond(0.01)).toBe(64); // minimum
    expect(tailleFond(100)).toBe(2048); // maximum
  });
});
