// Tests des vues qui cadrent des rectangles.
import { describe, expect, it } from 'vitest';
import { boiteDe, vueSur } from './vueSur';

describe('vueSur', () => {
  it('cadre un rectangle au centre de l’écran', () => {
    const v = vueSur({ x: 100, y: 50, w: 200, h: 100 }, 1000, 500, 0);
    expect(v.zoom).toBeCloseTo(5); // 200 unités → 1000 px
    expect((100 + 100) * v.zoom + v.tx).toBeCloseTo(500);
    expect((50 + 50) * v.zoom + v.ty).toBeCloseTo(250);
  });
  it('ne dépasse pas le zoom maximal', () => expect(vueSur({ x: 0, y: 0, w: 1, h: 1 }, 800, 600).zoom).toBeLessThanOrEqual(40));
  it('boîte englobante', () => {
    expect(boiteDe([])).toBeNull();
    expect(boiteDe([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 10, h: 10 }])).toEqual({ x: 0, y: 0, w: 30, h: 15 });
  });
});

import { assezGrand, vueAjuster, vueCadrage, vueCouvrir } from './vueSur';
describe('vueCouvrir et assezGrand', () => {
  it('le cadrage rend la surface au moins égale à celle de la table, même en portrait', () => {
    for (const [l, h] of [[390, 780], [1280, 800], [800, 1200]]) {
      const fiche = { x: 10, y: 20, w: 1100, h: 851 };
      const v = vueCouvrir(fiche, l, h);
      expect(fiche.w * v.zoom * fiche.h * v.zoom).toBeGreaterThanOrEqual(l * h);
      expect(assezGrand(fiche, v.zoom, l, h)).toBe(true);
    }
  });
  it('trop petit sous 75 %', () => {
    expect(assezGrand({ w: 100, h: 100 }, 1, 1000, 800)).toBe(false);
    expect(assezGrand({ w: 1000, h: 800 }, 0.9, 1000, 800)).toBe(true); // 81 %
    expect(assezGrand({ w: 1000, h: 800 }, 0.8, 1000, 800)).toBe(false); // 64 %
  });
  it('reste centré dans la partie libre', () => {
    const v = vueCouvrir({ x: 0, y: 0, w: 100, h: 100 }, 1000, 800, 280);
    expect(v.tx + 50 * v.zoom).toBeCloseTo(280 + 720 / 2);
  });
});

describe('cadrage en paysage : plein écran sans déborder', () => {
  const fiche = { x: 0, y: 0, w: 1100, h: 851 };
  it('en paysage, la fiche tient en entier, centrée, et reste utilisable même en 16:9', () => {
    for (const [l, h] of [[1400, 850], [1920, 1080], [2560, 1080]]) {
      const v = vueCadrage(fiche, l, h);
      expect(fiche.w * v.zoom).toBeLessThanOrEqual(l + 0.01); expect(fiche.h * v.zoom).toBeLessThanOrEqual(h + 0.01); // rien ne déborde
      expect(Math.max((fiche.w * v.zoom) / l, (fiche.h * v.zoom) / h)).toBeGreaterThan(0.97); // et remplit un sens
      expect(assezGrand(fiche, v.zoom, l, h)).toBe(true);
    }
  });
  it('en portrait (téléphone), on couvre la table quitte à déborder', () => {
    const v = vueCadrage(fiche, 400, 800); expect(fiche.w * v.zoom * (fiche.h * v.zoom)).toBeGreaterThanOrEqual(400 * 800);
  });
  it('avec le volet qui cache la gauche, on cadre dans la partie libre', () => {
    const v = vueAjuster(fiche, 1400, 850, 300); expect(fiche.w * v.zoom).toBeLessThanOrEqual(1100.01);
    expect(300 + 1100 / 2).toBeCloseTo(v.tx + (fiche.w / 2) * v.zoom, 0);
  });
  it("un petit élément reste inutilisable en paysage s'il ne remplit rien", () => { expect(assezGrand({ w: 100, h: 100 }, 1, 1400, 850)).toBe(false); });
});
