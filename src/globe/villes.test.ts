// Tests des villes du globe.
import { describe, expect, it } from 'vitest'; // outils de test
import { carresVisibles, echelle, placerEtiquettes, seuilLocalites, seuilPopulation } from './villes'; // code testé

const largeur = (nom: string) => nom.length * 7; // largeur simulée du texte

describe('villes', () => {
  it('montre plus de villes quand on zoome', () => {
    expect(seuilPopulation(1)).toBe(Infinity); // globe entier : aucune
    expect(seuilPopulation(4)).toBeGreaterThan(seuilPopulation(12)); // plus petit seuil de près
    expect(seuilPopulation(12)).toBeLessThanOrEqual(200); // Bordeaux (800 000) visible au niveau région
    expect(seuilPopulation(30)).toBeLessThanOrEqual(seuilPopulation(12)); // et encore plus de près
  });
  it('garde la plus grande quand deux noms se chevauchent', () => {
    const r = placerEtiquettes([
      { x: 100, y: 100, nom: 'Petite', pop: 200, capitale: false },
      { x: 105, y: 102, nom: 'Grande', pop: 900, capitale: false },
    ], largeur, 400, 400, [], { cotes: ['droite'] });
    expect(r.map((e) => e.nom)).toEqual(['Grande']); // la plus peuplée gagne (un seul côté permis)
  });
  it('garde deux villes éloignées', () => {
    const r = placerEtiquettes([
      { x: 50, y: 50, nom: 'A', pop: 500, capitale: false },
      { x: 300, y: 300, nom: 'B', pop: 400, capitale: false },
    ], largeur, 400, 400);
    expect(r).toHaveLength(2);
  });
  it('donne la priorité aux capitales', () => {
    const r = placerEtiquettes([
      { x: 100, y: 100, nom: 'Grosse', pop: 5000, capitale: false },
      { x: 102, y: 100, nom: 'Capitale', pop: 300, capitale: true },
    ], largeur, 400, 400, [], { cotes: ['droite'] });
    expect(r[0].nom).toBe('Capitale');
  });
  it('ignore les villes hors écran ou dont le nom sortirait', () => {
    const r = placerEtiquettes([
      { x: -5, y: 50, nom: 'Dehors', pop: 500, capitale: false },
      { x: 395, y: 50, nom: 'TropADroite', pop: 500, capitale: false },
    ], largeur, 400, 400, [], { cotes: ['droite'] });
    expect(r).toHaveLength(0);
  });
  it('essaie un autre côté quand le premier est pris', () => {
    const r = placerEtiquettes([{ x: 200, y: 200, nom: 'Ville', pop: 900, capitale: false }], largeur, 400, 400, [{ x0: 205, y0: 150, x1: 260, y1: 250 }]); // la droite du point est réservée
    expect(r).toHaveLength(1); // le nom tient quand même
    expect(r[0].cote).toBe('gauche'); // à gauche du point
  });
  it('évite les zones réservées', () => {
    const r = placerEtiquettes([{ x: 200, y: 30, nom: 'Sous le titre', pop: 900, capitale: false }], largeur, 400, 400, [{ x0: 120, y0: 10, x1: 280, y1: 70 }]);
    expect(r).toHaveLength(0); // le titre du pays est protégé
  });
  it('montre toutes les localités au dernier niveau', () => {
    expect(seuilPopulation(100)).toBe(0); // petites villes comprises
    expect(seuilPopulation(30)).toBeGreaterThan(0); // pas encore
  });
  it("propose une échelle ronde proche de la largeur voulue", () => {
    const e = echelle(30000, 100); // dernier niveau du globe
    expect([1, 2, 5]).toContain(e.km / 10 ** Math.floor(Math.log10(e.km))); // 1, 2 ou 5 fois une puissance de 10
    expect(e.px).toBeLessThanOrEqual(100); // pas plus large que voulu
    expect(e.px).toBeGreaterThan(40); // pas ridiculement court
    expect(echelle(190, 100).texte).toContain('km'); // globe entier
    expect(echelle(3000000, 100).texte).toContain(' m'); // beaucoup plus près : en mètres
  });
  it('montre de plus en plus de localités au dernier niveau', () => {
    expect(seuilLocalites(20)).toBe(Infinity); // pas encore
    expect(seuilLocalites(50)).toBe(2); // 2 000 habitants
    expect(seuilLocalites(120)).toBe(1); // 1 000 habitants
  });
  it('trouve les carrés de 5° de la vue', () => {
    const c = carresVisibles(-0.63, 44.77, 0.03); // Canéjan, vue d'environ 350 km
    expect(c).toContain('35_27'); // carré à l'ouest du méridien, 45° nord
    expect(c.length).toBeGreaterThanOrEqual(1);
    expect(c.length).toBeLessThanOrEqual(16);
    expect(carresVisibles(179.9, 0, 0.05).some((n) => n.startsWith('0_'))).toBe(true); // boucle de l'autre côté de l'antiméridien
  });
  it("ne recouvre pas le point d'une autre localité", () => {
    const r = placerEtiquettes([
      { x: 200, y: 200, nom: 'Gradignan', pop: 24, capitale: false },
      { x: 160, y: 204, nom: 'Canéjan', pop: 5, capitale: false },
    ], largeur, 400, 400, [], { cotes: ['gauche', 'droite'] });
    // Gradignan ne peut pas s'écrire à gauche (il recouvrirait le point de Canéjan) : il va à droite ; Canéjan tient à gauche.
    expect(r.find((e) => e.nom === 'Gradignan')?.cote).toBe('droite');
    expect(r.map((e) => e.nom).sort()).toEqual(['Canéjan', 'Gradignan']);
  });
  it('nomme en premier la localité prioritaire (celle du joueur)', () => {
    const r = placerEtiquettes([
      { x: 200, y: 200, nom: 'Gros voisin', pop: 24, capitale: false },
      { x: 204, y: 203, nom: 'Canéjan', pop: 5, capitale: false, prioritaire: true },
    ], largeur, 400, 400, [], { cotes: ['droite'] });
    expect(r.map((e) => e.nom)).toEqual(['Canéjan']); // la localité du joueur passe avant
  });
});
