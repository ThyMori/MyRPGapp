// Tests des sessions du chat.
import { describe, expect, it } from 'vitest';
import type { MessageChat } from './chat';
import { importerSessions, cloturer, nettoyerArchives, nettoyerCourante, recentesD, renommerArchive, renommerCourante, sessionDepart, SESSIONS_MAX, supprimerArchive, titreSur } from './sessions';

const m = (id: string): MessageChat => ({ id, t: 1, qui: { type: 'mj', nom: 'MJ' }, texte: id });

describe('sessions du chat', () => {
  it('clôturer archive les messages et ouvre la session suivante', () => {
    const r = cloturer(sessionDepart(1, 0), [m('a'), m('b')], [], 'x', 500);
    expect(r.archives).toHaveLength(1);
    expect(r.archives[0]).toMatchObject({ id: 'x', numero: 1, titre: 'Session 1', debut: 0, fin: 500 });
    expect(r.archives[0].messages.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.messages).toEqual([]);
    expect(r.courante).toMatchObject({ numero: 2, titre: 'Session 2', debut: 500 });
  });
  it('une session vide n\'est pas archivée et garde son numéro', () => {
    const c = sessionDepart(3, 0);
    const r = cloturer(c, [], [], 'x', 9);
    expect(r.archives).toEqual([]);
    expect(r.courante).toEqual(c);
  });
  it('garde le titre choisi à l\'archivage, et borne le nombre d\'archives', () => {
    const r = cloturer(renommerCourante(sessionDepart(1, 0), '  Le phare  '), [m('a')], [], 'x', 1);
    expect(r.archives[0].titre).toBe('Le phare');
    let a = [] as ReturnType<typeof cloturer>['archives'];
    for (let i = 0; i < SESSIONS_MAX + 3; i++) a = cloturer(sessionDepart(i + 1, 0), [m('a')], a, `s${i}`, i).archives;
    expect(a).toHaveLength(SESSIONS_MAX);
    expect(a[0].id).toBe('s3');
  });
  it('renomme, supprime et trie les archives', () => {
    const a = cloturer(sessionDepart(1, 0), [m('a')], cloturer(sessionDepart(2, 0), [m('b')], [], 'vieux', 10).archives, 'neuf', 20).archives;
    expect(recentesD(a).map((s) => s.id)).toEqual(['neuf', 'vieux']);
    expect(renommerArchive(a, 'vieux', 'Prologue').find((s) => s.id === 'vieux')?.titre).toBe('Prologue');
    expect(renommerArchive(a, 'vieux', '   ').find((s) => s.id === 'vieux')?.titre).toBe('Session 2');
    expect(supprimerArchive(a, 'vieux').map((s) => s.id)).toEqual(['neuf']);
    expect(titreSur('x'.repeat(200), 1)).toHaveLength(80);
  });
  it('nettoie un état absurde sans erreur', () => {
    expect(nettoyerCourante(42)).toMatchObject({ numero: 1, titre: 'Session 1' });
    expect(nettoyerCourante({ numero: -4, titre: 7 }).numero).toBe(1);
    expect(nettoyerCourante({ numero: 5, titre: 'Fin' })).toMatchObject({ numero: 5, titre: 'Fin' });
    const a = nettoyerArchives([null, { id: 'a', numero: 2, messages: [{ id: 'm', texte: 'ok' }] }, { id: 'a' }, { numero: 3 }, { id: 'b', messages: 'non' }]);
    expect(a.map((s) => s.id)).toEqual(['a', 'b']);
    expect(a[0].messages).toHaveLength(1);
    expect(a[1].messages).toEqual([]);
    expect(nettoyerArchives('rien')).toEqual([]);
  });
  it('importe des sessions à la suite des archives', () => {
    let n = 0;
    const a = cloturer(sessionDepart(1, 0), [m('a')], [], 'x', 5).archives;
    const r = importerSessions(a, [{ titre: 'Prologue', debut: 1, fin: 2, messages: [m('b')] }, { titre: '', debut: 0, fin: 0, messages: [m('c')] }], () => `n${n++}`);
    expect(r.map((s) => s.id)).toEqual(['x', 'n0', 'n1']);
    expect(r[1]).toMatchObject({ numero: 2, titre: 'Prologue' });
    expect(r[2].titre).toBe('Session 3');
  });
});
