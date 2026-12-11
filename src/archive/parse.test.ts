// Tests de la lecture de l'archive.
import { describe, expect, it } from 'vitest'; // outils de test
import { classer, filtrer, lireBlocs, lireFichier, segmenter, separerEntete, titreDe } from './parse'; // fonctions testées

describe('separerEntete', () => {
  it('lit les clés de l’en-tête et rend le corps', () => {
    const r = separerEntete('---\ntitre: Survie\ntype: regle\n---\n# Survie\nTexte'); // fichier type
    expect(r.meta).toEqual({ titre: 'Survie', type: 'regle' }); // clés lues
    expect(r.corps).toBe('# Survie\nTexte'); // corps
  });
  it('ne touche à rien sans en-tête, ni si l’en-tête n’est pas fermé', () => {
    expect(separerEntete('# Titre').meta).toEqual({}); // pas d'en-tête
    expect(separerEntete('---\ntitre: A\nsuite').meta).toEqual({}); // jamais fermé
  });
  it('accepte les fins de ligne Windows', () => {
    expect(separerEntete('---\r\ntitre: A\r\n---\r\ncorps').meta.titre).toBe('A'); // CRLF
  });
});

describe('segmenter', () => {
  it('repère le gras et le code', () => {
    expect(segmenter('un **mot** et `x`')).toEqual([{ texte: 'un ' }, { texte: 'mot', gras: true }, { texte: ' et ' }, { texte: 'x', code: true }]); // trois styles
  });
  it('laisse les astérisques isolés', () => {
    expect(segmenter('2 * 3')).toEqual([{ texte: '2 * 3' }]); // pas du gras
  });
});

describe('lireBlocs', () => {
  it('lit titres, paragraphes, listes et tableaux', () => {
    const b = lireBlocs('# T\n\nUne ligne\nsuite.\n\n- a\n- b\n\n1. x\n2. y\n\n| A | B |\n| --- | --- |\n| 1 | 2 |'); // exemple
    expect(b.map((x) => x.type)).toEqual(['titre', 'para', 'liste', 'liste', 'tableau']); // ordre des blocs
    expect(b[1]).toMatchObject({ type: 'para', segments: [{ texte: 'Une ligne suite.' }] }); // lignes jointes
    expect(b[2]).toMatchObject({ type: 'liste', ordonnee: false }); // puces
    expect(b[3]).toMatchObject({ type: 'liste', ordonnee: true }); // numérotée
    const t = b[4]; // le tableau
    if (t.type !== 'tableau') throw new Error('tableau attendu'); // contrôle de type
    expect(t.entetes).toHaveLength(2); // deux colonnes
    expect(t.lignes).toHaveLength(1); // une ligne de données, sans la ligne « --- »
  });
  it('garde un bloc de code tel quel, même avec des --- dedans', () => {
    const b = lireBlocs('```\n---\ntitre: A\n---\n```'); // code
    expect(b).toEqual([{ type: 'code', texte: '---\ntitre: A\n---' }]); // intact
  });
});

describe('classer et filtrer', () => {
  const f = [
    lireFichier('regles/b.md', '---\ntitre: Zèbre\ntype: regle\n---\nTexte sur la rivière'), // une règle
    lireFichier('regles/a.md', '---\ntitre: Abri\ntype: regle\nsources: création\n---\nTexte'), // une autre
    lireFichier('x.md', '---\ntitre: Divers\n---\nrien'), // sans type
  ];
  it('groupe par famille, trie par titre et garde les fichiers sans famille', () => {
    const g = classer(f); // groupes
    expect(g.map((x) => x.libelle)).toEqual(['Règles', 'Autres']); // familles non vides seulement
    expect(g[0].fichiers.map(titreDe)).toEqual(['Abri', 'Zèbre']); // tri
  });
  it('cherche sans tenir compte des accents ni de la casse', () => {
    expect(filtrer(f, 'RIVIERE').map(titreDe)).toEqual(['Zèbre']); // accent et casse
    expect(filtrer(f, '').length).toBe(3); // pas de recherche : tout
    expect(filtrer(f, 'création').map(titreDe)).toEqual(['Abri']); // cherche aussi dans la source
  });
  it('donne un titre de repli', () => {
    expect(titreDe(lireFichier('regles/sans-titre.md', 'texte'))).toBe('sans-titre'); // nom du fichier
  });
});
