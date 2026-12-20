// Tests du suivi Lonelog.
import { describe, expect, it } from 'vitest';
import { calculerSuivi, cleDe, completer, elementsDe, versBalise } from './suivi';

describe('suivi des balises', () => {
  it('garde le dernier état de chaque horloge et piste', () => {
    const s = calculerSuivi(['[Horloge:Rituel 5/12]', '=> Plus loin [Horloge:Rituel 6/12]', '[Piste:Évasion 3/8]']);
    expect(elementsDe(s, 'Horloge')[0].progression).toEqual({ actuel: 6, total: 12 });
    expect(elementsDe(s, 'Piste')[0].nom).toBe('Évasion');
  });
  it('met à jour un PNJ : ajout, retrait, remplacement, renvoi', () => {
    const s = calculerSuivi(['[N:Jonah|amical|blessé]', '[N:Jonah|+armé|-blessé]', '[N:Jonah|amical→hostile]', '[#N:Jonah]']);
    const j = elementsDe(s, 'N')[0];
    expect(j.etiquettes).toEqual(['hostile', 'armé']);
  });
  it('lit les valeurs de PJ : fixe, delta, flèche', () => {
    const s = calculerSuivi(['[PJ:Alex|PV 8|Stress 0]', '[PJ:Alex|PV-2]', '[PJ:Alex|PV+3|Stress+1]', '[PJ:Alex|Stress 1→0]']);
    expect(elementsDe(s, 'PJ')[0].stats).toEqual({ PV: 9, Stress: 0 });
  });
  it('compte l\'inventaire : quantités, deltas, épuisement', () => {
    const s = calculerSuivi(['[Inv:Torche|4]', '[Inv:Torche|4→3]', '[Inv:Torche-1]', '[Inv:Torche+2]', '[Inv:Corde|1|50ft]', '[Inv:Potion|2]', '[Inv:Potion|0|depleted]']);
    const t = elementsDe(s, 'Inv');
    expect(t.find((x) => x.nom === 'Torche')?.valeur).toBe(4);
    expect(t.find((x) => x.nom === 'Corde')?.etiquettes).toEqual(['50ft']);
    expect(t.find((x) => x.nom === 'Potion')?.ferme).toBe(true);
    expect(t[t.length - 1].nom).toBe('Potion'); // les épuisés en dernier
  });
  it('ferme un fil et un adversaire mort, et sait rouvrir', () => {
    const s = calculerSuivi(['[Fil:Sœur|Ouvert]', '[F:Thug|HP 6]', '[F:Thug|dead]', '[Fil:Sœur|Fermé]']);
    expect(elementsDe(s, 'Fil')[0].ferme).toBe(true);
    expect(elementsDe(s, 'F')[0].ferme).toBe(true);
    expect(elementsDe(calculerSuivi(['[Fil:A|Fermé]', '[Fil:A|Ouvert]']), 'Fil')[0].ferme).toBe(false);
  });
  it('lit richesse et compteurs', () => {
    const s = calculerSuivi(['[Wealth:Or 45]', '[Compteur:Aube 3]', '[Compteur:Aube 2]']);
    expect(elementsDe(s, 'Wealth')[0]).toMatchObject({ nom: 'Or', valeur: 45 });
    expect(elementsDe(s, 'Compteur')[0].valeur).toBe(2);
  });
  it('trie les ouverts d\'abord puis les plus récents', () => {
    const s = calculerSuivi(['[N:Ancien]', '[N:Récent]', '[N:Mort|dead]']);
    expect(elementsDe(s, 'N').map((e) => e.nom)).toEqual(['Récent', 'Ancien', 'Mort']);
  });
  it('rend une balise lisible', () => {
    const s = calculerSuivi(['[Horloge:Alerte 2/6]', '[N:Jo|amical]']);
    expect(versBalise(elementsDe(s, 'Horloge')[0]).progression).toEqual({ actuel: 2, total: 6 });
    expect(versBalise(elementsDe(s, 'N')[0]).champs).toEqual(['amical']);
    expect(cleDe(' Éloïse  ')).toBe('eloise');
  });
});

describe('complétion des balises', () => {
  const s = calculerSuivi(['[N:Jonah|amical]', '[N:Jocelyn|armé|amical]', '[L:Phare]', '[Fil:Sœur|Ouvert]']);
  const noms = (c: ReturnType<typeof completer>): string[] => (c?.propositions ?? []).map((p) => p.texte).sort();
  it('propose les noms connus du genre tapé', () => {
    const t = 'Je vois [N:Jo';
    const c = completer(t, t.length, s);
    expect(noms(c)).toEqual(['Jocelyn', 'Jonah']);
    expect(t.slice(c?.debut)).toBe('Jo');
  });
  it('propose tous les noms dès « [N: », et aussi dans une référence', () => {
    expect(noms(completer('[N:', 3, s))).toEqual(['Jocelyn', 'Jonah']);
    expect(noms(completer('[#L:Ph', 6, s))).toEqual(['Phare']);
    expect(completer('[N:Jonah', 8, s)).toBeNull();
  });
  it('sans nom connu, montre au moins l\'aide du genre', () => {
    const c = completer('[F:', 3, s);
    expect(c?.propositions).toEqual([]);
    expect(c?.indice).toContain('Adversaire');
    expect(completer('[Zzz:', 5, s)).toBeNull();
  });
  it('propose les genres après un crochet, avec une aide', () => {
    const c = completer('[Fi', 3, s);
    expect(c?.propositions.map((p) => p.texte)).toEqual(['Fil:']);
    expect(c?.propositions[0].aide).toContain('[Fil:');
    const tous = completer('[', 1, s);
    expect(tous?.propositions.map((p) => p.texte)).toContain('N:');
    expect(tous?.propositions).toHaveLength(11);
    expect(tous?.propositions.every((p) => (p.aide ?? '') !== '')).toBe(true);
  });
  it('propose les détails déjà utilisés après |, et les états d\'un fil', () => {
    expect(noms(completer('[N:Jonah|am', 11, s))).toEqual(['amical']);
    expect(noms(completer('[N:Jonah|amical|ar', 18, s))).toEqual(['armé']);
    expect(noms(completer('[N:Jonah|-ar', 12, s))).toEqual(['-armé']);
    expect(noms(completer('[Fil:Sœur|', 10, s))).toEqual(['Abandonné', 'Fermé', 'Ouvert'].sort());
    expect(completer('[N:Jonah|amical|am', 18, s)).toBeNull(); // déjà dans la balise
  });
  it('ne propose rien hors crochet ou après un crochet fermé', () => {
    expect(completer('bonjour', 7, s)).toBeNull();
    expect(completer('[N:Jonah] Jo', 12, s)).toBeNull();
  });
  it('après @, propose les acteurs présents', () => {
    const acteurs = ['Frodo', 'Orque #1', 'Orque #2'];
    const c = completer('@ ', 2, s, acteurs);
    expect(c?.propositions.map((p) => p.texte)).toEqual(['(Frodo) ', '(Orque #1) ', '(Orque #2) ']);
    expect('@ '.slice(0, c?.debut)).toBe('@');
    expect(noms(completer('@(or', 4, s, acteurs))).toEqual(['(Orque #1) ', '(Orque #2) ']);
    expect(completer('@ Frapper', 9, s, acteurs)).toBeNull();
    expect(completer('=> @', 4, s, acteurs)).toBeNull();
    expect(completer('ligne\n@', 8, s, acteurs)?.debut).toBe(7);
  });
});
