// Tests du chat de la table.
import { describe, expect, it } from 'vitest';
import { modifierMessage, supprimerMessage, CHAT_MAX, largeurChatBornee, ajouterMessage, choixLocuteurs, etatChatDepart, locuteurDe, messageJet, messageTexte, nettoyerChat } from './chat';
import { nettoyerEtat } from './etat';

const mj = { type: 'mj' as const, nom: 'MJ' };

describe('chat de la table', () => {
  it('propose MJ, méta puis chaque personnage une seule fois', () => {
    const l = choixLocuteurs([{ persoId: 'a', nom: 'Frodo' }, { persoId: 'a', nom: 'Frodo' }, { persoId: 'b', nom: '' }]);
    expect(l.map((c) => c.etiquette)).toEqual(['MJ', 'Méta', 'Frodo', 'Sans nom']);
  });
  it('retombe sur le MJ si le personnage a quitté la table', () => {
    expect(locuteurDe('disparu', []).cle).toBe('mj');
    expect(locuteurDe('a', [{ persoId: 'a', nom: 'Bilbo' }]).locuteur.nom).toBe('Bilbo');
  });
  it('refuse un texte vide et borne un texte long', () => {
    expect(messageTexte('1', 0, mj, '   ')).toBeNull();
    expect(messageTexte('1', 0, mj, ' salut ')?.texte).toBe('salut');
    expect(messageTexte('1', 0, mj, 'x'.repeat(5000))?.texte.length).toBe(2000);
  });
  it('garde les 500 derniers messages', () => {
    let m = [] as ReturnType<typeof ajouterMessage>;
    for (let i = 0; i < CHAT_MAX + 5; i++) m = ajouterMessage(m, { id: String(i), t: i, qui: mj, texte: 'x' });
    expect(m).toHaveLength(CHAT_MAX);
    expect(m[0].id).toBe('5');
  });
  it('un jet garde son détail et son total', () => {
    const m = messageJet('j', 1, mj, ['D20 : 17', 'Modificateur : +2'], 19);
    expect(m.jet).toEqual({ lignes: ['D20 : 17', 'Modificateur : +2'], total: 19 });
  });
  it('nettoie un état absurde sans erreur', () => {
    expect(nettoyerChat(42)).toEqual(etatChatDepart());
    const c = nettoyerChat({ messages: [null, { id: 'a', t: 1, qui: { type: 'perso', persoId: 'p', nom: 'Elf' }, texte: ' ok ' }, { id: 'a', texte: 'doublon' }, { id: 'b', texte: '' }, { id: 'c', jet: { lignes: ['D6 : 3', 7], total: 3 } }], ouvert: true, quiCle: 'p' });
    expect(c.messages.map((m) => m.id)).toEqual(['a', 'c']);
    expect(c.messages[0].texte).toBe('ok');
    expect(c.messages[1].jet?.lignes).toEqual(['D6 : 3']);
    expect(c.ouvert).toBe(true);
    expect(c.quiCle).toBe('p');
  });
  it('le mode Lonelog est actif au départ, se garde et se nettoie', () => {
    expect(etatChatDepart().lonelog).toBe(true);
    expect(nettoyerChat({ lonelog: false }).lonelog).toBe(false);
    expect(nettoyerChat({ lonelog: 'non' }).lonelog).toBe(true);
  });
  it('borne la largeur de la fenêtre et la nettoie', () => {
    expect(largeurChatBornee(100, 1280)).toBe(280);
    expect(largeurChatBornee(2000, 1280)).toBe(896);
    expect(largeurChatBornee(2000, 3000)).toBe(900);
    expect(largeurChatBornee(450, 1280)).toBe(450);
    expect(largeurChatBornee(NaN, 1280)).toBe(280);
    expect(nettoyerChat({ largeur: 5000 }).largeur).toBe(900);
    expect(nettoyerChat({ largeur: 'x' }).largeur).toBe(0);
    expect(etatChatDepart().largeur).toBe(0);
  });
  it('les adversaires posés parlent chacun pour eux', () => {
    const l = choixLocuteurs([{ persoId: 'a', nom: 'Frodo' }], [{ persoId: 'o1', nom: 'Orque #1' }, { persoId: 'o2', nom: 'Orque #2' }, { persoId: 'o1', nom: 'Orque #1' }]);
    expect(l.map((c) => c.etiquette)).toEqual(['MJ', 'Méta', 'Frodo', 'Orque #1 (PNJ)', 'Orque #2 (PNJ)']);
    expect(locuteurDe('pnj:o2', [], [{ persoId: 'o2', nom: 'Orque #2' }]).locuteur).toEqual({ type: 'pnj', persoId: 'o2', nom: 'Orque #2' });
    expect(locuteurDe('pnj:parti', [], []).cle).toBe('mj');
    const c = nettoyerChat({ messages: [{ id: 'a', qui: { type: 'pnj', persoId: 'o1', nom: 'Orque #1' }, texte: 'Grr' }] });
    expect(c.messages[0].qui.type).toBe('pnj');
  });
  it('modifie et supprime un message', () => {
    const a = messageTexte('a', 1, mj, 'un')!, b = messageTexte('b', 2, mj, 'deux')!, j = messageJet('j', 3, mj, ['D6 : 3'], 3);
    const l = [a, b, j];
    const m = modifierMessage(l, 'b', '  deux bis ', 99);
    expect(m[1]).toMatchObject({ texte: 'deux bis', modifie: 99 });
    expect(m[0]).toBe(a);
    expect(modifierMessage(l, 'b', '   ', 99)[1].texte).toBe('deux'); // texte vide : inchangé
    expect(modifierMessage(l, 'b', 'deux', 99)[1].modifie).toBeUndefined(); // même texte : pas « modifié »
    expect(modifierMessage(l, 'j', 'x', 99)[2].jet).toBeDefined(); // un jet ne se réécrit pas
    expect(modifierMessage(l, 'b', 'x'.repeat(5000), 1)[1].texte).toHaveLength(2000);
    expect(supprimerMessage(l, 'b').map((x) => x.id)).toEqual(['a', 'j']);
    expect(supprimerMessage(l, 'inconnu')).toHaveLength(3);
    expect(nettoyerChat({ messages: [{ id: 'a', texte: 'ok', modifie: 5 }, { id: 'b', texte: 'ok', modifie: 'x' }] }).messages.map((x) => x.modifie)).toEqual([5, undefined]);
  });
  it('est sauvegardé avec la table', () => {
    const e = nettoyerEtat({ chat: { messages: [{ id: 'a', t: 1, qui: { type: 'mj', nom: 'MJ' }, texte: 'Bonjour' }] } });
    expect(e.chat.messages[0].texte).toBe('Bonjour');
    expect(nettoyerEtat({}).chat.messages).toEqual([]);
  });
});

import { nomSansDoublon } from './chat';
describe('nomSansDoublon', () => { it('retire le numéro en double', () => { expect(nomSansDoublon('Larron #2 #2')).toBe('Larron #2'); expect(nomSansDoublon('Larron #2')).toBe('Larron #2'); expect(nomSansDoublon('Orque #1 #12')).toBe('Orque #1 #12'); }); });

import { supprimerMessages } from './chat';
describe('supprimerMessages', () => {
  it('retire plusieurs messages en une fois et garde les autres dans l\'ordre', () => {
    const l = ['a', 'b', 'c', 'd'].map((id, i) => messageTexte(id, i, mj, `m${id}`)!);
    expect(supprimerMessages(l, new Set(['b', 'd'])).map((m) => m.id)).toEqual(['a', 'c']);
    expect(supprimerMessages(l, new Set()).length).toBe(4);
  });
});
