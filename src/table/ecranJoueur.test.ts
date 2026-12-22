// Tests de l'écran joueur : messages, images refusées, versions, places.
import { describe, expect, it } from 'vitest'; // outils de test
import {
  ELEMENTS_MAX, LARGEUR_MIN, appliquerMsg, nettoyerDisposition, nettoyerElement, nettoyerMsgJoueur, nettoyerMsgMj, placeDepart, redimensionnerPlace,
  tailleJoueur, type ElementJoueur,
} from './ecranJoueur'; // fonctions testées

const IMG = 'data:image/jpeg;base64,AAAA'; // petite image valide
const el = (id: string, maj = 1): ElementJoueur => ({ id, nom: id, image: IMG, w: 100, h: 50, maj, jetons: [] }); // un élément

describe('messages', () => {
  it('refuse une image douteuse (svg, autre type, texte)', () => {
    expect(nettoyerElement({ id: 'a', image: 'data:image/svg+xml;base64,AAAA', w: 1, h: 1 })).toBeNull(); // svg : script possible
    expect(nettoyerElement({ id: 'a', image: 'http://x/y.png', w: 1, h: 1 })).toBeNull(); // adresse : pas une image intégrée
    expect(nettoyerElement({ id: '', image: IMG })).toBeNull(); // identifiant vide
    expect(nettoyerElement({ id: 'a', nom: '  ', image: IMG, w: -3, h: 'x' })?.nom).toBe('Image'); // nom de repli
  });
  it('nettoie les messages du MJ', () => {
    expect(nettoyerMsgMj({ t: 'tout', elements: [el('a'), { id: 1 }, null] })).toEqual({ t: 'tout', elements: [el('a')] }); // les mauvais sautent
    expect(nettoyerMsgMj({ t: 'retire', id: 'a' })).toEqual({ t: 'retire', id: 'a' }); // retrait
    expect(nettoyerMsgMj({ t: 'inconnu' })).toBeNull(); expect(nettoyerMsgMj(5)).toBeNull(); // incompris
    expect(nettoyerMsgJoueur({ t: 'bonjour' })).toEqual({ t: 'bonjour' }); expect(nettoyerMsgJoueur({ t: 'x' })).toBeNull(); // joueur
  });
});

describe('appliquer', () => {
  it('ajoute, remplace, retire, ignore une version plus ancienne', () => {
    let l = appliquerMsg([], { t: 'maj', element: el('a', 2) }); // ajout
    l = appliquerMsg(l, { t: 'maj', element: { ...el('a', 1), nom: 'vieux' } }); // ancienne version
    expect(l[0].nom).toBe('a'); // inchangée
    l = appliquerMsg(l, { t: 'maj', element: { ...el('a', 3), nom: 'neuf' } }); // plus récente
    expect(l[0].nom).toBe('neuf'); // remplacée
    expect(appliquerMsg(l, { t: 'retire', id: 'a' })).toEqual([]); // retirée
    expect(appliquerMsg(l, { t: 'tout', elements: [el('b')] }).map((e) => e.id)).toEqual(['b']); // tout remplacé
  });
  it('respecte le plafond', () => {
    const pleine = Array.from({ length: ELEMENTS_MAX }, (_, i) => el(`e${i}`)); // liste pleine
    expect(appliquerMsg(pleine, { t: 'maj', element: el('nouveau') }).length).toBe(ELEMENTS_MAX); // pas de 41e
  });
});

describe('places', () => {
  it('réduit les images trop grandes, jamais agrandies', () => {
    expect(tailleJoueur(4000, 2000)).toEqual({ w: 1600, h: 800 }); expect(tailleJoueur(400, 200)).toEqual({ w: 400, h: 200 }); // réduite / intacte
  });
  it('place un élément dans la zone, en escalier', () => {
    const zone = { x: 0, y: 0, w: 1000, h: 800 }; // zone visible
    const a = placeDepart(0, zone, 2000, 1000, 1); const b = placeDepart(1, zone, 2000, 1000, 2); // deux éléments
    expect(a.w).toBeCloseTo(700); expect(b.x - a.x).toBe(28); // tient dans 70 % ; décalé
    expect(placeDepart(0, zone, 10, 10, 1).w).toBe(LARGEUR_MIN === 60 ? 60 : LARGEUR_MIN); // jamais trop petit
  });
  it('nettoie la disposition mémorisée et borne la largeur', () => {
    const d = nettoyerDisposition({ a: { x: 1, y: 2, w: 1, z: 3 }, b: { x: 'x' }, c: 4 }); // abîmée
    expect(Object.keys(d)).toEqual(['a']); expect(d.a.w).toBe(LARGEUR_MIN); // seule « a » reste, largeur relevée
    expect(redimensionnerPlace(d.a, NaN).w).toBe(LARGEUR_MIN); expect(redimensionnerPlace(d.a, 500).w).toBe(500); // redimensionnement sûr
  });
});

