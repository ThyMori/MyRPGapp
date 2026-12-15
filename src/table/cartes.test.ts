// Tests des cartes, des pins, des images et du fichier d'export avec images.
import { describe, expect, it } from 'vitest'; // outils de test
import { tableNeuve, type Carte, type ObjetTable, type TableJeu } from './model'; // modèle
import { CARTE_COTE_MAX, CARTE_COTE_MIN, ajouterPin, carteDe, creerCarte, largeurCarte, modifierPin, nomPinLibre, placerPin, ratioSur, redimensionnerCarte, renommerCarte, retirerPin } from './cartes'; // cartes
import { redimensionner, retirer, dupliquerObjet } from './objets'; // objets
import { sanitizeObjet, sanitizeTable } from './sanitize'; // remise en ordre
import { banqueMemoire, estImageSure, imagesDe, imagesLibres, tailleReduite } from './images'; // images
import { exporterTable, importerTable } from './fichier'; // fichier

const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='; // petite image valide pour les tests

// Une carte de test sur une liste vide.
function uneCarte(l = 1600, h = 800): { objets: ObjetTable[]; carte: Carte } {
  const carte = creerCarte([], 0, 0, 'img1', l, h, '  Lannion  ', 'c1')!; // carte
  return { objets: [carte], carte };
}

describe('carte', () => {
  it('garde les proportions de l’image et se centre', () => {
    const { carte } = uneCarte(1600, 800);
    expect(carte.ratio).toBe(2);
    expect(carte.w).toBe(640);
    expect(carte.h).toBe(320);
    expect(carte.x).toBe(-320);
    expect(carte.nom).toBe('Lannion');
  });
  it('image haute : le plus grand côté vaut 640', () => {
    const { carte } = uneCarte(500, 1000);
    expect(carte.h).toBe(640);
    expect(carte.w).toBe(320);
  });
  it('refuse une trente et unième carte', () => {
    let objets: ObjetTable[] = [];
    for (let i = 0; i < 30; i++) objets = [...objets, creerCarte(objets, 0, 0, `i${i}`, 100, 100, 'x', `c${i}`)!];
    expect(creerCarte(objets, 0, 0, 'z', 100, 100, 'x')).toBeNull();
  });
  it('borne les tailles et les proportions', () => {
    expect(ratioSur(NaN)).toBe(1);
    expect(ratioSur(1000)).toBe(10);
    expect(largeurCarte(1, 1)).toBe(CARTE_COTE_MIN);
    expect(largeurCarte(1e9, 1)).toBe(CARTE_COTE_MAX);
    const l = largeurCarte(1e9, 10); // très large : la largeur plafonne à 4000
    expect(l).toBe(CARTE_COTE_MAX);
  });
  it('se redimensionne sans changer de proportions (aussi via redimensionner)', () => {
    const { objets, carte } = uneCarte(1600, 800);
    const c2 = redimensionnerCarte(carte, 100, 0);
    expect(c2.w).toBe(740);
    expect(c2.h).toBe(370);
    const o2 = redimensionner(objets, 'c1', 0, 50) as Carte[]; // tirer vers le bas agrandit aussi
    expect(o2[0].w / o2[0].h).toBeCloseTo(2, 1);
    expect(o2[0].w).toBeGreaterThan(640);
    const petit = redimensionnerCarte(carte, -10_000, -10_000);
    expect(petit.h).toBeGreaterThanOrEqual(CARTE_COTE_MIN);
  });
  it('se renomme', () => {
    const { objets } = uneCarte();
    expect(carteDe(renommerCarte(objets, 'c1', ' Donjon '), 'c1')?.nom).toBe('Donjon');
  });
});

