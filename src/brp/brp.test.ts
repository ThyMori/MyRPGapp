// Tests de la fiche BRP : calculs, jets, progression, remise en ordre.
import { describe, expect, it } from 'vitest'; // outils de test
import { seqRng } from '../rules/rng'; // faux tirage
import { bonusDegats, d100, issue, lignes, ppMax, progresser, pvMax, reussi } from './derive'; // fonctions testées
import { COMPETENCES } from './model'; // liste de départ
import { neuve, sanitizeBrp, sanitizeListe } from './sanitize'; // fiches

describe('valeurs dérivées', () => {
  it('calcule PV, PP et bonus aux dégâts', () => {
    const c = neuve('a'); // fiche neuve : tout à 10
    expect(pvMax(c)).toBe(10); // (10 + 10) / 2
    expect(ppMax(c)).toBe(10); // POU
    expect(bonusDegats(c)).toBe('0'); // 20 : moyen
    c.caracs.con = 11; // CON impaire : arrondi au-dessus
    expect(pvMax(c)).toBe(11); // 21 / 2 arrondi
    c.caracs.for = 18; c.caracs.tai = 18; // 36
    expect(bonusDegats(c)).toBe('+1d6'); // très fort
    c.caracs.for = 30; c.caracs.tai = 30; // 60
    expect(bonusDegats(c)).toBe('+3d6'); // colosse
  });
  it('calcule les bases qui dépendent d’une caractéristique', () => {
    const c = neuve('a'); // DEX 10, INT 10
    const l = lignes(c); // lignes de compétences
    expect(l.find((x) => x.id === 'esquive')?.base).toBe(20); // DEX × 2
    expect(l.find((x) => x.id === 'langue')?.base).toBe(50); // INT × 5
    expect(l).toHaveLength(COMPETENCES.length); // aucune compétence perso
  });
});

describe('issue d’un jet', () => {
  it('classe les dés selon la chance', () => {
    expect(issue(3, 60)).toBe('critique'); // 1/20 de 60 = 3
    expect(issue(12, 60)).toBe('special'); // 1/5 de 60 = 12
    expect(issue(45, 60)).toBe('reussite'); // sous 60
    expect(issue(61, 60)).toBe('echec'); // au-dessus
    expect(issue(100, 60)).toBe('maladresse'); // 00
    expect(issue(97, 30)).toBe('maladresse'); // 96+ avec une compétence faible
    expect(issue(97, 60)).toBe('echec'); // 96+ avec une bonne compétence : simple échec
  });
  it('01 à 05 réussit toujours', () => {
    expect(reussi(issue(5, 2))).toBe(true); // chance minuscule
  });
  it('d100 va de 1 à 100', () => {
    expect(d100(seqRng([0]))).toBe(1); // plus petit
    expect(d100(seqRng([99]))).toBe(100); // plus grand
  });
});

describe('progression', () => {
  it('ne touche que les compétences cochées, puis efface la coche', () => {
    const c = neuve('a'); // fiche neuve
    c.comps.survie = { ajout: 0, coche: true }; // base 15, cochée
    // dé 80 (> 15) : gain ; puis 1d6 = 4 (valeur de tirage 3 + 1).
    const r = progresser(c, seqRng([79, 3])); // progression
    expect(r.fiche.comps.survie).toEqual({ ajout: 4, coche: false }); // +4, coche effacée
    expect(r.resultats).toEqual([{ label: 'Survie', de: 80, gain: 4 }]); // compte rendu
  });
  it('ne gagne rien si le dé est sous la chance', () => {
    const c = neuve('a'); // fiche neuve
    c.comps.survie = { ajout: 0, coche: true }; // cochée
    const r = progresser(c, seqRng([9])); // dé 10, sous 15
    expect(r.fiche.comps.survie?.ajout).toBe(0); // pas de gain
    expect(r.fiche.comps.survie?.coche).toBe(false); // coche effacée quand même
  });
  it('gagne moins quand la compétence est haute', () => {
    const c = neuve('a'); // fiche neuve
    c.comps.survie = { ajout: 70, coche: true }; // total 85
    const r = progresser(c, seqRng([89, 2])); // dé 90 puis 1d3 = 3
    expect(r.fiche.comps.survie?.ajout).toBe(73); // +3
  });
});

describe('remise en ordre', () => {
  it('rend une fiche valide même pour une valeur absurde', () => {
    const c = sanitizeBrp('n’importe quoi', 'x'); // texte
    expect(c.id).toBe('x'); // identifiant de repli
    expect(c.caracs.for).toBe(10); // valeur par défaut
  });
  it('borne les caractéristiques et les points de vie', () => {
    const c = sanitizeBrp({ id: 'a', caracs: { for: 99, con: -5 }, pvActuels: 999 }, 'x'); // valeurs hors bornes
    expect(c.caracs.for).toBe(30); // plafonnée
    expect(c.caracs.con).toBe(1); // plancher
    expect(c.pvActuels).toBe(pvMax(c)); // plafonné au maximum
  });
  it('ignore ce qui n’est pas une liste', () => {
    expect(sanitizeListe({})).toEqual([]); // objet
    expect(sanitizeListe([{ id: 'a' }, 5])).toHaveLength(2); // chaque entrée devient une fiche
  });
});
