// Tests du combat : création, ajout en cours, phases, ordre d'action, engagements, avertissements, nettoyage.
import { describe, expect, it } from 'vitest';
import { ajouterCombattant, avertissements, basculerEtat, basculerHors, courant, creerCombat, definirPosition, desengager, engager, marquerAction, nettoyerCombat, ordreAction, phasePrecedente, phaseSuivante, retirerCombattant, tireursVolees, bilanCombat, ENGAGES_MAX, modifsPosition, ajouterDesAttaque, ajouterDesSubie, consommerDes, blesser, poserEtat } from './combat';

let n = 0; const id = (): string => `c${++n}`; // identifiants de test
const base = () => creerCombat([{ genre: 'pj', ref: 'frodo', nom: 'Frodo' }, { genre: 'pj', ref: 'sam', nom: 'Sam' }, { genre: 'adversaire', ref: 'o1', nom: 'Orque #1' }, { genre: 'adversaire', ref: 'o2', nom: 'Orque #2' }], id, 1000);

describe('combat', () => {
  it('crée un combat aux volées, Héros en position exposée', () => {
    const c = base();
    expect(c.round).toBe(0); expect(c.phase).toBe('volees');
    expect(c.combattants.map((x) => x.position)).toEqual(['exposee', 'exposee', null, null]);
  });
  it('ignore un doublon et accepte un renfort en cours de combat', () => {
    let c = phaseSuivante(base());
    const avant = c.combattants.length;
    c = ajouterCombattant(c, { genre: 'pj', ref: 'frodo', nom: 'Frodo' }, id());
    expect(c.combattants).toHaveLength(avant);
    c = ajouterCombattant(c, { genre: 'adversaire', ref: 'o3', nom: 'Orque #3' }, id());
    expect(c.combattants).toHaveLength(avant + 1);
    expect(c.combattants[avant].arrive).toBe(1);
  });
  it('enchaîne volées, round 1, phases et round 2 en remettant les actions à zéro', () => {
    let c = base();
    c = phaseSuivante(c); expect([c.round, c.phase]).toEqual([1, 'position']);
    c = phaseSuivante(c); expect(c.phase).toBe('engagement');
    c = phaseSuivante(c); expect(c.phase).toBe('resolution');
    c = marquerAction(c, c.combattants[0].id, 'principale'); expect(c.combattants[0].agi).toBe(true);
    c = phaseSuivante(c); expect([c.round, c.phase]).toEqual([2, 'position']);
    expect(c.combattants[0].agi).toBe(false);
    expect(phasePrecedente(phaseSuivante(base())).phase).toBe('volees');
  });
  it('ordonne les Héros par position puis les adversaires, et saute les hors de combat', () => {
    let c = phaseSuivante(base());
    c = definirPosition(c, c.combattants[0].id, 'arriere'); c = definirPosition(c, c.combattants[1].id, 'avancee');
    expect(ordreAction(c).map((x) => x.nom)).toEqual(['Sam', 'Frodo', 'Orque #1', 'Orque #2']);
    c = basculerHors(c, c.combattants[2].id);
    expect(ordreAction(c).map((x) => x.nom)).toEqual(['Sam', 'Frodo', 'Orque #2']);
  });
  it('ne donne pas de position aux adversaires', () => {
    const c = definirPosition(base(), base().combattants[2].id, 'avancee');
    expect(c.combattants[2].position).toBeNull();
  });
  it('le camp surpris n\'agit pas au round 1 ni aux volées', () => {
    let c = creerCombat([{ genre: 'pj', ref: 'a', nom: 'A' }, { genre: 'adversaire', ref: 'b', nom: 'B' }], id, 0, 'heros');
    expect(tireursVolees(c).map((x) => x.nom)).toEqual(['B']);
    c = phaseSuivante(phaseSuivante(phaseSuivante(c)));
    expect(ordreAction(c).map((x) => x.nom)).toEqual(['B']);
    c = phaseSuivante(c); expect(ordreAction(c)).toHaveLength(2);
  });
  it('désigne qui agit : le premier de l\'ordre qui n\'a pas agi', () => {
    let c = phaseSuivante(phaseSuivante(phaseSuivante(base())));
    expect(courant(c)?.nom).toBe('Frodo');
    c = marquerAction(c, c.combattants[0].id, 'principale');
    expect(courant(c)?.nom).toBe('Sam');
    expect(courant(phaseSuivante(base()))).toBeNull();
  });
  it('engage des adversaires, avec une limite, et désengage', () => {
    let c = base(); const [f, s, o1, o2] = c.combattants.map((x) => x.id);
    c = engager(c, f, o1); c = engager(c, f, o2);
    expect(c.combattants[0].engages).toEqual([o1, o2]); expect(c.combattants[2].engages).toEqual([f]);
    expect(engager(c, f, s)).toBe(c); // même camp : refusé
    expect(engager(c, f, o1)).toBe(c); // déjà engagés
    c = desengager(c, f, o1); expect(c.combattants[2].engages).toEqual([]);
    let d = creerCombat([{ genre: 'pj', ref: 'h', nom: 'H' }, ...[1, 2, 3, 4].map((i) => ({ genre: 'adversaire' as const, ref: `a${i}`, nom: `A${i}` }))], id, 0);
    for (const a of d.combattants.slice(1)) d = engager(d, d.combattants[0].id, a.id);
    expect(d.combattants[0].engages).toHaveLength(ENGAGES_MAX);
  });
  it('retire un combattant et ses engagements', () => {
    let c = base(); c = engager(c, c.combattants[0].id, c.combattants[2].id);
    c = retirerCombattant(c, c.combattants[2].id);
    expect(c.combattants[0].engages).toEqual([]); expect(c.combattants).toHaveLength(3);
  });
  it('ajoute et retire des états libres sans doublon', () => {
    let c = base(); const i = c.combattants[2].id;
    c = basculerEtat(c, i, 'Intimidé'); c = basculerEtat(c, i, 'intimidé'); expect(c.combattants[2].etats).toEqual([]);
    c = basculerEtat(c, i, ' '); expect(c.combattants[2].etats).toEqual([]);
  });
  it('avertit sur la position arrière et les engagements', () => {
    let c = phaseSuivante(base());
    c = definirPosition(c, c.combattants[0].id, 'arriere');
    expect(avertissements(c).join(' ')).toContain('deux Héros en mêlée');
    c = phaseSuivante(c);
    expect(avertissements(c).join(' ')).toContain('Sam n\'est engagé contre personne');
  });
  it('nettoie un combat lu : valeurs absurdes, engagements fantômes', () => {
    expect(nettoyerCombat(null)).toBeNull(); expect(nettoyerCombat(5)).toBeNull();
    const c = nettoyerCombat({ round: -4, phase: 'zzz', surprise: 'x', combattants: [{ id: 'a', genre: 'pj', ref: 'r', nom: '', position: 'nimporte', engages: ['b', 'zz', 'a'] }, { id: 'a', genre: 'pj', ref: 'r' }, { id: 'b', genre: 'adversaire', ref: 'q', position: 'avancee' }, 3] });
    expect(c?.phase).toBe('volees'); expect(c?.round).toBe(0); expect(c?.surprise).toBe('aucune');
    expect(c?.combattants.map((x) => [x.id, x.position, x.engages])).toEqual([['a', 'exposee', ['b']], ['b', null, []]]);
    const rond = nettoyerCombat(JSON.parse(JSON.stringify(base())));
    expect(rond?.combattants).toHaveLength(4);
  });
  it('fait le bilan', () => {
    const c = basculerHors(base(), base().combattants[0].id);
    expect(bilanCombat(c, (x) => x.nom)[0]).toMatchObject({ nom: 'Frodo', genre: 'pj', detail: 'Frodo' });
  });
  it('applique les dés de position aux attaques', () => {
    let c = phaseSuivante(base()); const [f, s, o1, o2] = c.combattants;
    c = engager(c, f.id, o1.id); c = engager(c, f.id, o2.id);
    const m = (a: string, b?: string) => modifsPosition(c.combattants.find((x) => x.id === a)!, c.combattants.find((x) => x.id === b));
    expect(m(f.id, o1.id).des).toBe(0); // exposée : rien
    c = definirPosition(c, f.id, 'avancee'); expect(m(f.id, o1.id)).toMatchObject({ des: 1 }); // avancée : +1d
    expect(m(o1.id, f.id).des).toBe(1); // et ceux qui le visent aussi
    c = definirPosition(c, f.id, 'defensive'); expect(m(f.id, o1.id).des).toBe(-2); // défensive : −1d par engagé
    expect(m(o1.id, f.id).des).toBe(-1); // les attaques contre lui : −1d
    c = definirPosition(c, f.id, 'arriere'); expect(m(f.id, o1.id).des).toBe(0);
    expect(m(s.id).notes).toEqual([]);
  });
  it('escarmouche (Arpenteur) : −1d à distance, −1d aux attaques de mêlée contre soi', () => {
    let c = phaseSuivante(base()); const [f, , o1] = c.combattants;
    c = definirPosition(c, f.id, 'escarmouche');
    const m = (a: string, b: string, dist: boolean, fuite = false) => modifsPosition(c.combattants.find((x) => x.id === a)!, c.combattants.find((x) => x.id === b), dist, fuite).des;
    expect(m(f.id, o1.id, true)).toBe(-1); expect(m(f.id, o1.id, true, true)).toBe(0); // fuir : pas de −1d
    expect(m(o1.id, f.id, false)).toBe(-1); expect(m(o1.id, f.id, true)).toBe(0); // la mêlée perd 1d, le tir non
  });
  it('manœuvres : dés en attente consommés par l\'attaque, Blessures d\'un adversaire, effets « du round »', () => {
    let c = phaseSuivante(base()); const [f, , o1] = c.combattants;
    c = ajouterDesAttaque(c, f.id, 2); c = ajouterDesSubie(c, o1.id, -1);
    expect(modifsPosition(c.combattants[0], c.combattants[2]).des).toBe(1); // +2 d'attaque, −1 subi
    c = consommerDes(c, f.id, o1.id); expect(modifsPosition(c.combattants[0], c.combattants[2]).des).toBe(0);
    c = blesser(c, o1.id, 2); expect(c.combattants[2].hors).toBe(false); c = blesser(c, o1.id, 2); expect(c.combattants[2].hors).toBe(true);
    c = poserEtat(c, f.id, 'Rallier (round)'); c = phaseSuivante(phaseSuivante(phaseSuivante(c))); c = phaseSuivante(c);
    expect(c.combattants[0].etats).toEqual([]);
  });
});
