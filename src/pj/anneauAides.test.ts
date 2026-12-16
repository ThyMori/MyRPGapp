// Tests des rappels de règles des libellés.
import { describe, expect, it } from 'vitest';
import { AIDE_ATTRIBUT, AIDE_COMPETENCE, aideLibelle } from './anneauAides';
import { ATTRIBUTS, COMBAT, COMPETENCES } from './anneauDonnees';

describe('rappels de règles', () => {
  it('couvre toutes les compétences et tous les attributs', () => {
    for (const c of [...COMPETENCES, ...COMBAT]) expect(AIDE_COMPETENCE[c.id], c.id).toBeTruthy();
    for (const a of ATTRIBUTS) expect(AIDE_ATTRIBUT[a.id], a.id).toBeTruthy();
  });
  it('reconnaît les libellés de la fiche', () => {
    for (const l of ['SR', 'VALEUR', 'ENDURANCE', 'ESPOIR', 'PARADE', 'ENDURANCE ACTUELLE', 'ESPOIR ACTUEL', 'CHARGE', 'FATIGUE', 'OMBRE', 'SÉQUELLES', 'VAILLANCE', 'SAGESSE', 'Épuisé', 'Mélancolique', 'Blessé', "points d'aventure", 'points de progression', 'points de communauté']) expect(aideLibelle(l), l).not.toBe('');
    expect(aideLibelle('zzz')).toBe('');
  });
});
