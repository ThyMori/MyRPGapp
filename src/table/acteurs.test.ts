// Tests des règles « qui écrit @ pour qui ».
import { describe, expect, it } from 'vitest';
import type { Locuteur } from './chat';
import { redistribuerMJ, restreindreActeur, trouverPerso } from './acteurs';

const tor: Locuteur = { type: 'perso', persoId: 't', nom: 'Torwald, fils de Leiknir' };
const mar: Locuteur = { type: 'perso', persoId: 'm', nom: 'Mara' };
const ps = [tor, mar];

describe('acteurs', () => {
  it('retrouve un personnage par nom entier, court ou sans accent', () => {
    expect(trouverPerso('Torwald, fils de Leiknir', ps)).toBe(tor); expect(trouverPerso('torwald', ps)).toBe(tor); expect(trouverPerso('Inconnu', ps)).toBeNull();
  });
  it('le MJ qui écrit @(Perso) parle comme ce personnage', () => {
    expect(redistribuerMJ('@(Torwald, fils de Leiknir) commande un verre', ps)).toEqual([{ qui: tor, texte: '@ commande un verre' }]);
  });
  it('mélange : le reste garde le MJ, les lignes voisines se regroupent', () => {
    const r = redistribuerMJ('Il pleut\n@(Torwald) entre\n@(Torwald) boit\n@(Mara) sourit\n@(Orque) grogne', ps);
    expect(r.map((x) => [x.qui?.nom ?? null, x.texte])).toEqual([[null, 'Il pleut'], [tor.nom, '@ entre\n@ boit'], ['Mara', '@ sourit'], [null, '@(Orque) grogne']]);
  });
  it('un personnage ne peut agir que pour lui', () => {
    expect(restreindreActeur('@(Mara) sourit', tor, ps)).toHaveProperty('erreur');
    expect(restreindreActeur('@(Torwald) entre\n? et alors ?', tor, ps)).toEqual({ texte: '@ entre\n? et alors ?' });
    expect(restreindreActeur('@ entre', tor, ps)).toEqual({ texte: '@ entre' });
  });
});
