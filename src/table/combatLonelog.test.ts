// Tests des add-ons combat et ressources.
import { describe, expect, it } from 'vitest';
import { adapterActeur, baliseActeur, etatCombat, instantaneRessources, ligneManche, ouvertureCombat } from './combatLonelog';
import { calculerSuivi } from './suivi';

const orque = { genre: 'adversaire' as const, nom: 'Orque #1', endurance: 7, moral: { nom: 'Haine', valeur: 2 } };
const frodo = { genre: 'pj' as const, nom: 'Frodo', endurance: 12 };

describe('combat branché sur la table', () => {
  it('écrit la balise d\'un acteur', () => {
    expect(baliseActeur(orque)).toBe('[F:Orque #1|Endurance 7|Haine 2]');
    expect(baliseActeur(frodo)).toBe('[PJ:Frodo|Endurance 12]');
    expect(baliseActeur({ ...orque, nom: 'A|B]', endurance: -3.4 })).toBe('[F:A B |Endurance 0|Haine 2]'.replace('A B ', 'A B'));
  });
  it('ouvre le combat et écrit la ligne de manche', () => {
    expect(ouvertureCombat([frodo, orque])).toEqual(['[COMBAT]', '[PJ:Frodo|Endurance 12]', '[F:Orque #1|Endurance 7|Haine 2]']);
    expect(ligneManche(2, [frodo, orque])).toBe('Rd2 Roster: [PJ:Frodo|Endurance 12] [F:Orque #1|Endurance 7|Haine 2]');
    expect(ligneManche(1, [])).toBe('Rd1');
  });
  it('sait si un combat est ouvert et à quelle manche', () => {
    expect(etatCombat([])).toEqual({ actif: false, manche: 0 });
    expect(etatCombat(['[COMBAT]', '[PJ:Frodo|Endurance 12]', 'Rd1', '@ Frapper', 'Rd2 Roster: [F:Orque #1|Endurance 3]'])).toEqual({ actif: true, manche: 2 });
    expect(etatCombat(['[COMBAT]', 'Rd1', '[/COMBAT]'])).toEqual({ actif: false, manche: 1 });
    expect(etatCombat(['[COMBAT]', 'Rd3', '[/COMBAT]', '[COMBAT]'])).toEqual({ actif: true, manche: 0 });
    expect(etatCombat(['S5 *Entrepôt* [COMBAT]', 'Rd1'])).toEqual({ actif: true, manche: 1 });
    expect(etatCombat(['S5 *Entrepôt* [COMBAT]', 'S6 *Rue*'])).toEqual({ actif: false, manche: 0 });
    expect(etatCombat(['je note le [COMBAT] en prose'])).toEqual({ actif: false, manche: 0 });
  });
  it('met le nom de l\'acteur sur ses actions', () => {
    expect(adapterActeur('@ Lance sa hache', 'Orque #1')).toBe('@(Orque #1) Lance sa hache');
    expect(adapterActeur('@(Autre) déjà dit', 'Orque #1')).toBe('@(Autre) déjà dit');
    expect(adapterActeur('d: 5 -> Touche\n@ Recule', 'Gobelin')).toBe('d: 5 -> Touche\n@(Gobelin) Recule');
    expect(adapterActeur('Il hurle', 'Orque')).toBe('Il hurle');
  });
});

describe('instantané des ressources', () => {
  it('liste ce qui reste, sans les objets épuisés', () => {
    const s = calculerSuivi(['[Inv:Torche|4]', '[Inv:Corde|1|50ft]', '[Inv:Potion|0|depleted]', '[Wealth:Or 45]']);
    expect(instantaneRessources(s)).toEqual(['[RESOURCES]', '[Wealth:Or|45]', '[Inv:Corde|1|50ft]', '[Inv:Torche|4]', '[/RESOURCES]']);
  });
  it('ne rend rien sans ressources', () => {
    expect(instantaneRessources(calculerSuivi(['[N:Jonah]']))).toEqual([]);
  });
});
