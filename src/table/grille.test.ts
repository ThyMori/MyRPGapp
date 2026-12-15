// Tests de la grille d'hexagones, de l'échelle et du menu radial.
import { describe, expect, it } from 'vitest';
import { cheminHexagones, echelleTexte, grilleDefaut, largeurKm, reglerGrille, sanitizeGrille, MAX_HEXAGONES } from './grille';
import { centreRadial, indiceVise, positionsRadial, aBouge, RAYON_RADIAL } from './radial';
import { creerCarte } from './cartes';
import { sanitizeObjet } from './sanitize';

describe('grille', () => {
  it('le départ est côté plat en haut', () => {
    expect(grilleDefaut().orientation).toBe('plat'); // choix conseillé
  });
  it('nettoie une grille abîmée', () => {
    expect(sanitizeGrille('x').actif).toBe(false); // éteinte
    const g = sanitizeGrille({ actif: true, orientation: 'zz', taille: 99, km: -3, dx: 5, dy: NaN }); // valeurs absurdes
    expect(g).toEqual({ actif: true, orientation: 'plat', taille: 0.5, km: 0.001, dx: 1, dy: 0 }); // bornées
  });
  it("règle la grille d'une carte seulement", () => {
    const c = creerCarte([], 0, 0, 'img', 100, 100, 'Carte', 'c1')!; // carte
    const r = reglerGrille([c], 'c1', { km: 6, orientation: 'sommet' }); // réglage
    const k = r[0].type === 'carte' ? r[0].grille : undefined; // grille obtenue
    expect(k?.km).toBe(6);
    expect(k?.orientation).toBe('sommet');
    expect(reglerGrille([c], 'autre', { km: 6 })[0]).toBe(c); // autre id : rien
  });
  it("l'échelle est dite en mots et donne la largeur de la carte", () => {
    const g = { ...grilleDefaut(), km: 6, taille: 0.1 }; // 6 km tous les dixièmes
    expect(echelleTexte(g)).toBe('1 hexagone = 6 km');
    expect(echelleTexte({ ...g, km: 0.25 })).toBe('1 hexagone = 250 m');
    expect(largeurKm(g)).toBeCloseTo(60);
  });
  it('trace des hexagones dans les deux orientations', () => {
    for (const orientation of ['plat', 'sommet'] as const) {
      const d = cheminHexagones(1, { ...grilleDefaut(), orientation }); // carte carrée
      const n = (d.match(/Z/g) ?? []).length; // hexagones
      expect(n).toBeGreaterThan(60); // une centaine environ
      expect(n).toBeLessThan(250);
      expect(d.startsWith('M')).toBe(true);
    }
  });
  it('plat : les sommets du haut sont à la même hauteur ; sommet : un seul point en haut', () => {
    const plat = cheminHexagones(1, { ...grilleDefaut(), orientation: 'plat', taille: 0.5, dx: 0, dy: 0 }); // peu d'hexagones
    const premier = plat.split('Z')[0].split(/[ML]/).filter(Boolean).map((p) => p.split(' ').map(Number)); // sommets du premier
    const ys = premier.map((p) => p[1]); // hauteurs
    expect(ys.filter((y) => Math.abs(y - Math.min(...ys)) < 1e-4).length).toBe(2); // côté plat en haut : deux sommets au plus haut
    const som = cheminHexagones(1, { ...grilleDefaut(), orientation: 'sommet', taille: 0.5 }); // sommet en haut
    const ys2 = som.split('Z')[0].split(/[ML]/).filter(Boolean).map((p) => Number(p.split(' ')[1])); // hauteurs
    expect(ys2.filter((y) => Math.abs(y - Math.min(...ys2)) < 1e-4).length).toBe(1); // un seul sommet au plus haut
  });
  it('limite le nombre d\'hexagones sur une image très haute', () => {
    const d = cheminHexagones(0.1, { ...grilleDefaut(), taille: 0.025 }); // cas extrême
    expect((d.match(/Z/g) ?? []).length).toBeLessThan(MAX_HEXAGONES * 1.6);
  });
  it('une carte relue garde sa grille, une carte sans grille reste sans', () => {
    const c = creerCarte([], 0, 0, 'img', 100, 100, 'Carte', 'c1')!; // carte
    expect(sanitizeObjet(JSON.parse(JSON.stringify(c)))).not.toHaveProperty('grille'); // pas de grille
    const avec = reglerGrille([c], 'c1', { km: 12 })[0]; // avec grille
    const relue = sanitizeObjet(JSON.parse(JSON.stringify(avec))); // relue
    expect(relue?.type === 'carte' && relue.grille?.km).toBe(12);
  });
});

describe('menu radial', () => {
  it('place les boutons : le premier en haut', () => {
    const p = positionsRadial(4); // quatre boutons
    expect(p[0].x).toBeCloseTo(0); expect(p[0].y).toBeCloseTo(-RAYON_RADIAL); // haut
    expect(p[1].x).toBeCloseTo(RAYON_RADIAL); // droite
    expect(p[2].y).toBeCloseTo(RAYON_RADIAL); // bas
  });
  it('vise le bon bouton, aucun près du centre', () => {
    expect(indiceVise(2, 2, 4)).toBeNull(); // zone morte
    expect(indiceVise(0, -60, 4)).toBe(0); // en haut
    expect(indiceVise(60, 0, 4)).toBe(1); // à droite
    expect(indiceVise(0, 60, 4)).toBe(2); // en bas
    expect(indiceVise(-60, 0, 4)).toBe(3); // à gauche
    expect(indiceVise(0, -60, 0)).toBeNull(); // aucun bouton
    expect(indiceVise(-1, -60, 6)).toBe(0); // juste à gauche du haut : encore le premier de six
  });
  it('garde le menu dans la surface', () => {
    const c = centreRadial(2, 3, 800, 600); // coin
    expect(c.x).toBeGreaterThan(100); expect(c.y).toBeGreaterThan(100);
    expect(centreRadial(400, 300, 800, 600)).toEqual({ x: 400, y: 300 }); // milieu : inchangé
    expect(centreRadial(5, 5, 100, 100)).toEqual({ x: 50, y: 50 }); // surface minuscule
  });
  it("distingue un appui long d'un glissement", () => {
    expect(aBouge(3, 3)).toBe(false);
    expect(aBouge(10, 0)).toBe(true);
  });
});
