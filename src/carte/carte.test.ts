// Tests de la carte hexagonale : grille, géographie, brouillard, couleurs.
import { describe, expect, it } from 'vitest'; // outils de test
import { assombrissement, ASSOMBRI_MAX, connue, JOUR_MS, voile, voir } from './brouillard'; // brouillard
import { couleurAltitude } from './couleur'; // couleurs
import { decoderTerrarium, tuileDe, urlRelief, versLatLon, versMetres } from './geo'; // géographie
import { cle, deCle, depuisPixel, disque, distance, sommets, versPixel, voisins } from './hex'; // grille

describe('grille', () => {
  it('a six voisins, tous à distance 1', () => {
    const v = voisins({ q: 2, r: -3 }); // voisins
    expect(v).toHaveLength(6); // six
    for (const h of v) expect(distance({ q: 2, r: -3 }, h)).toBe(1); // tous à une case
  });
  it('mesure les distances et les disques', () => {
    expect(distance({ q: 0, r: 0 }, { q: 3, r: -1 })).toBe(3); // exemple
    expect(disque({ q: 0, r: 0 }, 1)).toHaveLength(7); // centre + 6
    expect(disque({ q: 5, r: 5 }, 2)).toHaveLength(19); // 1 + 6 + 12
  });
  it('retrouve la case à partir de son centre en pixels, et un peu autour', () => {
    for (const h of [{ q: 0, r: 0 }, { q: 3, r: -2 }, { q: -4, r: 5 }]) {
      const c = versPixel(h, 40); // centre
      expect(depuisPixel(c.x, c.y, 40)).toEqual(h); // aller-retour
      expect(depuisPixel(c.x + 10, c.y - 8, 40)).toEqual(h); // un peu à côté, même case
    }
  });
  it('dessine six sommets à la distance du rayon', () => {
    const c = versPixel({ q: 1, r: 1 }, 30); // centre
    const s = sommets({ q: 1, r: 1 }, 30); // sommets
    expect(s).toHaveLength(6); // six
    for (const p of s) expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeCloseTo(30, 6); // à 30 du centre
  });
  it('écrit et relit les clés', () => {
    expect(cle({ q: -2, r: 7 })).toBe('-2,7'); // texte
    expect(deCle('-2,7')).toEqual({ q: -2, r: 7 }); // retour
    expect(deCle('abc')).toBeNull(); // clé abîmée
  });
});

describe('géographie', () => {
  const origine = { lat: 44.76, lon: -0.64 }; // Canéjan
  it('fait l’aller-retour mètres ↔ latitude / longitude', () => {
    const p = versLatLon(origine, 1500, -800); // 1,5 km à l'est, 800 m au nord
    expect(p.lat).toBeGreaterThan(origine.lat); // le nord
    expect(p.lon).toBeGreaterThan(origine.lon); // l'est
    const m = versMetres(origine, p); // retour
    expect(m.x).toBeCloseTo(1500, 3); // même x
    expect(m.y).toBeCloseTo(-800, 3); // même y
  });
  it('trouve la tuile d’un point connu', () => {
    const t = tuileDe({ lat: 0, lon: 0 }, 1); // à zoom 1, le point (0, 0) est à l'angle des 4 tuiles
    expect(t.x).toBe(1); // colonne
    expect(t.y).toBe(1); // rangée
    expect(t.fx).toBeCloseTo(0, 6); // coin de la tuile
  });
  it('décode l’altitude Terrarium', () => {
    expect(decoderTerrarium(128, 0, 0)).toBe(0); // niveau de la mer
    expect(decoderTerrarium(128, 100, 128)).toBeCloseTo(100.5, 6); // 100,5 m
    expect(urlRelief(12, 2000, 1500)).toContain('/terrarium/12/2000/1500.png'); // adresse
  });
});

