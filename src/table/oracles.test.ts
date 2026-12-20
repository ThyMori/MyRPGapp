// Tests des oracles.
import { describe, expect, it } from 'vitest';
import { ajouterOracles, arbreOracles, copierOracle, ENTREES_MAX, enregistrerOracle, exporterOracles, ID_OUI_NON_ARPENTEUR, importerOracles, lignesTirage, nettoyerOracle, nettoyerOracles, ORACLES_INTEGRES, oracleDe, oracleVierge, supprimerOracle, tirerEntree, tousLesOracles, type Oracle } from './oracles';
import { analyserLigne } from './lonelog';

const perso = (id: string, nom: string, entrees: string[], extra: Partial<Oracle> = {}): Oracle => ({ ...oracleVierge(id), nom, entrees, ...extra });

describe('oracles intégrés', () => {
  it('contiennent le Oui/Non d\'Arpenteur et des oracles génériques valides', () => {
    expect(oracleDe([], ID_OUI_NON_ARPENTEUR)?.type).toBe('ouinon-arpenteur');
    expect(new Set(ORACLES_INTEGRES.map((o) => o.id)).size).toBe(ORACLES_INTEGRES.length);
    for (const o of ORACLES_INTEGRES) { expect(o.integre).toBe(true); if (o.type === 'table') expect(o.entrees.length).toBeGreaterThanOrEqual(2); }
  });
});

describe('oracles personnels', () => {
  it('refuse un oracle sans nom ou à moins de 2 entrées, borne les entrées', () => {
    expect(nettoyerOracle({ nom: '', entrees: ['a', 'b'] }, 'x')).toBeNull();
    expect(nettoyerOracle({ nom: 'N', entrees: ['a'] }, 'x')).toBeNull();
    expect(nettoyerOracle({ nom: 'N', entrees: ['a', ' ', 'b'] }, 'x')?.entrees).toEqual(['a', 'b']);
    expect(nettoyerOracle({ nom: 'N', entrees: Array.from({ length: 150 }, (_, i) => `e${i}`) }, 'x')?.entrees).toHaveLength(ENTREES_MAX);
    const o = nettoyerOracle({ nom: 'A\nB', univers: '', theme: ' ', forme: 'tirage', entrees: ['a\nb', 'c'], type: 'ouinon-arpenteur', integre: true }, 'x')!;
    expect(o).toMatchObject({ nom: 'A B', univers: 'Générique', theme: 'Divers', forme: 'tirage', type: 'table', integre: false });
    expect(o.entrees[0]).toBe('a b');
  });
  it('nettoie une liste absurde sans erreur, ids uniques, jamais ceux des intégrés', () => {
    const l = nettoyerOracles([null, { id: 'a', nom: 'A', entrees: ['1', '2'] }, { id: 'a', nom: 'B', entrees: ['1', '2'] }, { id: ID_OUI_NON_ARPENTEUR, nom: 'Faux', entrees: ['1', '2'] }, { nom: 'Sans id', entrees: ['1', '2'] }]);
    expect(l.map((o) => o.id)).toEqual(['a']);
    expect(nettoyerOracles('rien')).toEqual([]);
  });
  it('enregistre, remplace, supprime, copie', () => {
    const a = perso('a', 'A', ['1', '2']);
    let l = enregistrerOracle([], a);
    l = enregistrerOracle(l, { ...a, nom: 'A bis' });
    expect(l).toHaveLength(1); expect(l[0].nom).toBe('A bis');
    expect(enregistrerOracle(l, { ...a, id: 'b', integre: true })).toHaveLength(1); // un intégré ne s'enregistre pas
    expect(supprimerOracle(l, 'a')).toEqual([]);
    const c = copierOracle(ORACLES_INTEGRES[1], 'copie')!;
    expect(c).toMatchObject({ id: 'copie', integre: false, nom: 'Oui / Non, mais / et (d6) (copie)' });
    expect(copierOracle(ORACLES_INTEGRES[0], 'x')).toBeNull();
  });
});

