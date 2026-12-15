// Tests de la détection du double toucher.
import { describe, expect, it } from 'vitest';
import { estDoubleToucher } from './doubleToucher';

describe('estDoubleToucher', () => {
  const a = { t: 1000, x: 100, y: 100, id: 'n1' };
  it('accepte deux appuis proches sur le même objet', () => expect(estDoubleToucher(a, { ...a, t: 1200, x: 105 })).toBe(true));
  it('refuse un autre objet, un fond ou rien', () => {
    expect(estDoubleToucher(a, { ...a, t: 1200, id: 'n2' })).toBe(false);
    expect(estDoubleToucher({ ...a, id: null }, { ...a, t: 1200, id: null })).toBe(false);
    expect(estDoubleToucher(null, a)).toBe(false);
  });
  it('refuse un appui trop lent ou trop loin', () => {
    expect(estDoubleToucher(a, { ...a, t: 1600 })).toBe(false);
    expect(estDoubleToucher(a, { ...a, t: 1200, x: 160 })).toBe(false);
  });
});
