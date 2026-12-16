// Tests des règles de création de L'Anneau Unique et de la liste des fiches.
import { describe, expect, it } from 'vitest'; // outils de test
import { ajouterFiche, chargeAttirail, dupliquerFiche, ficheVierge, nettoyerFiche, nettoyerPj, remplacerFiche, renommerFiche, srAttribut, supprimerFiche } from './anneau'; // fiche et liste
import { choixVides, coutRangs, creerFiche, manque, pointsDepenses, pointsRestants, type ChoixCreation } from './anneauCreation'; // création
import { ARMES, CULTURES, VOCATIONS, armePermise } from './anneauDonnees'; // données

// Un jeu de choix complet pour un Rôdeur Protecteur.
function rodeur(): ChoixCreation {
  return {
    ...choixVides(), culture: 'rodeur', jeuAttributs: 3, bonusRodeur: 'coeur', vocation: 'protecteur', favorisVocation: ['soins', 'vigilance'], favoriCulture: 'chasse',
    combatCulture: 'lances', combatLibre: 'arcs', depenses: { connaissances: 1, arcs: 1 }, particularites: ['Grand', 'Sincère'], nom: 'Aranwen', age: '25',
    armes: { lances: 'lance', arcs: 'arc', epees: 'epee' }, armure: 'cuir', casque: true, bouclier: 'rondache', recompense: 'acere', recompenseSur: 'lance', vertu: 'assurance',
  };
}

describe('données', () => {
  it('chaque set d’attributs vaut 14 points', () => {
    for (const c of CULTURES) for (const s of c.attributs) expect(s[0] + s[1] + s[2]).toBe(14); // règle de l'ensemble des sets
  });
  it('chaque culture couvre les 18 compétences et propose deux favorites valides', () => {
    for (const c of CULTURES) { expect(Object.keys(c.rangs)).toHaveLength(18); for (const f of c.favorites) expect(c.rangs[f]).toBeDefined(); expect(c.particularites).toHaveLength(8); }
  });
  it('6 vocations de 3 favorites', () => { expect(VOCATIONS).toHaveLength(6); for (const v of VOCATIONS) expect(v.favorites).toHaveLength(3); });
  it('limites d’armes', () => {
    expect(armePermise('hobbit', 'epee_longue')).toBe(false); // trop longue
    expect(armePermise('hobbit', 'epee_courte')).toBe(true);
    expect(armePermise('nain', 'grande_lance')).toBe(false);
    expect(armePermise('bardide', 'grand_arc')).toBe(true);
    expect(ARMES.length).toBeGreaterThan(8);
  });
});

describe('coûts', () => {
  it('suit la table des compétences communes', () => {
    expect(coutRangs(false, 1, 4)).toBe(2 + 3 + 5); // exemple du livre : 10 points
    expect(coutRangs(false, 0, 1)).toBe(1);
    expect(coutRangs(false, 3, 5)).toBeNull(); // au-delà de la table
  });
  it('suit la table des compétences de combat', () => { expect(coutRangs(true, 0, 3)).toBe(12); expect(coutRangs(true, 2, 3)).toBe(6); expect(coutRangs(true, 3, 4)).toBeNull(); });
  it('compte les points dépensés', () => {
    const c = rodeur(); // Connaissances 2→3 (3 pts) + Arcs 1→2 (4 pts)
    expect(pointsDepenses(c)).toBe(7); expect(pointsRestants(c)).toBe(3);
    c.depenses = { connaissances: 3 }; // 2→5 impossible
    expect(pointsDepenses(c)).toBeNull();
  });
});

