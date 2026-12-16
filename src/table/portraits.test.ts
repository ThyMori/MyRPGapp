// Tests des portraits.
import { describe, expect, it } from 'vitest';
import { MAX_PORTRAITS, carreCentral, clePortrait, nettoyerPortraits } from './portraits';

const ok = 'data:image/jpeg;base64,/9j/4AAQ';

describe('portraits', () => {
  it('compose la clé', () => expect(clePortrait('brp', 'a1')).toBe('brp:a1'));
  it('ne garde que de petites images en data URL', () => {
    const l = nettoyerPortraits({ a: ok, b: 'http://x/y.jpg', c: 'data:text/html;base64,AAAA', d: 5, e: `data:image/jpeg;base64,${'A'.repeat(70000)}` });
    expect(Object.keys(l)).toEqual(['a']);
  });
  it('plafonne le nombre', () => {
    const gros = Object.fromEntries(Array.from({ length: MAX_PORTRAITS + 10 }, (_, i) => [`k${i}`, ok]));
    expect(Object.keys(nettoyerPortraits(gros))).toHaveLength(MAX_PORTRAITS);
    expect(nettoyerPortraits(null)).toEqual({});
  });
  it('découpe le carré central', () => {
    expect(carreCentral(400, 200)).toEqual({ x: 100, y: 0, c: 200 });
    expect(carreCentral(100, 300)).toEqual({ x: 0, y: 100, c: 100 });
  });
});
