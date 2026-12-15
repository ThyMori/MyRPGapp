// Tests de la table de jeu : vue, objets, remise en ordre, tables, fichier.
import { describe, expect, it } from 'vitest'; // outils de test
import { tableNeuve, type ObjetTable, type Sticky, type TableJeu } from './model'; // modèle
import { NOTE_H, NOTE_W, TAILLE_MIN, creerNote, deplacer, dupliquerObjet, ecrire, mettreDevant, objetEn, ordreDeDessin, recolorer, redimensionner, retirer } from './objets'; // objets
import { sanitizeObjet, sanitizeTable, sanitizeTables, sanitizeVue } from './sanitize'; // remise en ordre
import { ajouterTable, dupliquerTable, nomLibre, renommerTable, supprimerTable } from './tables'; // tables
import { exporterTable, importerTable, nomDeFichier } from './fichier'; // fichier
import { ZOOM_MAX, ZOOM_MIN, borner, centrerSur, deplacer as glisser, facteurMolette, pasDeGrille, pincer, toutVoir, versCanevas, versEcran, zoomerAutour } from './vue'; // vue

const proche = (a: number, b: number) => expect(a).toBeCloseTo(b, 6); // égalité à 1e-6

describe('vue', () => {
  it('passe de l’écran au canevas et retour', () => {
    const v = { tx: 30, ty: -20, zoom: 2 };
    const c = versCanevas(v, 130, 80); // point du canevas
    proche(c.x, 50); proche(c.y, 50);
    const e = versEcran(v, c.x, c.y);
    proche(e.px, 130); proche(e.py, 80);
  });
  it('glisse', () => {
    expect(glisser({ tx: 0, ty: 0, zoom: 1 }, 10, -5)).toEqual({ tx: 10, ty: -5, zoom: 1 });
  });
  it('zoome en gardant le point sous le curseur', () => {
    const v = { tx: 40, ty: 10, zoom: 1 };
    const avant = versCanevas(v, 200, 150);
    const w = zoomerAutour(v, 2, 200, 150);
    proche(w.zoom, 2);
    const apres = versCanevas(w, 200, 150);
    proche(apres.x, avant.x); proche(apres.y, avant.y);
  });
  it('borne le zoom', () => {
    expect(zoomerAutour({ tx: 0, ty: 0, zoom: 1 }, 1000, 0, 0).zoom).toBe(ZOOM_MAX);
    expect(zoomerAutour({ tx: 0, ty: 0, zoom: 1 }, 0.0001, 0, 0).zoom).toBe(ZOOM_MIN);
    expect(borner({ tx: NaN, ty: 0, zoom: 1 })).toEqual({ tx: 0, ty: 0, zoom: 1 });
  });
  it('molette : monter puis descendre revient au même', () => {
    proche(facteurMolette(100, 0, false) * facteurMolette(-100, 0, false), 1);
    expect(facteurMolette(-100, 0, false)).toBeGreaterThan(1); // molette vers l'avant = zoom avant
    expect(facteurMolette(-100, 0, true)).toBeGreaterThan(facteurMolette(-100, 0, false)); // Ctrl plus sensible
    expect(facteurMolette(1e9, 0, false)).toBeGreaterThan(0.5); // un cran géant est plafonné
  });
  it('pince : le point sous le milieu des doigts les suit', () => {
    const v0 = { tx: 0, ty: 0, zoom: 1 };
    const a0 = { x: 100, y: 100 }, b0 = { x: 200, y: 100 };
    const a1 = { x: 90, y: 120 }, b1 = { x: 290, y: 120 }; // écartement doublé, milieu déplacé de (-10…) → (190, 120)
    const w = pincer(v0, a0, b0, a1, b1);
    proche(w.zoom, 2);
    const m0 = versCanevas(v0, 150, 100); // point du canevas au milieu de départ
    const e = versEcran(w, m0.x, m0.y);
    proche(e.px, 190); proche(e.py, 120);
  });
  it('pince avec deux doigts confondus : pas de zoom', () => {
    const p = { x: 50, y: 50 };
    expect(pincer({ tx: 0, ty: 0, zoom: 1 }, p, p, { x: 0, y: 0 }, { x: 100, y: 0 }).zoom).toBe(1);
  });
  it('espace la grille selon le zoom', () => {
    expect(pasDeGrille(1)).toBe(40);
    expect(pasDeGrille(0.1)).toBe(20); // 4 px → 20 px
    expect(pasDeGrille(4)).toBe(160);
  });
  it('centre sur un point', () => {
    const v = centrerSur(100, 50, 1, 800, 600);
    const e = versEcran(v, 100, 50);
    proche(e.px, 400); proche(e.py, 300);
  });
  it('montre tout', () => {
    const n1 = creerNote([], 0, 0), n2 = creerNote([n1], 4000, 3000);
    const v = toutVoir([n1, n2], 800, 600);
    expect(v.zoom).toBeLessThan(0.3);
    for (const o of [n1, n2]) { // les quatre coins sont visibles
      for (const [x, y] of [[o.x, o.y], [o.x + o.w, o.y + o.h]]) {
        const e = versEcran(v, x, y);
        expect(e.px).toBeGreaterThanOrEqual(0); expect(e.px).toBeLessThanOrEqual(800);
        expect(e.py).toBeGreaterThanOrEqual(0); expect(e.py).toBeLessThanOrEqual(600);
      }
    }
    expect(toutVoir([], 800, 600).zoom).toBe(1); // table vide
  });
});

