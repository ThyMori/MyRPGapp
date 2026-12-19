// Tests de la position d'une barre flottante.
import { describe, expect, it } from 'vitest';
import { borneBarre, nettoyerPosBarre } from './positionBarre';

describe('barre flottante', () => {
  const zone = { w: 1000, h: 600 }, taille = { w: 300, h: 200 };
  it('laisse en place ce qui est dans la zone', () => { expect(borneBarre({ x: 100, y: 50 }, taille, zone)).toEqual({ x: 100, y: 50 }); });
  it('ramène dans la zone', () => {
    expect(borneBarre({ x: -500, y: -9 }, taille, zone)).toEqual({ x: 8, y: 8 });
    expect(borneBarre({ x: 5000, y: 5000 }, taille, zone)).toEqual({ x: 692, y: 392 });
  });
  it('barre plus grande que la zone : en haut à gauche ; valeurs absurdes : neutres', () => {
    expect(borneBarre({ x: 300, y: 300 }, { w: 2000, h: 2000 }, zone)).toEqual({ x: 8, y: 8 });
    expect(borneBarre({ x: NaN, y: Infinity }, taille, zone)).toEqual({ x: 8, y: 392 });
  });
  it('relit une position enregistrée', () => {
    expect(nettoyerPosBarre({ x: 1, y: 2 })).toEqual({ x: 1, y: 2 }); expect(nettoyerPosBarre({ x: 'a' })).toBeNull(); expect(nettoyerPosBarre(null)).toBeNull();
  });
});
