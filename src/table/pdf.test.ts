// Tests des calculs d'import de PDF.
import { describe, expect, it } from 'vitest';
import { echellePdf, estPdf, pageChoisie, PDF_PIXELS_MAX, signaturePdf } from './pdf';

describe('estPdf', () => {
  it('reconnaît le type MIME', () => expect(estPdf({ type: 'application/pdf', name: 'x' })).toBe(true));
  it("reconnaît l'extension sans type", () => expect(estPdf({ type: '', name: 'Carte.PDF' })).toBe(true));
  it('refuse une image', () => expect(estPdf({ type: 'image/png', name: 'a.pdf' })).toBe(false));
});

describe('signaturePdf', () => {
  it('trouve %PDF-', () => expect(signaturePdf(new TextEncoder().encode('%PDF-1.7\n'))).toBe(true));
  it('refuse du texte quelconque', () => expect(signaturePdf(new TextEncoder().encode('bonjour'))).toBe(false));
  it('accepte des octets parasites devant', () => expect(signaturePdf(new TextEncoder().encode('\n\n%PDF-1.4'))).toBe(true));
});

describe('echellePdf', () => {
  it('amène le grand côté à 2048', () => expect(echellePdf(612, 792) * 792).toBeCloseTo(2048, 5));
  it('valeurs absurdes : repli sûr', () => expect(Number.isFinite(echellePdf(NaN, -3))).toBe(true));
  it('page géante : pixels bornés', () => {
    const k = echellePdf(14400, 14400, 100000); // demande énorme
    expect(14400 * k * 14400 * k).toBeLessThanOrEqual(PDF_PIXELS_MAX * 1.001);
  });
});

describe('pageChoisie', () => {
  it('borne', () => { expect(pageChoisie('0', 5)).toBe(1); expect(pageChoisie('99', 5)).toBe(5); expect(pageChoisie('3', 5)).toBe(3); });
  it('illisible → 1', () => expect(pageChoisie('abc', 5)).toBe(1));
});