describe('objets', () => {
  it('crée une note centrée, au-dessus des autres', () => {
    const a = creerNote([], 0, 0, 'rose', 'a');
    expect(a).toMatchObject({ id: 'a', type: 'sticky', couleur: 'rose', texte: '', x: -NOTE_W / 2, y: -NOTE_H / 2, z: 1 });
    expect(creerNote([a], 0, 0).z).toBe(2);
  });
  it('déplace, redimensionne avec un minimum', () => {
    let o: ObjetTable[] = [creerNote([], 0, 0, 'jaune', 'a')];
    o = deplacer(o, 'a', 10, 20);
    expect(o[0].x).toBe(-NOTE_W / 2 + 10);
    o = redimensionner(o, 'a', -10000, -10000);
    expect(o[0].w).toBe(TAILLE_MIN.w); expect(o[0].h).toBe(TAILLE_MIN.h);
    o = redimensionner(o, 'a', 1e9, 1e9);
    expect(o[0].w).toBe(2000);
  });
  it('écrit et recolore seulement une note', () => {
    let o: ObjetTable[] = [creerNote([], 0, 0, 'jaune', 'a')];
    o = ecrire(o, 'a', 'salut');
    o = recolorer(o, 'a', 'bleu');
    expect(o[0]).toMatchObject({ texte: 'salut', couleur: 'bleu' });
    expect(recolorer(o, 'a', 'caca' as never)).toBe(o); // couleur inconnue : rien
  });
  it('met devant, retire, duplique', () => {
    const a = creerNote([], 0, 0, 'jaune', 'a');
    const b = creerNote([a], 50, 50, 'jaune', 'b');
    let o: ObjetTable[] = [a, b];
    expect(mettreDevant(o, 'b')).toBe(o); // déjà dessus
    o = mettreDevant(o, 'a');
    expect(o.find((x) => x.id === 'a')!.z).toBeGreaterThan(o.find((x) => x.id === 'b')!.z);
    expect(ordreDeDessin(o).map((x) => x.id)).toEqual(['b', 'a']);
    const copie = dupliquerObjet(o, 'a', 'c')!;
    expect(copie).toMatchObject({ id: 'c', x: a.x + 24 });
    expect(copie.z).toBeGreaterThan(Math.max(...o.map((x) => x.z)));
    expect(retirer(o, 'a').map((x) => x.id)).toEqual(['b']);
    expect(dupliquerObjet(o, 'zzz')).toBeNull();
  });
  it('retrouve l’objet le plus haut sous un point', () => {
    const a = creerNote([], 0, 0, 'jaune', 'a');
    const b = creerNote([a], 0, 0, 'jaune', 'b');
    expect(objetEn([a, b], 0, 0)?.id).toBe('b');
    expect(objetEn([a, b], 5000, 5000)).toBeNull();
  });
});