describe('création', () => {
  it('assemble la fiche d’un Rôdeur', () => {
    const f = creerFiche(rodeur(), 'x', 5);
    expect(f.attributs).toEqual({ corps: 6, coeur: 5, esprit: 4 }); // set 4 (6/4/4) + 1 au Cœur
    expect(f.enduranceMax).toBe(26); expect(f.espoirMax).toBe(5 + 6 + 2); expect(f.parade).toBe(4 + 14); // Assurance : +2 Espoir
    expect(srAttribut(f, 'corps')).toBe(14);
    expect(f.combat.lances).toBe(2); expect(f.combat.arcs).toBe(1 + 1); expect(f.combat.epees).toBe(0);
    expect(f.competences.connaissances).toEqual({ rang: 3, favorite: false }); // 2 de culture + 1 acheté
    expect(f.competences.chasse?.favorite).toBe(true); expect(f.competences.soins?.favorite).toBe(true); expect(f.competences.vigilance?.favorite).toBe(true);
    expect(f.particularites).toBe('Grand, Sincère, Conscience de l\'Ombre');
    expect(f.armes[0]?.nom).toBe('Arc'); // ordre des compétences de combat : arcs, épées, haches, lances
    expect(f.armes[1]?.nom).toBe('Lance'); expect(f.armes[2]?.nom).toBe(''); // épées au rang 0 : pas d'arme
    expect(f.niveauVie).toBe('Modeste'); expect(f.tresor).toBe(0);
    expect(f.vaillance).toBe(1); expect(f.sagesse).toBe(1);
    expect(f.enduranceActuelle).toBe(f.enduranceMax);
  });
  it('applique les vertus (Habileté, Maîtrise, Résistance, Vivacité)', () => {
    const base = rodeur();
    expect(creerFiche({ ...base, vertu: 'habilete', vertuAttr: 'esprit' }, 'x', 1).srAjust.esprit).toBe(-1);
    const m = creerFiche({ ...base, vertu: 'maitrise', vertuFavoris: ['chant', 'persuasion'] }, 'x', 1);
    expect(m.competences.chant?.favorite && m.competences.persuasion?.favorite).toBe(true);
    expect(creerFiche({ ...base, vertu: 'resistance' }, 'x', 1).enduranceMax).toBe(28);
    expect(creerFiche({ ...base, vertu: 'vivacite' }, 'x', 1).parade).toBe(19);
  });
  it('signale ce qui manque', () => {
    expect(manque(choixVides(), 'culture')).not.toHaveLength(0);
    expect(manque(rodeur(), 'attributs')).toHaveLength(0);
    expect(manque({ ...rodeur(), bonusRodeur: '' }, 'attributs')).not.toHaveLength(0); // le Rôdeur doit choisir
    expect(manque({ ...rodeur(), combatLibre: 'lances' }, 'competences')).not.toHaveLength(0); // même compétence deux fois
    expect(manque({ ...rodeur(), vocation: 'champion' }, 'vocation')).not.toHaveLength(0); // ennemi manquant
    expect(manque({ ...rodeur(), vertu: 'habilete' }, 'vertu')).not.toHaveLength(0);
    expect(manque(rodeur(), 'identite')).toHaveLength(0);
  });
  it('charge : les Nains divisent l’armure par deux', () => {
    const f = ficheVierge('n', 'Nain', 0); f.culture = 'nain'; f.armure.charge = '9'; f.casque.charge = '4'; f.bouclier.charge = '4'; f.armes[0] = { nom: 'Hache', degats: '5', blessure: '18', charge: '2', notes: '' };
    expect(chargeAttirail(f)).toBe(2 + Math.ceil(13 / 2) + 4);
    f.culture = 'elfe'; expect(chargeAttirail(f)).toBe(2 + 13 + 4);
  });
});

describe('fiches et liste', () => {
  it('nettoie une fiche abîmée', () => {
    expect(nettoyerFiche(null)).toBeNull(); expect(nettoyerFiche({ nom: 'x' })).toBeNull(); // sans identifiant
    const f = nettoyerFiche({ id: 'a', nom: 5, attributs: { corps: 99, coeur: 'x' }, competences: { chant: { rang: 12, favorite: true } }, armes: 'non', combat: { arcs: -3 } });
    expect(f?.nom).toBe('Sans nom'); expect(f?.attributs.corps).toBe(20); expect(f?.attributs.coeur).toBe(0);
    expect(f?.competences.chant).toEqual({ rang: 6, favorite: true }); expect(f?.combat.arcs).toBe(0); expect(f?.armes).toHaveLength(5);
  });
  it('rend identique une fiche propre (aller-retour JSON)', () => {
    const f = creerFiche(rodeur(), 'x', 7); expect(nettoyerFiche(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
  it('ajoute, renomme, duplique, supprime', () => {
    let b = nettoyerPj(undefined); expect(b.fiches).toEqual([]);
    b = ajouterFiche(b, ficheVierge('a', 'Un', 1)); b = ajouterFiche(b, ficheVierge('b', 'Deux', 1));
    expect(b.fiches.map((x) => x.id)).toEqual(['b', 'a']); // la dernière en tête
    b = renommerFiche(b, 'a', '  Frodon ', 9); expect(b.fiches[1]?.nom).toBe('Frodon');
    b = renommerFiche(b, 'a', '   ', 9); expect(b.fiches[1]?.nom).toBe('Frodon'); // nom vide refusé
    b = dupliquerFiche(b, 'b', 'c', 10); expect(b.fiches.map((x) => x.id)).toEqual(['b', 'c', 'a']); expect(b.fiches[1]?.nom).toBe('Deux (copie)');
    const copie = b.fiches[1]; if (copie) { copie.attributs.corps = 7; } expect(b.fiches[0]?.attributs.corps).toBe(0); // copie indépendante
    b = remplacerFiche(b, { ...ficheVierge('a', 'Sam', 3) }); expect(b.fiches[2]?.nom).toBe('Sam');
    b = supprimerFiche(b, 'c'); expect(b.fiches.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('ignore les doublons à la lecture', () => { expect(nettoyerPj({ fiches: [{ id: 'a' }, { id: 'a' }, 3] }).fiches).toHaveLength(1); });
});
