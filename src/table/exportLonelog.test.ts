// Tests de l'export et de l'import Lonelog.
import { describe, expect, it } from 'vitest';
import type { Locuteur, MessageChat } from './chat';
import { depuisTexte, lignesDuMessage, nomFichier, versTexte } from './exportLonelog';

const mj = { type: 'mj' as const, nom: 'MJ' };
const msg = (texte: string, qui: Locuteur = mj): MessageChat => ({ id: texte, t: 1, qui, texte });
const T0 = new Date(2026, 11, 20, 12).getTime();
const session = { titre: 'Session 1', debut: T0, fin: T0, messages: [msg('S1 *Ruelle*'), msg('@ Se faufiler'), msg('d: 4 vs 5 -> Échec'), msg('=> Le garde se retourne !'), msg('Il fait nuit.'), msg('? Me voit-il ?'), msg('-> Non, mais...')] };

describe('export Lonelog', () => {
  it('Markdown : sessions en titres, scènes en titres, notation en blocs de code', () => {
    const t = versTexte('Mystère', [session], 'markdown', T0);
    expect(t).toContain('title: Mystère');
    expect(t).toContain('## Session 1');
    expect(t).toContain('*Date : 2026-12-20*');
    expect(t).toContain('### S1 *Ruelle*');
    expect(t).toContain('```\n@ Se faufiler\nd: 4 vs 5 -> Échec\n=> Le garde se retourne !\n```');
    expect(t).toContain('\nIl fait nuit.\n');
    expect(t).toContain('```\n? Me voit-il ?\n-> Non, mais...\n```');
  });
  it('carnet : en-têtes écrits, sans clôtures de code', () => {
    const t = versTexte('Mystère', [session], 'carnet', T0);
    expect(t).toContain('=== Session 1 ===');
    expect(t).toContain('[Date] 2026-12-20');
    expect(t).not.toContain('```');
    expect(t).toContain('S1 *Ruelle*');
  });
  it('écrit un jet, une parole de personnage et une parole méta en Lonelog', () => {
    expect(lignesDuMessage({ id: 'j', t: 1, qui: mj, texte: '', jet: { lignes: ['D20 : 17'], total: 17, verdict: { texte: 'Réussite', ok: true } } })).toEqual(['d: D20 : 17 = 17 -> Réussite']);
    expect(lignesDuMessage(msg('Salut', { type: 'perso', persoId: 'a', nom: 'Frodo' }))).toEqual(['PJ (Frodo) : "Salut"']);
    expect(lignesDuMessage(msg('à revoir', { type: 'meta', nom: 'Méta' }))).toEqual(['(à revoir)']);
    expect(lignesDuMessage(msg('@ déjà Lonelog', { type: 'meta', nom: 'Méta' }))).toEqual(['@ déjà Lonelog']);
  });
  it('nom de fichier sûr', () => {
    expect(nomFichier('Mystère de Clearview !', 'markdown')).toBe('Mystere-de-Clearview.md');
    expect(nomFichier('???', 'carnet')).toBe('journal.txt');
  });
});

describe('import Lonelog', () => {
  let n = 0; const id = (): string => `i${n++}`;
  it('relit un export Markdown : même lignes, même session, même date', () => {
    const t = versTexte('Mystère', [session, { ...session, titre: 'Session 2', messages: [msg('@ Suite')] }], 'markdown', T0);
    const r = depuisTexte(t, id, T0);
    expect(r?.titre).toBe('Mystère');
    expect(r?.sessions.map((s) => s.titre)).toEqual(['Session 1', 'Session 2']);
    expect(r?.sessions[0].messages.map((m) => m.texte)).toEqual(['S1 *Ruelle*', '@ Se faufiler', 'd: 4 vs 5 -> Échec', '=> Le garde se retourne !', 'Il fait nuit.', '? Me voit-il ?', '-> Non, mais...']);
    expect(new Date(r!.sessions[0].debut).getFullYear()).toBe(2026);
  });
  it('relit un carnet analogique', () => {
    const r = depuisTexte(versTexte('Mystère', [session], 'carnet', T0), id, T0);
    expect(r?.sessions).toHaveLength(1);
    expect(r?.sessions[0].messages[1].texte).toBe('@ Se faufiler');
  });
  it('un fichier sans titre de session donne une session', () => {
    const r = depuisTexte('@ Ouvrir\n=> Ça grince\n', id, T0);
    expect(r?.sessions).toHaveLength(1);
    expect(r?.sessions[0].titre).toBe('Session importée');
    expect(r?.titre).toBe('Journal importé');
  });
  it('refuse un fichier trop gros et ignore le vide', () => {
    expect(depuisTexte('x'.repeat(2_000_001), id, T0)).toBeNull();
    expect(depuisTexte('', id, T0)?.sessions).toEqual([]);
  });
});