describe('brouillard', () => {
  it('assombrit de plus en plus, sans dépasser le maximum', () => {
    expect(assombrissement(0)).toBe(0); // à l'instant : clair
    const a = assombrissement(JOUR_MS); // un jour
    const b = assombrissement(30 * JOUR_MS); // un mois
    const c = assombrissement(3650 * JOUR_MS); // dix ans
    expect(a).toBeGreaterThan(0); // déjà un peu de voile
    expect(b).toBeGreaterThan(a); // plus après un mois
    expect(c).toBeGreaterThan(b); // plus encore
    expect(c).toBeLessThanOrEqual(ASSOMBRI_MAX); // plafonné
  });
  it('voit autour de soi, et dit inconnu ce qu’on n’a pas vu', () => {
    const vus = voir({}, { q: 0, r: 0 }, 1000); // on regarde en (0,0)
    expect(connue(vus, { q: 1, r: 0 })).toBe(true); // un voisin est vu
    expect(connue(vus, { q: 3, r: 0 })).toBe(false); // plus loin : inconnu
    expect(voile(vus, { q: 3, r: 0 }, 1000)).toBe(1); // noir
    expect(voile(vus, { q: 0, r: 0 }, 1000)).toBe(0); // clair
    expect(voile(vus, { q: 0, r: 0 }, 1000 + 7 * JOUR_MS)).toBeGreaterThan(0); // une semaine après : voilé
  });
});

describe('couleurs', () => {
  it('donne une couleur valide pour toute altitude, du fond des mers aux neiges', () => {
    for (const a of [-50, 0, 3, 100, 800, 2000, 4000]) expect(couleurAltitude(a)).toMatch(/^rgb\(\d+, \d+, \d+\)$/); // format
    expect(couleurAltitude(-10)).toBe(couleurAltitude(0)); // sous 0 : la mer
    expect(couleurAltitude(100)).not.toBe(couleurAltitude(2000)); // la plaine et la montagne diffèrent
  });
});

describe('état de la carte', () => {
  const t0 = Date.UTC(2026, 11, 11, 12, 0, 0); // un midi de décembre (UTC)
  it('déplace le personnage, fait passer le temps et révèle les voisins', async () => {
    const { etatNeuf, deplacer, COUT_DEPLACEMENT_MS } = await import('./etat'); // module testé
    const e0 = etatNeuf({ lat: 44.76, lon: -0.64 }, t0); // départ
    const e1 = deplacer(e0, { q: 1, r: 0 }); // un pas vers l'est
    expect(e1.pion).toEqual({ q: 1, r: 0 }); // il a bougé
    expect(e1.maintenant).toBe(t0 + COUT_DEPLACEMENT_MS); // le temps a passé
    expect(connue(e1.vus, { q: 2, r: 0 })).toBe(true); // une nouvelle case est vue
    expect(voile(e1.vus, { q: -1, r: 0 }, e1.maintenant)).toBeGreaterThan(0); // l'ancienne s'assombrit déjà un peu
  });
  it('attendre ne remonte jamais le temps', async () => {
    const { etatNeuf, attendre } = await import('./etat'); // module testé
    const e = etatNeuf({ lat: 44.76, lon: -0.64 }, t0); // départ
    expect(attendre(e, -5000).maintenant).toBe(t0); // pas de retour en arrière
    expect(attendre(e, 3600_000).maintenant).toBe(t0 + 3600_000); // une heure
  });
  it('remet en ordre un état abîmé', async () => {
    const { sanitizeEtat } = await import('./etat'); // module testé
    const e = sanitizeEtat({ origine: { lat: 'x' }, pion: { q: 1.4, r: 'a' }, vus: { '0,0': 5, 'zz': 1, '1,1': 'a' } }, t0); // valeurs absurdes
    expect(e.origine.lat).toBeCloseTo(44.76, 5); // repli sur le départ
    expect(e.pion).toEqual({ q: 1, r: 0 }); // arrondi et repli
    expect(Object.keys(e.vus)).toEqual(['0,0']); // seule la clé bien formée reste
    expect(sanitizeEtat('n’importe quoi', t0).maintenant).toBe(t0); // texte : état neuf
  });
  it('donne le moment de la journée', async () => {
    const { periode } = await import('./etat'); // module testé
    expect(periode(new Date(2026, 5, 1, 3, 0).getTime())).toBe('Nuit'); // 3 h
    expect(periode(new Date(2026, 5, 1, 7, 0).getTime())).toBe('Aube'); // 7 h
    expect(periode(new Date(2026, 5, 1, 12, 0).getTime())).toBe('Jour'); // midi
    expect(periode(new Date(2026, 5, 1, 19, 0).getTime())).toBe('Crépuscule'); // 19 h
  });
});
