// Tests des fiches de personnage posées sur la table.
import { describe, expect, it } from 'vitest';
import { neuve } from '../brp/sanitize';
import { emptyCharacter } from '../characters/sanitize';
import { actualiserFiches, creerFiche, entreeBrp, entreeTor, ficheDeja, toutesLesEntrees } from './fiches';
import { sanitizeObjet, sanitizeTable } from './sanitize';
import type { FicheTable } from './model';

describe('fiches sur la table', () => {
  const brp = { ...neuve('b1', 1), nom: 'Aldo', profession: 'Pilote' }; // une fiche BRP
  const tor = { ...emptyCharacter('t1', 1), nom: 'Frodo' }; // une fiche de l'écran Personnages

  it('résume une fiche BRP', () => {
    const e = entreeBrp(brp);
    expect(e).toMatchObject({ jeu: 'brp', genre: 'pj', persoId: 'b1', nom: 'Aldo', sous: 'Pilote' });
    expect(e.lignes[0]).toMatch(/^PV \d+ \/ \d+ · PP \d+ \/ \d+$/);
  });

  it('résume une fiche de l\'écran Personnages', () => {
    const e = entreeTor(tor);
    expect(e).toMatchObject({ jeu: 'tor', persoId: 't1', nom: 'Frodo' });
    expect(e.lignes.some((l) => l.startsWith('Endurance'))).toBe(true);
  });

  it('liste toutes les fiches', () => {
    expect(toutesLesEntrees([brp], [tor]).map((e) => e.persoId)).toEqual(['t1', 'b1']);
  });

  it('crée une fiche centrée, au-dessus de tout', () => {
    const f = creerFiche([], 100, 100, entreeBrp(brp), 'f1');
    expect(f).toMatchObject({ type: 'fiche', id: 'f1', jeu: 'brp', persoId: 'b1', z: 1 });
    expect(f.x + f.w / 2).toBeCloseTo(100, 0);
  });

  it('retrouve une fiche déjà posée', () => {
    const f = creerFiche([], 0, 0, entreeBrp(brp));
    expect(ficheDeja([f], 'brp', 'b1')?.id).toBe(f.id);
    expect(ficheDeja([f], 'tor', 'b1')).toBeUndefined();
  });

  it('actualise le résumé, et rend la même liste si rien ne change', () => {
    const f = creerFiche([], 0, 0, entreeBrp(brp));
    const mm = [f];
    expect(actualiserFiches(mm, [entreeBrp(brp)])).toBe(mm);
    const res = actualiserFiches(mm, [entreeBrp({ ...brp, nom: 'Aldo II' })]) as FicheTable[];
    expect(res[0].nom).toBe('Aldo II');
    expect(actualiserFiches(mm, [])).toBe(mm); // fiche supprimée : résumé gardé
  });

  it('survit à la remise en ordre, et refuse une fiche sans lien', () => {
    const f = creerFiche([], 0, 0, entreeTor(tor));
    expect(sanitizeObjet(JSON.parse(JSON.stringify(f)))).toMatchObject({ type: 'fiche', persoId: 't1', jeu: 'tor' });
    expect(sanitizeObjet({ ...f, persoId: '' })).toBeNull();
    expect(sanitizeObjet({ ...f, jeu: 'x' })).toBeNull();
    const t = sanitizeTable({ id: 'a', nom: 'T', objets: [f, { ...f, id: 'g', lignes: Array(20).fill('x'.repeat(500)) }] });
    expect((t?.objets[1] as FicheTable).lignes).toHaveLength(6);
    expect((t?.objets[1] as FicheTable).lignes[0]).toHaveLength(80);
  });
});
