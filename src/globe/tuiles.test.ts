// Tests de la logique pure des tuiles.
import { describe, expect, it } from 'vitest'; // outils de test
import { SOURCES, SOURCE_CARTE, colonne, fenetre, ligne, niveauTuiles, utiliserCarte } from './tuiles'; // code testé

describe('tuiles', () => {
  it('choisit un niveau plus fin quand on zoome', () => {
    const loin = niveauTuiles(400, 45, 8); // globe entier
    const pres = niveauTuiles(8000, 45, 8); // très près
    expect(pres).toBeGreaterThan(loin); // plus de détail de près
    expect(pres).toBeLessThanOrEqual(8); // limite de la source
    expect(niveauTuiles(400000, 45, 12)).toBe(12); // source plus fine : jusqu'à 12
    expect(loin).toBeGreaterThanOrEqual(2); // limite basse
  });
  it('place un point dans la bonne tuile', () => {
    expect(colonne(0, 1)).toBeCloseTo(1); // méridien de Greenwich : milieu à z=1
    expect(ligne(0, 1)).toBeCloseTo(1); // équateur : milieu
    expect(colonne(-180, 3)).toBeCloseTo(0); // bord ouest
    expect(ligne(60, 3)).toBeLessThan(ligne(0, 3)); // le nord est en haut
  });
  it('fabrique une fenêtre qui contient le centre', () => {
    const f = fenetre(-0.63, 44.77, 6); // Canéjan, niveau 6
    expect(f.tuiles).toHaveLength(25); // 5 × 5
    expect(f.lonMin).toBeLessThan((-0.63 * Math.PI) / 180); // le centre est à l'est du bord ouest
    expect(f.lonMax).toBeGreaterThan((-0.63 * Math.PI) / 180); // et à l'ouest du bord est
    expect(f.yMax).toBeGreaterThan(f.yMin); // nord au-dessus du sud
  });
  it('reste dans le monde', () => {
    const f = fenetre(-179.9, 84, 3); // coin nord-ouest
    expect(f.x0).toBe(0); // pas de colonne négative
    expect(f.y0).toBe(0); // pas de ligne négative
    expect(fenetre(0, 0, 1).tuiles).toHaveLength(4); // niveau 1 : 2 × 2 seulement
  });
  it("écrit l'adresse niveau/ligne/colonne pour chaque source", () => {
    for (const s of SOURCES) expect(s.url(6, 30, 20)).toMatch(/\/6\/20\/30\.jpe?g$/); // ordre z/y/x
    expect(SOURCES[0].niveauMax).toBeGreaterThan(SOURCES[1].niveauMax); // la première est la plus fine
  });
});

describe('carte de rues', () => {
  it('prend le relais au-delà du niveau 12 du satellite', () => {
    expect(utiliserCarte(12, 12)).toBe(false);
    expect(utiliserCarte(13, 12)).toBe(true);
  });
  it('adresse des tuiles OpenStreetMap (niveau/colonne/ligne)', () => {
    expect(SOURCE_CARTE.url(13, 4000, 2900)).toBe('https://tile.openstreetmap.org/13/4000/2900.png');
  });
});
