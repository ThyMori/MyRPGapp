// Tests de la géométrie des fenêtres flottantes.
import { describe, expect, it } from 'vitest';
import { BARRE, HAUTEUR_MIN, LARGEUR_MIN, borner, pleinEcran, rectDepart, redimensionner } from './fenetres';

const zone = { w: 1000, h: 600 };

describe('fenêtres flottantes', () => {
  it('chaque fenêtre de départ est décalée et tient dans la zone', () => {
    const a = rectDepart(0, zone); const b = rectDepart(1, zone);
    expect(b.x - a.x).toBe(28);
    for (const r of [a, b]) { expect(r.x + r.w).toBeLessThanOrEqual(zone.w); expect(r.y + r.h).toBeLessThanOrEqual(zone.h + 28); }
  });
  it('garde la barre de titre visible', () => {
    const r = borner({ x: 5000, y: 5000, w: 400, h: 300 }, zone);
    expect(r.x).toBeLessThan(zone.w);
    expect(r.y).toBe(zone.h - BARRE);
    expect(borner({ x: 0, y: -50, w: 400, h: 300 }, zone).y).toBe(0);
  });
  it('respecte la taille minimale en redimensionnant', () => {
    const r = redimensionner({ x: 10, y: 10, w: 400, h: 300 }, -900, -900, zone);
    expect(r.w).toBe(LARGEUR_MIN);
    expect(r.h).toBe(HAUTEUR_MIN);
  });
  it('plein écran sur téléphone seulement', () => {
    expect(pleinEcran({ w: 400, h: 800 })).toBe(true);
    expect(pleinEcran(zone)).toBe(false);
  });
});