import { basculerPj, etatJoueurDepart, jetonVisible, jetonsParElement, nettoyerEtatJoueur, nettoyerJetonsJoueur } from './ecranJoueur'; // écran joueur : PJ et jetons
import { basculerVisible, nettoyerJetons, poserJeton } from './jetons'; // jetons
import { poserCarte } from './objets'; // cartes

describe('PJ autorisés', () => {
  it('autorise, retire, nettoie', () => {
    let e = basculerPj(etatJoueurDepart(), 'a'); e = basculerPj(e, 'b'); // deux PJ
    expect(e.pj).toEqual(['a', 'b']); expect(basculerPj(e, 'a').pj).toEqual(['b']); // retiré
    expect(nettoyerEtatJoueur({ pj: ['a', 'a', 3, '', 'c'] }).pj).toEqual(['a', 'c']); expect(nettoyerEtatJoueur(null).pj).toEqual([]); // doublons et valeurs fausses
  });
});

describe('jetons visibles chez les joueurs', () => {
  const carte = { ...poserCarte([], 'c1', { carteId: 'x', imageId: 'i', nom: 'Carte', w: 1000, h: 500 }, { x: 0, y: 0 }, 1000)[0], x: 0, y: 0, w: 1000, joueur: true }; // carte 1000×500 envoyée
  const jeton = (id: string, persoId: string, x: number, y: number) => poserJeton([], id, persoId, { x, y }, 100, 0)[0]; // jeton de 100 centré
  const nom = (p: string): string => `Perso ${p}`; const teinte = (): number => 120; // aides
  it('cachés par défaut, visibles si marqués ou si le PJ est autorisé', () => {
    const j = jeton('j1', 'pnj', 500, 250); // un PNJ
    expect(jetonVisible(j, [])).toBe(false); // caché de base
    expect(jetonVisible(basculerVisible([j], 'j1')[0], [])).toBe(true); // marqué visible
    expect(jetonVisible(j, ['pnj'])).toBe(true); // PJ autorisé : toujours visible
    expect(jetonVisible({ ...j, persoId: 'x', liens: ['pnj'] }, ['pnj'])).toBe(true); // jeton associé à un PJ autorisé
    expect(basculerVisible(basculerVisible([j], 'j1'), 'j1')[0].visible).toBeUndefined(); // re-bascule
  });
  it("pose les jetons visibles sur la carte envoyée, en fractions, et pas les autres", () => {
    const l = [jeton('a', 'pj', 500, 250), jeton('b', 'pnj', 250, 125), jeton('c', 'pj', 5000, 5000)]; // dedans, dedans (caché), dehors
    const m = jetonsParElement([carte], l, ['pj'], nom, teinte); // pj autorisé
    expect(m.get('c1')).toEqual([{ id: 'a', nom: 'PP', teinte: 120, x: 0.5, y: 0.5, d: 0.1, angle: null }]); // un seul jeton : relatif à la carte
  });
  it("n'envoie rien pour une carte qui n'est pas sur l'écran joueur", () => {
    const m = jetonsParElement([{ ...carte, joueur: undefined }], [jeton('a', 'pj', 500, 250)], ['pj'], nom, teinte); // carte non envoyée
    expect(m.size).toBe(0); // rien
  });
  it('nettoie et borne les jetons reçus', () => {
    const r = nettoyerJetonsJoueur([{ id: 'a', nom: 'x'.repeat(40), teinte: 400, x: 9, y: -9, d: 0, angle: 725 }, { id: '' }, 3]); // abîmés
    expect(r.length).toBe(1); expect(r[0]).toMatchObject({ nom: 'xxxxxxxxxxxx', teinte: 40, x: 2, y: -1, d: 0.005, angle: 5 }); // bornés
  });
  it('un jeton garde son drapeau visible au stockage', () => {
    const [j] = nettoyerJetons(JSON.parse(JSON.stringify(basculerVisible([jeton('a', 'p', 0, 0)], 'a')))); expect(j.visible).toBe(true); // conservé
  });
});

import { CHAT_JOUEUR_MAX, nettoyerPjJoueur } from './ecranJoueur'; // chat joueur
import { messageJet, messageTexte } from './chat'; // messages

