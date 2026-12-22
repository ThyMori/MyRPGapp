// Tests de l'écran joueur : messages, images refusées, versions, places.
import { describe, expect, it } from 'vitest'; // outils de test
import {
  ELEMENTS_MAX, LARGEUR_MIN, appliquerMsg, nettoyerDisposition, nettoyerElement, nettoyerMsgJoueur, nettoyerMsgMj, placeDepart, redimensionnerPlace,
  tailleJoueur, type ElementJoueur,
} from './ecranJoueur'; // fonctions testées

const IMG = 'data:image/jpeg;base64,AAAA'; // petite image valide
const el = (id: string, maj = 1): ElementJoueur => ({ id, nom: id, image: IMG, w: 100, h: 50, maj }); // un élément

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
