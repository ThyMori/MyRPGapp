// Tests de l'état de la table (fonds, nettoyage).
import { describe, expect, it } from 'vitest'; // outils de test
import { COULEUR_DEPART, FONDS, couleurSure, etatDepart, fondDe, nettoyerEtat, tailleFond, decalageFond } from './etat'; // fonctions testées

describe('état de la table', () => {
  it('propose uni, bois, tapis, parchemin, cuir et ardoise', () => {
    expect(FONDS.map((f) => f.id)).toEqual(['uni', 'bois', 'bois-clair', 'tapis-vert', 'tapis-bleu', 'parchemin', 'cuir', 'ardoise']); // les fonds proposés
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
  it('garde la texture strictement proportionnelle au zoom (jamais de saut ni de plafond)', () => {
    expect(tailleFond(1)).toBe(512); // taille réelle
    for (const z of [0.1, 0.125, 0.37, 1, 3.3, 4, 12.5, 40]) expect(tailleFond(z) / z).toBeCloseTo(512, 9); // même rapport partout, bornes comprises
  });
  it('colle le motif au canevas : le décalage revient dans une tuile sans changer son effet', () => {
    expect(decalageFond(1234.5, 512)).toBeCloseTo(210.5);
    expect(decalageFond(-10, 512)).toBeCloseTo(502);
    expect(decalageFond(5e8 + 3, 512) % 1).toBeCloseTo(3 % 1 + ((5e8 % 512) % 1)); // très loin de l'origine : reste précis
    expect(decalageFond(Number.NaN, 512)).toBe(0);
  });
});