describe('pins', () => {
  it('se posent en coordonnées relatives, bornées à l’image', () => {
    const { objets } = uneCarte();
    const r = ajouterPin(objets, 'c1', 1.5, -0.2, 'bleu', 'p1')!;
    expect(r.pin).toMatchObject({ id: 'p1', x: 1, y: 0, couleur: 'bleu', nom: 'Pin 1', note: '' });
    expect(carteDe(r.objets, 'c1')?.pins).toHaveLength(1);
  });
  it('donnent des noms libres', () => {
    expect(nomPinLibre([])).toBe('Pin 1');
    expect(nomPinLibre([{ id: 'a', x: 0, y: 0, nom: 'Pin 2', note: '', couleur: 'rouge' }])).toBe('Pin 3'); // un pin, donc on essaie Pin 2 (pris) puis Pin 3
  });
  it('se déplacent, se modifient, se retirent', () => {
    let { objets } = uneCarte();
    objets = ajouterPin(objets, 'c1', 0.1, 0.1, 'rouge', 'p1')!.objets;
    objets = placerPin(objets, 'c1', 'p1', 0.7, 2);
    expect(carteDe(objets, 'c1')?.pins[0]).toMatchObject({ x: 0.7, y: 1 });
    objets = modifierPin(objets, 'c1', 'p1', { nom: 'Port', note: 'Le phare', couleur: 'noir' });
    expect(carteDe(objets, 'c1')?.pins[0]).toMatchObject({ nom: 'Port', note: 'Le phare', couleur: 'noir' });
    objets = modifierPin(objets, 'c1', 'p1', { couleur: 'fuchsia' as never }); // couleur inconnue ignorée
    expect(carteDe(objets, 'c1')?.pins[0].couleur).toBe('noir');
    objets = retirerPin(objets, 'c1', 'p1');
    expect(carteDe(objets, 'c1')?.pins).toHaveLength(0);
  });
  it('restent à leur place relative quand la carte grandit', () => {
    let { objets } = uneCarte();
    objets = ajouterPin(objets, 'c1', 0.25, 0.5, 'rouge', 'p1')!.objets;
    objets = redimensionner(objets, 'c1', 300, 0);
    expect(carteDe(objets, 'c1')?.pins[0]).toMatchObject({ x: 0.25, y: 0.5 });
  });
  it('plafonnent à 200 par carte', () => {
    let { objets } = uneCarte();
    for (let i = 0; i < 200; i++) objets = ajouterPin(objets, 'c1', 0, 0, 'rouge', `p${i}`)!.objets;
    expect(ajouterPin(objets, 'c1', 0, 0)).toBeNull();
  });
  it('disparaissent avec la carte, qui se duplique', () => {
    let { objets } = uneCarte();
    objets = ajouterPin(objets, 'c1', 0.5, 0.5)!.objets;
    expect(dupliquerObjet(objets, 'c1', 'c2')).toMatchObject({ id: 'c2', imageId: 'img1' });
    expect(retirer(objets, 'c1')).toHaveLength(0);
  });
});

describe('remise en ordre des cartes', () => {
  it('complète une carte abîmée', () => {
    const o = sanitizeObjet({ type: 'carte', id: 'c', w: 'x', ratio: -3, pins: [{ x: 9, y: 'a', couleur: 'zzz', nom: 5 }, 'rien', { id: 'p', x: 0.2 }, { id: 'p', x: 0.3 }] }) as Carte;
    expect(o.type).toBe('carte');
    expect(o.ratio).toBe(1);
    expect(o.h).toBe(o.w);
    expect(o.imageId).toBe('');
    expect(o.pins).toHaveLength(3);
    expect(o.pins[0]).toMatchObject({ x: 1, y: 0.5, couleur: 'rouge', nom: '' });
    expect(new Set(o.pins.map((p) => p.id)).size).toBe(3); // doublon renommé
  });
  it('garde les cartes de la table en nombre limité', () => {
    const brutes = Array.from({ length: 40 }, (_, i) => ({ type: 'carte', id: `c${i}`, imageId: 'a', ratio: 1, w: 200 }));
    const t = sanitizeTable({ id: 't', nom: 'T', objets: brutes })!;
    expect(t.objets.filter((o) => o.type === 'carte')).toHaveLength(30);
  });
  it('recalcule la hauteur d’après les proportions', () => {
    const c = sanitizeObjet({ type: 'carte', ratio: 2, w: 400, h: 9999 }) as Carte;
    expect(c.h).toBe(200);
  });
});

