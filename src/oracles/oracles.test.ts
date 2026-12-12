// Tests des oracles : tables de départ, Oui/Non, lecture d'un dé, recherche, classement, oracles de l'utilisateur.
import { describe, expect, it } from 'vitest'; // outils de test
import { ACTION, DE_DEPART, DEFINITION, OUI_NON, THEME, chercher, entreeDe, lireDe, lireEntrees, parThemes, resoudreOuiNon, sanitizeOraclesPerso, tailleDe, type Oracle } from './oracles'; // fonctions testées

describe('tables de départ', () => {
  it('ont chacune 100 entrées, sans doublon ni entrée vide', () => {
    for (const o of [ACTION, THEME, DEFINITION]) {
      expect(o.entrees).toHaveLength(100); // un d100
      expect(new Set(o.entrees).size).toBe(100); // aucun doublon
      expect(o.entrees.every((e) => e.trim() !== '')).toBe(true); // aucune entrée vide
    }
  });
  it('donnent l’entrée numérotée à partir de 1', () => {
    expect(entreeDe(ACTION, 1)).toBe('Chercher');
    expect(entreeDe(ACTION, 100)).toBe('Changer');
    expect(entreeDe(ACTION, 0)).toBeNull();
    expect(entreeDe(ACTION, 101)).toBeNull();
    expect(entreeDe(OUI_NON, 5)).toBeNull(); // pas une table
  });
  it('ont des identifiants uniques et le bon dé', () => {
    expect(new Set(DE_DEPART.map((o) => o.id)).size).toBe(DE_DEPART.length);
    expect(tailleDe(OUI_NON)).toBe(100);
    expect(tailleDe(THEME)).toBe(100);
  });
});

describe('Oui / Non', () => {
  it('répond Oui sous le seuil et Non au-dessus', () => {
    expect(resoudreOuiNon(30, 50).oui).toBe(true);
    expect(resoudreOuiNon(50, 50).oui).toBe(true); // le seuil compte comme Oui
    expect(resoudreOuiNon(51, 50).oui).toBe(false);
  });
  it('ajoute « et… » aux jets extrêmes et « mais… » près du seuil', () => {
    expect(resoudreOuiNon(5, 50).texte).toBe('Oui, et…'); // très bas
    expect(resoudreOuiNon(95, 50).texte).toBe('Non, et…'); // très haut
    expect(resoudreOuiNon(48, 50).texte).toBe('Oui, mais…'); // juste sous le seuil
    expect(resoudreOuiNon(53, 50).texte).toBe('Non, mais…'); // juste au-dessus
    expect(resoudreOuiNon(25, 50).texte).toBe('Oui'); // plein milieu
    expect(resoudreOuiNon(75, 50).texte).toBe('Non');
  });
  it('couvre tous les dés sans erreur pour chaque probabilité', () => {
    for (const seuil of [10, 25, 50, 75, 90]) for (let de = 1; de <= 100; de++) expect(resoudreOuiNon(de, seuil).texte).toMatch(/^(Oui|Non)(, (et|mais)…)?$/);
  });
});

describe('dé tapé à la main', () => {
  it('accepte 1 à 100, et 00 pour 100', () => {
    expect(lireDe('42', 100)).toBe(42);
    expect(lireDe(' 7 ', 100)).toBe(7);
    expect(lireDe('100', 100)).toBe(100);
    expect(lireDe('00', 100)).toBe(100);
    expect(lireDe('0', 100)).toBe(100);
  });
  it('refuse le reste', () => {
    expect(lireDe('101', 100)).toBeNull();
    expect(lireDe('', 100)).toBeNull();
    expect(lireDe('4,5', 100)).toBeNull();
    expect(lireDe('abc', 100)).toBeNull();
    expect(lireDe('0', 20)).toBeNull(); // 00 n'est un 100 que pour un d100
    expect(lireDe('21', 20)).toBeNull();
  });
});

describe('recherche et classement', () => {
  it('cherche sans tenir compte des accents ni des majuscules, dans le nom et les entrées', () => {
    expect(chercher(DE_DEPART, 'THEME').map((o) => o.id)).toContain('theme'); // « Thème (nom) » (les autres le citent dans leur description)
    expect(chercher(DE_DEPART, 'verbe').map((o) => o.id)).toEqual(['action']);
    expect(chercher(DE_DEPART, 'tempete').map((o) => o.id)).toContain('theme'); // une entrée (« Tempête »)
    expect(chercher(DE_DEPART, 'inspiration')).toHaveLength(3); // le thème
    expect(chercher(DE_DEPART, 'inspiration verbe')).toHaveLength(1); // plusieurs mots
    expect(chercher(DE_DEPART, 'zzzz')).toEqual([]);
    expect(chercher(DE_DEPART, '  ')).toHaveLength(DE_DEPART.length); // pas de recherche
  });
  it('classe par thème : Questions, Inspiration, puis les autres', () => {
    const perso: Oracle = { id: 'p', theme: 'Auberge', nom: 'Client', description: '', type: 'table', entrees: ['a', 'b'], perso: true };
    const z: Oracle = { ...perso, id: 'z', theme: 'Zone' };
    expect(parThemes([z, perso, ...DE_DEPART]).map((g) => g.theme)).toEqual(['Questions', 'Inspiration', 'Auberge', 'Zone']);
  });
});

describe('oracles de l’utilisateur', () => {
  it('lit des entrées tapées, numérotées ou non', () => {
    expect(lireEntrees('1. Loup\n2: Ours\n- Cerf\n\n  Lynx  ')).toEqual(['Loup', 'Ours', 'Cerf', 'Lynx']);
    expect(lireEntrees('x\n'.repeat(150))).toHaveLength(100); // plafonné
  });
  it('remet en ordre ce qui vient du stockage', () => {
    expect(sanitizeOraclesPerso('oups')).toEqual([]);
    const l = sanitizeOraclesPerso([{ nom: 'Rencontre', theme: '', entrees: ['a', 'b', ' '] }, { nom: '', entrees: ['a', 'b'] }, { nom: 'Court', entrees: ['a'] }, null, { id: 'action', nom: 'Doublon', entrees: ['x', 'y'] }]);
    expect(l).toHaveLength(2); // seules les tables valides restent
    expect(l[0].theme).toBe('Mes oracles'); // thème par défaut
    expect(l[0].entrees).toEqual(['a', 'b']); // entrée vide retirée
    expect(l[0].perso).toBe(true);
    expect(l[1].id).not.toBe('action'); // ne prend pas l'identifiant d'un oracle de départ
    expect(tailleDe(l[0])).toBe(2);
  });
});
