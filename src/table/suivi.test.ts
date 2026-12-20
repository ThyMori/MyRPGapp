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
  const s = calculerSuivi(['[N:Jonah|amical]', '[N:Jocelyn]', '[L:Phare]']);
  it('propose les noms connus du genre tapé', () => {
    const t = 'Je vois [N:Jo';
    const c = completer(t, t.length, s);
    expect(c?.propositions.sort()).toEqual(['Jocelyn', 'Jonah']);
    expect(t.slice(c?.debut)).toBe('Jo');
  });
  it('propose aussi dans une référence et ne propose pas un nom déjà complet', () => {
    expect(completer('[#L:Ph', 6, s)?.propositions).toEqual(['Phare']);
    expect(completer('[N:Jonah', 8, s)).toBeNull();
  });
  it('propose les genres après un crochet', () => {
    expect(completer('[Fi', 3, s)?.propositions).toEqual(['Fil:']);
    expect(completer('[', 1, s)?.propositions).toContain('N:');
  });
  it('ne propose rien hors crochet, après | ou crochet fermé', () => {
    expect(completer('bonjour', 7, s)).toBeNull();
    expect(completer('[N:Jonah|am', 11, s)).toBeNull();
    expect(completer('[N:Jonah] Jo', 12, s)).toBeNull();
  });
});