describe('images', () => {
  it('réduit sans agrandir', () => {
    expect(tailleReduite(4000, 2000)).toEqual({ w: 2048, h: 1024 });
    expect(tailleReduite(800, 600)).toEqual({ w: 800, h: 600 });
    expect(tailleReduite(0, NaN)).toEqual({ w: 1, h: 1 });
    expect(tailleReduite(10000, 1)).toEqual({ w: 2048, h: 1 });
  });
  it('accepte seulement des images sûres', () => {
    expect(estImageSure(IMG)).toBe(true);
    expect(estImageSure('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(estImageSure('data:text/html;base64,PGI+')).toBe(false);
    expect(estImageSure('data:image/png;base64,abc"onerror="x')).toBe(false);
    expect(estImageSure(12)).toBe(false);
    expect(estImageSure('data:image/png;base64,' + 'A'.repeat(6_000_000))).toBe(false); // trop lourde
  });
  it('trouve les images utilisées et les libres', () => {
    const t: TableJeu = { ...tableNeuve('A', 1, 'a'), objets: [creerCarte([], 0, 0, 'i1', 1, 1, 'x', 'c1')!] };
    const u: TableJeu = tableNeuve('B', 1, 'b');
    expect(imagesDe(t.objets)).toEqual(['i1']);
    expect(imagesLibres([t, u], ['i1', 'i2'])).toEqual(['i2']);
    expect(imagesLibres([u], ['i1'])).toEqual(['i1']);
  });
  it('la banque en mémoire garde et efface', async () => {
    const b = banqueMemoire();
    expect(await b.ecrire('x', IMG)).toBe(true);
    expect(await b.lire('x')).toBe(IMG);
    await b.supprimer('x');
    expect(await b.lire('x')).toBeUndefined();
    expect(b.durable).toBe(false);
  });
});

describe('export et import avec images', () => {
  const table = (): TableJeu => {
    const { objets } = uneCarte();
    const o = ajouterPin(objets, 'c1', 0.3, 0.6, 'vert', 'p1')!.objets;
    return { ...tableNeuve('Monde', 1, 't'), objets: o };
  };
  it('fait l’aller-retour : carte, pins et image', () => {
    const txt = exporterTable(table(), 5, { img1: IMG, autre: IMG });
    expect(txt).not.toContain('autre'); // seules les images utilisées
    let n = 0;
    const lu = importerTable(txt, 9, 'neuf', () => `nouv${++n}`);
    if (!lu.ok) throw new Error(lu.erreur);
    const c = lu.table.objets[0] as Carte;
    expect(c.imageId).toBe('nouv1');
    expect(c.pins[0]).toMatchObject({ id: 'p1', x: 0.3, y: 0.6, couleur: 'vert' });
    expect(lu.images).toEqual({ nouv1: IMG });
  });
  it('importer deux fois ne mélange pas les images', () => {
    const txt = exporterTable(table(), 5, { img1: IMG });
    const a = importerTable(txt, 9);
    const b = importerTable(txt, 9);
    if (!a.ok || !b.ok) throw new Error('lecture');
    expect((a.table.objets[0] as Carte).imageId).not.toBe((b.table.objets[0] as Carte).imageId);
  });
  it('une image abîmée ou absente laisse la carte sans image, pins gardés', () => {
    const txt = JSON.parse(exporterTable(table(), 5, { img1: IMG }));
    txt.images.img1 = 'data:image/svg+xml;base64,PHN2Zz4=';
    const lu = importerTable(JSON.stringify(txt), 9);
    if (!lu.ok) throw new Error('lecture');
    expect((lu.table.objets[0] as Carte).imageId).toBe('');
    expect((lu.table.objets[0] as Carte).pins).toHaveLength(1);
    expect(lu.images).toEqual({});
  });
  it('lit encore un fichier de la version 1 (sans images)', () => {
    const v1 = JSON.stringify({ format: 'myrpgapp-table', version: 1, table: tableNeuve('Vieille', 1, 'v') });
    const lu = importerTable(v1, 9);
    expect(lu.ok).toBe(true);
  });
  it('refuse un fichier d’une version plus récente', () => {
    const v9 = JSON.stringify({ format: 'myrpgapp-table', version: 9, table: tableNeuve('X', 1, 'v') });
    expect(importerTable(v9, 9).ok).toBe(false);
  });
});