describe('chat et dés du joueur', () => {
  const qui = { type: 'perso' as const, persoId: 'pj1', nom: 'Torwald' }; // un PJ
  it('refuse un jet dans le chat sans PJ, accepte un jet de table sans PJ', () => {
    const base = { t: 'jet', lignes: ['D20 : 7'], total: 7, des: [{ texte: '7' }] }; // jet de base
    expect(nettoyerMsgJoueur({ ...base, persoId: null, dest: 'chat' })).toBeNull(); // le chat exige un PJ
    expect(nettoyerMsgJoueur({ ...base, persoId: 'pj1', dest: 'chat' })).toMatchObject({ t: 'jet', dest: 'chat', persoId: 'pj1', total: 7 }); // avec PJ
    expect(nettoyerMsgJoueur({ ...base, persoId: null, dest: 'table' })).toMatchObject({ dest: 'table', persoId: null }); // sur la table : anonyme possible
    expect(nettoyerMsgJoueur({ ...base, persoId: 'pj1', dest: 'ailleurs' })).toBeNull(); expect(nettoyerMsgJoueur({ ...base, total: 'x', persoId: 'a', dest: 'chat' })).toBeNull(); // incompris
  });
  it('nettoie les paroles : texte vide ou sans PJ refusé, texte borné', () => {
    expect(nettoyerMsgJoueur({ t: 'dit', persoId: 'pj1', texte: '  ' })).toBeNull(); expect(nettoyerMsgJoueur({ t: 'dit', texte: 'salut' })).toBeNull(); // rien à dire / pas de PJ
    expect((nettoyerMsgJoueur({ t: 'dit', persoId: 'pj1', texte: 'x'.repeat(5000) }) as { texte: string }).texte.length).toBe(2000); // borné
  });
  it("n'envoie jamais un message privé au joueur", () => {
    const pub = messageTexte('a', 1, qui, 'bonjour')!; const priv = { ...messageJet('b', 2, qui, ['D20 : 20'], 20), prive: true }; // un public, un privé
    const m = nettoyerMsgMj({ t: 'chat', messages: [pub, priv], pj: [{ id: 'pj1', nom: 'Torwald', teinte: 10 }], actif: true }); // reçu par le joueur
    expect(m).toMatchObject({ t: 'chat', actif: true }); expect((m as { messages: { id: string }[] }).messages.map((x) => x.id)).toEqual(['a']); // le privé est filtré
    expect(nettoyerPjJoueur([{ id: 'p', nom: '' }, 3])).toEqual([{ id: 'p', nom: 'Sans nom', teinte: 0 }]); // PJ propre
  });
  it('plafonne le chat envoyé', () => {
    const msgs = Array.from({ length: CHAT_JOUEUR_MAX + 30 }, (_, i) => messageTexte(`m${i}`, i, qui, `t${i}`)!); // trop de messages
    expect((nettoyerMsgMj({ t: 'chat', messages: msgs, pj: [], actif: true }) as { messages: unknown[] }).messages.length).toBe(CHAT_JOUEUR_MAX); // les derniers seulement
  });
});

import { ficheVierge } from '../pj/anneau'; // fiche vierge

describe('fiche du PJ chez le joueur', () => {
  it('reçoit des fiches propres et renvoie une fiche modifiée', () => {
    const fi = ficheVierge('pj1', 'Torwald', 5); // une fiche
    const m = nettoyerMsgMj({ t: 'fiches', fiches: [fi, { id: '' }, 3] }); // une bonne, deux mauvaises
    expect(m).toMatchObject({ t: 'fiches' }); expect((m as { fiches: { id: string }[] }).fiches.map((x) => x.id)).toEqual(['pj1']); // seule la bonne reste
    const r = nettoyerMsgJoueur({ t: 'fiche', fiche: { ...fi, nom: 'Autre' } }); expect(r).toMatchObject({ t: 'fiche', fiche: { id: 'pj1', nom: 'Autre' } }); // fiche modifiée
    expect(nettoyerMsgJoueur({ t: 'fiche', fiche: 5 })).toBeNull(); // illisible
  });
  it('garde le verdict d\'un jet de compétence', () => {
    const r = nettoyerMsgJoueur({ t: 'jet', persoId: 'pj1', dest: 'chat', lignes: [], total: 12, des: [], verdict: { texte: 'Réussite', ok: true } }); // jet de compétence
    expect(r).toMatchObject({ verdict: { texte: 'Réussite', ok: true } }); // verdict conservé
  });
});
