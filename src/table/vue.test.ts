// Tests du cadrage d'un objet (zoom « dans » un élément).
import { describe, expect, it } from 'vitest';
import { cadrer, versCanevas } from './vue';

describe('cadrer', () => {
  it("remplit la fenêtre avec l'objet, centré", () => {
    const v = cadrer({ x: 100, y: 50, w: 400, h: 200 }, 1000, 800, 20); // objet large
    expect(v.zoom).toBeCloseTo(960 / 400); // limité par la largeur
    const c = versCanevas(v, 500, 400); // milieu de l'écran
    expect(c.x).toBeCloseTo(300); // centre de l'objet en x
    expect(c.y).toBeCloseTo(150); // centre de l'objet en y
  });
  it('borne le zoom pour un très petit objet', () => {
    expect(cadrer({ x: 0, y: 0, w: 2, h: 2 }, 800, 600).zoom).toBe(4); // ZOOM_MAX
  });
});
