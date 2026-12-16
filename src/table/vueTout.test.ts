// Tests de la vue « voir tout ».
import { describe, expect, it } from 'vitest';
import { vueTout } from './vueTout';
import { vueDepart } from './vue';
import type { ObjetCarte } from './objets';

const carte = (x: number, y: number, w: number): ObjetCarte => ({ id: 'a', type: 'carte', carteId: 'c', imageId: 'i', nom: 'n', iw: 100, ih: 100, x, y, w, z: 1, rogne: { x: 0, y: 0, w: 1, h: 1 } });

describe('vueTout', () => {
  it('revient à la vue de départ si la table est vide', () => expect(vueTout([], 800, 600)).toEqual(vueDepart()));
  it('fait rentrer et centre deux cartes éloignées', () => {
    const v = vueTout([carte(0, 0, 100), carte(1900, 900, 100)], 1000, 500, 0);
    expect(v.zoom).toBeCloseTo(0.5); // 2000 unités de large sur 1000 px
    expect(v.tx + 2000 * v.zoom).toBeCloseTo(1000); // le bord droit touche
  });
  it('ne zoome pas au-delà du maximum sur une petite carte', () => expect(vueTout([carte(0, 0, 1)], 800, 600).zoom).toBeLessThanOrEqual(40));
});
