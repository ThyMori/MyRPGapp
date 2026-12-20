// Tests des tables multiples : registre, clés, fichier d'export et d'import.
import { describe, expect, it } from 'vitest'; // outils de test
import { PRINCIPALE, ajouterTable, cleStockage, construireFichier, imagesDeCartes, lireFichier, nettoyerRegistre, nomFichierTable, nomLibre, ouvrirTable, registreDepart, renommerImages, renommerTable, supprimerTable } from './tables'; // fonctions testées

const ok = (s: unknown): boolean => typeof s === 'string' && s.startsWith('data:image/'); // faux contrôle d'image

describe('registre des tables', () => {
  it('démarre avec la table d\'origine', () => {
    const r = registreDepart(5); // départ
    expect(r.active).toBe(PRINCIPALE); expect(r.tables).toHaveLength(1);
  });
  it('se nettoie : doublons, identifiants absurdes, table ouverte inconnue', () => {
    const r = nettoyerRegistre({ active: 'zzz', tables: [{ id: 'a', nom: 'A' }, { id: 'a', nom: 'B' }, { id: '../x', nom: 'X' }, 42] }, 1);
    expect(r.tables.map((t) => t.id)).toEqual(['a']); expect(r.active).toBe('a'); // un seul, ouvert
    expect(nettoyerRegistre('n\'importe quoi', 1).tables[0].id).toBe(PRINCIPALE); // repli
  });
  it('ajoute, renomme, ouvre et supprime avec les garde-fous', () => {
    let r = registreDepart(1);
    r = ajouterTable(r, 'b', 'Ma table', 2); // même nom que l'existante
    expect(r.tables[1].nom).toBe('Ma table (2)'); // nom rendu unique
    expect(ajouterTable(r, 'b', 'Autre', 3)).toBe(r); // identifiant déjà pris
    r = renommerTable(r, 'b', 'Ma table'); // son propre nom ailleurs : devient unique
    expect(r.tables[1].nom).toBe('Ma table (2)');
    r = renommerTable(r, 'b', 'Mordor'); expect(r.tables[1].nom).toBe('Mordor');
    expect(supprimerTable(r, PRINCIPALE)).toBe(r); // table ouverte : refus
    r = ouvrirTable(r, 'b'); expect(r.active).toBe('b');
    r = supprimerTable(r, PRINCIPALE); expect(r.tables.map((t) => t.id)).toEqual(['b']);
    expect(supprimerTable(r, 'b')).toBe(r); // dernière : refus
  });
  it('un nom vide devient « Table »', () => { expect(nomLibre(registreDepart(1), '   ')).toBe('Table'); });
});

describe('clés de stockage', () => {
  it('garde les clés historiques pour la table d\'origine', () => { expect(cleStockage(PRINCIPALE, 'cartes')).toBe('cartes'); });
  it('sépare les données des autres tables mais pas les réglages de l\'appareil', () => {
    expect(cleStockage('x1', 'table-vierge')).toBe('t.x1.table-vierge');
    expect(cleStockage('x1', 'pj.voyage')).toBe('t.x1.pj.voyage');
    expect(cleStockage('x1', 'selection.barre')).toBe('selection.barre'); // réglage de l'appareil
  });
});

describe('fichier de table', () => {
  const donnees = { 'table-vierge': { objets: [{ imageId: 'img1' }] }, cartes: { cartes: [{ imageId: 'img1', nom: 'img1' }] }, autre: 1 };
  const images = { img1: 'data:image/jpeg;base64,AAAA', 'img1.mini': 'data:image/jpeg;base64,BBBB' };
  it('liste les images d\'une bibliothèque', () => {
    expect(imagesDeCartes({ cartes: [{ imageId: 'a' }, { imageId: 'a' }, { x: 1 }] })).toEqual(['a', 'a.mini']); expect(imagesDeCartes(null)).toEqual([]);
  });
  it('fait l\'aller-retour et ignore les clés inconnues', () => {
    const t = construireFichier('Ma partie', donnees, images, 0, '0.114.0'); // export
    const c = lireFichier(t, ok); // import
    expect(typeof c).toBe('object'); if (typeof c === 'string') return;
    expect(c.nom).toBe('Ma partie'); expect(Object.keys(c.donnees).sort()).toEqual(['cartes', 'table-vierge']); expect(Object.keys(c.images)).toHaveLength(2);
  });
  it('refuse un fichier étranger, abîmé ou plus récent', () => {
    expect(typeof lireFichier('pas du json', ok)).toBe('string');
    expect(typeof lireFichier('{"format":"autre"}', ok)).toBe('string');
    expect(lireFichier('{"format":"myrpgapp-table","version":99}', ok)).toContain('plus récente');
  });
  it('écarte les images dangereuses et les identifiants absurdes', () => {
    const t = JSON.stringify({ format: 'myrpgapp-table', version: 1, nom: 'x', donnees: {}, images: { a: 'data:image/svg+xml;base64,AA', '../b': 'data:image/png;base64,AA', c: 'data:image/png;base64,AA' } });
    const c = lireFichier(t, (s) => typeof s === 'string' && s.startsWith('data:image/png')); if (typeof c === 'string') throw new Error(c);
    expect(Object.keys(c.images)).toEqual(['c']);
  });
  it('donne de nouveaux identifiants aux images, partout', () => {
    let n = 0; const r = renommerImages({ nom: 'x', donnees, images }, () => `n${++n}`);
    expect(Object.keys(r.images).sort()).toEqual(['n1', 'n1.mini']);
    expect(JSON.stringify(r.donnees)).not.toContain('img1'); // plus d'ancien identifiant (le nom de la carte ressemblait à l'identifiant : remplacé aussi, sans gravité)
    expect((r.donnees['table-vierge'] as { objets: { imageId: string }[] }).objets[0].imageId).toBe('n1');
  });
  it('nomme le fichier sans accents', () => {
    expect(nomFichierTable('Été à Bree !', Date.UTC(2026, 11, 20))).toBe('table-ete-a-bree-2026-12-20.myrpgapp.json');
  });
});