describe('sanitize', () => {
  it('complète une note abîmée', () => {
    const o = sanitizeObjet({ type: 'sticky', x: 'oops', w: -5, couleur: 'violet', texte: 12 }) as Sticky;
    expect(o).toMatchObject({ type: 'sticky', x: 0, couleur: 'jaune', texte: '' });
    expect(o.w).toBe(TAILLE_MIN.w);
    expect(o.id).toBeTruthy();
  });
  it('rejette ce qui n’est pas un objet', () => {
    expect(sanitizeObjet(null)).toBeNull(); expect(sanitizeObjet(3)).toBeNull(); expect(sanitizeObjet([])).toBeNull();
  });
  it('garde sans perte un objet d’un type inconnu, même après un aller-retour', () => {
    const futur = { id: 'k', type: 'de-futur', x: 5, y: 6, w: 300, h: 200, z: 2, image: 'a.png', pins: [{ x: 1 }] };
    const o = sanitizeObjet(futur)!;
    expect(o).toMatchObject({ type: 'inconnu', typeOrigine: 'de-futur', id: 'k', x: 5 });
    expect((o as { donnees: unknown }).donnees).toEqual({ image: 'a.png', pins: [{ x: 1 }] });
    const relu = sanitizeObjet(JSON.parse(JSON.stringify(o)))!;
    expect(relu).toEqual(o); // stable
  });
  it('borne le texte et le nombre d’objets', () => {
    const t = sanitizeTable({ objets: [{ type: 'sticky', texte: 'x'.repeat(9999) }] })!;
    expect((t.objets[0] as Sticky).texte).toHaveLength(5000);
    const beaucoup = sanitizeTable({ objets: Array.from({ length: 1500 }, () => ({ type: 'sticky' })) })!;
    expect(beaucoup.objets).toHaveLength(1000);
  });
  it('rend les identifiants uniques', () => {
    const t = sanitizeTable({ objets: [{ id: 'a', type: 'sticky' }, { id: 'a', type: 'sticky' }] })!;
    expect(new Set(t.objets.map((o) => o.id)).size).toBe(2);
    const l = sanitizeTables([{ id: 'x' }, { id: 'x' }, 7, null]);
    expect(l).toHaveLength(2); expect(l[0].id).not.toBe(l[1].id);
  });
  it('remet une vue absurde à zéro', () => {
    expect(sanitizeVue(null)).toEqual({ tx: 0, ty: 0, zoom: 1 });
    expect(sanitizeVue({ tx: 5, ty: 6, zoom: 99 }).zoom).toBe(ZOOM_MAX);
  });
  it('liste vide si le stockage est illisible', () => {
    expect(sanitizeTables('n’importe quoi')).toEqual([]);
  });
});

describe('tables', () => {
  const t0 = tableNeuve('Table', 1, 't0');
  it('trouve un nom libre', () => {
    expect(nomLibre([t0], 'Table')).toBe('Table 2');
    expect(nomLibre([t0], 'Autre')).toBe('Autre');
    expect(nomLibre([t0, tableNeuve('table 2', 1)], 'Table')).toBe('Table 3');
  });
  it('ajoute, renomme, duplique, supprime', () => {
    const a = ajouterTable([t0], 'Donjon', 2, 't1')!;
    expect(a.tables).toHaveLength(2);
    const r = renommerTable(a.tables, 't1', '  Crypte ', 3);
    expect(r[1].nom).toBe('Crypte');
    expect(renommerTable(r, 't1', '   ', 4)).toBe(r); // nom vide refusé
    const note = creerNote([], 0, 0);
    const avecNote = r.map((t) => (t.id === 't1' ? { ...t, objets: [note] } : t));
    const d = dupliquerTable(avecNote, 't1', 5, 't2')!;
    expect(d.table.nom).toBe('Crypte (copie)');
    d.table.objets[0].x = 999; // la copie est profonde
    expect(avecNote[1].objets[0].x).not.toBe(999);
    expect(supprimerTable(d.tables, 't2', 6)).toHaveLength(2);
    expect(supprimerTable([t0], 't0', 7)).toHaveLength(1); // jamais vide
    expect(supprimerTable([t0], 't0', 7)[0].id).not.toBe('t0');
  });
  it('refuse au-delà de la limite', () => {
    const plein = Array.from({ length: 50 }, (_, i) => tableNeuve(`T${i}`, 1));
    expect(ajouterTable(plein, 'X', 1)).toBeNull();
    expect(dupliquerTable(plein, plein[0].id, 1)).toBeNull();
  });
});

describe('fichier', () => {
  it('exporte puis importe sans perte, avec un identifiant neuf', () => {
    const t: TableJeu = { ...tableNeuve('Ma table', 1, 'orig'), objets: [creerNote([], 10, 20, 'vert', 'n')] };
    t.objets[0] = ecrire(t.objets, 'n', 'Bonjour é\n"ligne"')[0];
    const r = importerTable(exporterTable(t, 5), 9, 'neuf');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.table.id).toBe('neuf');
      expect(r.table.nom).toBe('Ma table');
      expect(r.table.objets).toEqual(t.objets);
    }
  });
  it('refuse un fichier étranger, abîmé ou plus récent', () => {
    expect(importerTable('pas du json', 1).ok).toBe(false);
    expect(importerTable('{"format":"autre"}', 1).ok).toBe(false);
    expect(importerTable(JSON.stringify({ format: 'myrpgapp-table', version: 99, table: {} }), 1).ok).toBe(false);
    expect(importerTable(JSON.stringify({ format: 'myrpgapp-table', version: 1, table: 4 }), 1).ok).toBe(false);
  });
  it('propose un nom de fichier propre', () => {
    expect(nomDeFichier(tableNeuve('Crypte d’Éloïse !', 1))).toBe('table-crypte-d-eloise.json');
    expect(nomDeFichier(tableNeuve('???', 1))).toBe('table-sans-nom.json');
  });
});
