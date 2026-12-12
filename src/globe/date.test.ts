// Tests de la date du monde.
import { describe, expect, it } from 'vitest'; // outils de test
import { choisirCarte, comparer, corriger, decalerMois, enTexte, grilleMois, jourSemaine, joursDuMois, maintenant } from './date'; // code testé

const ANNEES = [-500, -1, 1, 100, 1492, 1500, 1914, 1945, 2010, 2012]; // extrait de la liste

describe('date du monde', () => {
  it('connaît les jours des mois', () => {
    expect(joursDuMois(2024, 2)).toBe(29); // bissextile
    expect(joursDuMois(1900, 2)).toBe(28); // siècle non bissextile
    expect(joursDuMois(2000, 2)).toBe(29); // siècle bissextile
    expect(joursDuMois(2026, 4)).toBe(30); // avril
  });
  it('corrige une saisie invalide', () => {
    expect(corriger({ annee: 2025, mois: 2, jour: 31, heure: 30, minute: -4 })).toEqual({ annee: 2025, mois: 2, jour: 28, heure: 23, minute: 0 }); // tout ramené dans les bornes
    expect(corriger({ annee: 99999, mois: 13, jour: 1, heure: 0, minute: 0 }).annee).toBe(9999); // futur borné
  });
  it('écrit la date en français', () => {
    expect(enTexte({ annee: 2026, mois: 12, jour: 12, heure: 1, minute: 5 })).toBe('12 décembre 2026, 01:05'); // aujourd'hui
    expect(enTexte({ annee: 1789, mois: 7, jour: 1, heure: 8, minute: 0 })).toBe('1er juillet 1789, 08:00'); // premier du mois
    expect(enTexte({ annee: -500, mois: 3, jour: 3, heure: 8, minute: 0 })).toContain('500 av. J.-C.'); // avant J.-C.
  });
  it('compare deux instants', () => {
    expect(comparer(maintenant(new Date(2026, 0, 1)), maintenant(new Date(2027, 0, 1)))).toBe(-1); // avant
    expect(comparer(maintenant(new Date(2026, 0, 1)), maintenant(new Date(2026, 0, 1)))).toBe(0); // égal
  });
  it('choisit la carte la plus proche avant la date', () => {
    expect(choisirCarte(ANNEES, 1500)).toEqual({ type: 'historique', annee: 1500 }); // pile
    expect(choisirCarte(ANNEES, 1600)).toEqual({ type: 'historique', annee: 1500 }); // la dernière avant
    expect(choisirCarte(ANNEES, -3000)).toEqual({ type: 'historique', annee: -500 }); // avant la première : la première
    expect(choisirCarte(ANNEES, 2012)).toEqual({ type: 'historique', annee: 2012 }); // dernière carte
  });
  it('utilise les frontières actuelles après la dernière carte et dans le futur', () => {
    expect(choisirCarte(ANNEES, 2026)).toEqual({ type: 'actuelle' }); // aujourd'hui
    expect(choisirCarte(ANNEES, 3000)).toEqual({ type: 'actuelle' }); // futur
  });
  it('trouve le jour de la semaine', () => {
    expect(jourSemaine(2026, 12, 12)).toBe(5); // samedi 12 décembre 2026
    expect(jourSemaine(1970, 1, 1)).toBe(3); // jeudi
    expect(jourSemaine(1789, 7, 14)).toBe(1); // mardi 14 juillet 1789
    expect(jourSemaine(2000, 2, 29)).toBe(1); // mardi 29 février 2000
  });
  it('dessine la grille du mois, lundi en premier', () => {
    const g = grilleMois(2026, 12); // décembre 2026 : le 1er est un mardi
    expect(g[0][0]).toBeNull(); // lundi vide
    expect(g[0][1]).toBe(1); // mardi 1er
    expect(g.flat().filter((x) => x !== null)).toHaveLength(31); // 31 jours
    expect(g.every((s) => s.length === 7)).toBe(true); // semaines complètes
  });
  it('change de mois sans sortir du calendrier', () => {
    const i = { annee: 2026, mois: 1, jour: 31, heure: 0, minute: 0 }; // 31 janvier
    expect(decalerMois(i, 1)).toMatchObject({ annee: 2026, mois: 2, jour: 28 }); // février : jour ramené
    expect(decalerMois(i, -1)).toMatchObject({ annee: 2025, mois: 12, jour: 31 }); // décembre précédent
    expect(decalerMois(i, 12).annee).toBe(2027); // un an plus tard
  });
});
