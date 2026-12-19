// Tests du catalogue d'adversaires du livre.
import { describe, expect, it } from 'vitest';
import { nettoyerAdvs } from './adversaire';
import { ajouterCatalogue, CAPACITES, ENTREES, texteCapacites } from './catalogueAdversaires';

describe('catalogue des adversaires', () => {
  it('a des identifiants uniques et des profils sensés', () => {
    expect(new Set(ENTREES.map((e) => e.cle)).size).toBe(ENTREES.length);
    for (const e of ENTREES) { expect(e.niveau).toBeGreaterThan(0); expect(e.endurance).toBeGreaterThan(0); expect(e.puissance).toBeGreaterThan(0); expect(e.valeur).toBe(e.niveau); }
  });
  it('résume chaque capacité utilisée', () => {
    for (const e of ENTREES) for (const c of e.capacites) expect(CAPACITES[c] ?? CAPACITES[c.replace(/\s*\(.*\)$/, '')], `${e.nom} : ${c}`).toBeTruthy();
  });
  it('écrit la Haine ou la Détermination dans le texte', () => {
    expect(texteCapacites({ moral: 'haine', capacites: ['Peur du feu'] })).toContain('1 Haine');
    expect(texteCapacites({ moral: 'determination', capacites: ['Cri de triomphe (Bandits)'] })).toContain('autres Bandits');
  });
  it('ajoute sans doublon ni écrasement, avec dossiers valides', () => {
    const b0 = nettoyerAdvs(null); const b1 = ajouterCatalogue(b0, 1); expect(b1.fiches).toHaveLength(ENTREES.length);
    const mod = { ...b1, fiches: b1.fiches.map((f) => (f.id === 'livre-larron' ? { ...f, nom: 'Mon larron' } : f)) };
    const b2 = ajouterCatalogue(mod, 2); expect(b2.fiches).toHaveLength(ENTREES.length); expect(b2.fiches.find((f) => f.id === 'livre-larron')?.nom).toBe('Mon larron');
    expect(nettoyerAdvs(JSON.parse(JSON.stringify(b2))).fiches.every((f) => f.dossier !== null)).toBe(true); // tous rangés dans un dossier connu
  });
});