describe('classement', () => {
  it('range par univers puis thème puis nom', () => {
    const l = tousLesOracles([perso('p1', 'Zèbre', ['1', '2'], { univers: 'Aventure', theme: 'Bêtes' }), perso('p2', 'Aigle', ['1', '2'], { univers: 'Aventure', theme: 'Bêtes' })]);
    const a = arbreOracles(l);
    expect(a.map((u) => u.univers)).toEqual(['Aventure', 'Générique', "L'Anneau Unique (mode Arpenteur)"]);
    expect(a[0].themes[0].oracles.map((o) => o.nom)).toEqual(['Aigle', 'Zèbre']);
    expect(a[1].themes.map((t) => t.theme)).toEqual(['Ambiance et intensité', 'Questions oui/non']);
  });
});

describe('tirage et lignes Lonelog', () => {
  const o = perso('t', 'Rencontre', ['Rien', 'Loup', 'Voyageur'], { forme: 'tirage' });
  it('tire une entrée valide pour tout hasard', () => {
    expect(tirerEntree(o, () => 0)).toEqual({ rang: 1, n: 3, entree: 'Rien' });
    expect(tirerEntree(o, () => 0.999999)).toEqual({ rang: 3, n: 3, entree: 'Voyageur' });
    expect(tirerEntree(ORACLES_INTEGRES[0], () => 0)).toBeNull();
  });
  it('écrit une réponse à une question', () => {
    const q = { ...o, forme: 'question' as const, entrees: ['Non', 'Oui, mais...'] };
    expect(lignesTirage(q, 'Le pont tient-il', 2)).toEqual(['? Le pont tient-il ?', '-> Oui, mais... (d2=2)']);
    expect(lignesTirage(q, '', 1)).toEqual(['-> Non (d2=1)']);
    expect(analyserLigne(lignesTirage(q, 'x', 2)[1])).toMatchObject({ type: 'resultat', ton: 'mitige' });
  });
  it('écrit un tirage dans une table', () => {
    expect(lignesTirage(o, '', 2)).toEqual(['tbl: Rencontre d3=2 -> Loup']);
    expect(lignesTirage(o, 'Que croise-je ?', 3)).toEqual(['? Que croise-je ?', 'tbl: Rencontre d3=3 -> Voyageur']);
    expect(analyserLigne(lignesTirage(o, '', 2)[0]).type).toBe('table');
  });
});

describe('export et import', () => {
  it('exporte seulement les oracles personnels, et les relit avec de nouveaux identifiants', () => {
    const l = [perso('a', 'A', ['1', '2']), perso('b', 'B', ['x', 'y', 'z'], { forme: 'tirage', univers: 'Mon monde', theme: 'Rues' })];
    const t = exporterOracles([...ORACLES_INTEGRES, ...l]);
    expect(t).toContain('myrpgapp-oracles');
    expect(t).not.toContain('integre');
    let n = 0;
    const r = importerOracles(t, () => `n${n++}`)!;
    expect(r.ignores).toBe(0);
    expect(r.oracles.map((o) => o.id)).toEqual(['n0', 'n1']);
    expect(r.oracles[1]).toMatchObject({ nom: 'B', univers: 'Mon monde', theme: 'Rues', forme: 'tirage', entrees: ['x', 'y', 'z'] });
    expect(ajouterOracles(l, r.oracles)).toHaveLength(4);
  });
  it('refuse ce qui n\'est pas un fichier d\'oracles, ignore les entrées invalides', () => {
    expect(importerOracles('pas du json', () => 'x')).toBeNull();
    expect(importerOracles('{"format":"autre","oracles":[]}', () => 'x')).toBeNull();
    expect(importerOracles('x'.repeat(1_000_001), () => 'x')).toBeNull();
    const r = importerOracles(JSON.stringify({ format: 'myrpgapp-oracles', oracles: [{ nom: 'Bon', entrees: ['a', 'b'] }, { nom: 'Mauvais', entrees: ['a'] }, 3] }), () => 'i')!;
    expect(r.oracles).toHaveLength(1); expect(r.ignores).toBe(2);
  });
});
