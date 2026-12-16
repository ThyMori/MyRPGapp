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
