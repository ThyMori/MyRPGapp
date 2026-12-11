// Un d100 se lance avec deux d10 : les dizaines (00, 10… 90) et les unités (0 à 9). Fonction pure.

// Découpe un résultat de 1 à 100 en face des dizaines (0 à 9, écrite « 00 » à « 90 ») et face des unités (0 à 9). 100 s'écrit « 00 » et 0.
export function splitD100(n: number): { tens: number; units: number } {
  if (!Number.isInteger(n) || n < 1 || n > 100) throw new RangeError('Résultat de d100 hors de 1..100'); // refuse l'absurde
  const v = n === 100 ? 0 : n; // 100 est lu « 00 » + 0
  return { tens: Math.floor(v / 10), units: v % 10 }; // dizaines et unités
}

// Opération inverse : lit les deux d10 (le « 00 » + 0 vaut 100).
export function joinD100(tens: number, units: number): number {
  const v = tens * 10 + units; // 0 à 99
  return v === 0 ? 100 : v; // 00 + 0 = 100
}
