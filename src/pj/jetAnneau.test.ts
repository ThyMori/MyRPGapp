// Tests des jets de compétence de L'Anneau Unique.
import { describe, expect, it } from 'vitest';
import { ficheVierge } from './anneau';
import { desJetAnneau, evaluerJetAnneau, modeAutomatique, parametresJet } from './jetAnneau';
import type { DeTire } from '../table/des';

const destin = (face: number, ecarte = false): DeTire => ({ type: 'd12a', face, valeur: face === 11 ? 0 : face, ...(ecarte ? { ecarte } : {}) });
const maitrise = (face: number): DeTire => ({ type: 'd6s', face, valeur: face });
const p = (o: Partial<ReturnType<typeof base>> = {}) => ({ ...base(), ...o });
const base = () => ({ nom: 'Athlétisme', favorite: false, rang: 2, sr: 14, epuise: false, melancolique: false });

describe('jet de compétence', () => {
  it('lit le rang et le SR de la fiche', () => {
    const f = ficheVierge('a', 'Frodo', 0); f.attributs.corps = 6; f.competences.athletisme.rang = 3; f.epuise = true; f.combat.epees = 2;
    expect(parametresJet(f, 'athletisme')).toMatchObject({ nom: 'Athlétisme', rang: 3, sr: 14, epuise: true });
    expect(parametresJet(f, 'epees')?.rang).toBe(2);
    expect(parametresJet(f, 'inconnue')).toBeNull();
  });
  it('une compétence favorite favorise le dé du Destin, DIS l’annule', () => {
    const f = ficheVierge('a', 'Frodo', 0); f.competences.chasse.favorite = true;
    expect(parametresJet(f, 'chasse')?.favorite).toBe(true);
    expect(modeAutomatique(true, 'normal').mode).toBe('adv');
    expect(modeAutomatique(true, 'dis').mode).toBe('normal');
    expect(modeAutomatique(false, 'dis').mode).toBe('dis');
  });
  it('donne une pastille par dé et un verdict', () => {
    const r = evaluerJetAnneau([destin(5, false), destin(2, true), maitrise(6), maitrise(2)], p({ epuise: true }), 'adv');
    expect(r.des.map((d) => d.texte)).toEqual(['5', '2', '6ᚱ', '2']);
    expect(r.des.map((d) => d.ecarte === true)).toEqual([false, true, false, true]);
    expect(r.verdict).toEqual({ texte: 'Échec', ok: false }); // 5 + 6 = 11 < 14
  });
  it('lance un dé du Destin et un dé de Maîtrise par rang', () => {
    const d = desJetAnneau(3, 'normal', () => 0.5);
    expect(d.filter((x) => x.type === 'd12a')).toHaveLength(1);
    expect(d.filter((x) => x.type === 'd6s')).toHaveLength(3);
  });
  it('favorisé garde le meilleur dé du Destin et écarte l’autre', () => {
    const suite = [0.1, 0.8]; let i = 0; // face 2 puis face 10
    const d = desJetAnneau(0, 'adv', () => suite[i++]);
    expect(d.find((x) => !x.ecarte)?.face).toBe(10);
    expect(d.filter((x) => x.ecarte)).toHaveLength(1);
    const j = [0.1, 0.8]; let k = 0;
    expect(desJetAnneau(0, 'dis', () => j[k++]).find((x) => !x.ecarte)?.face).toBe(2);
  });
  it('additionne, compare au SR et compte les runes', () => {
    const r = evaluerJetAnneau([destin(5), maitrise(6), maitrise(3)], p());
    expect(r.total).toBe(14); expect(r.reussi).toBe(true); expect(r.niveau).toBe('grande');
    expect(evaluerJetAnneau([destin(1), maitrise(2), maitrise(3)], p()).reussi).toBe(false);
    expect(evaluerJetAnneau([destin(2), maitrise(6), maitrise(6)], p({ sr: 30 })).reussi).toBe(false);
    expect(evaluerJetAnneau([destin(10), maitrise(6), maitrise(6)], p()).niveau).toBe('extraordinaire');
  });
  it('Gandalf réussit toujours, l’Œil vaut 0', () => {
    expect(evaluerJetAnneau([destin(12)], p({ sr: 99, rang: 0 })).reussi).toBe(true);
    const r = evaluerJetAnneau([destin(11), maitrise(4)], p());
    expect(r.total).toBe(4);
  });
  it('Épuisé annule les 1 à 3, Mélancolique + Œil échoue, le modificateur s’ajoute', () => {
    expect(evaluerJetAnneau([destin(4), maitrise(2), maitrise(5)], p({ epuise: true })).total).toBe(9);
    expect(evaluerJetAnneau([destin(11), maitrise(6), maitrise(6)], p({ melancolique: true, sr: 2 })).reussi).toBe(false);
    expect(evaluerJetAnneau([destin(4)], p({ rang: 0 }), 'normal', 3).total).toBe(7);
  });
});
