// Matières des dés en 3D : réglages physiques (rugosité, métal, vernis, motif) et couleurs dérivées. Pur : testé sans navigateur.
import type { Matiere } from '../table/des'; // matières du menu radial

// Motifs calculés par le shader (en 3D, sans coutures) : 0 = aucun, 1 = marbré, 2 = bois, 3 = pierre, 4 = os.
export type Motif = 0 | 1 | 2 | 3 | 4;
export interface ParamMatiere {
  motif: Motif; // motif du corps
  rugosite: number; // 0 (miroir) à 1 (mat)
  metal: number; // 0 (matière) à 1 (métal)
  opacite: number; // 1 = plein
  vernis: number; // couche de vernis brillant, 0 à 1
  reflets: number; // intensité des reflets de la pièce
  veines: number; // force du second ton du motif, 0 à 1
}

export const PARAMS_MATIERE: Record<Matiere, ParamMatiere> = {
  resine: { motif: 1, rugosite: 0.18, metal: 0, opacite: 1, vernis: 1, reflets: 0.9, veines: 1 }, // résine marbrée (comme les dés de Fantasy Grounds)
  bois: { motif: 2, rugosite: 0.6, metal: 0, opacite: 1, vernis: 0.25, reflets: 0.3, veines: 0.8 },
  metal: { motif: 0, rugosite: 0.28, metal: 0.95, opacite: 1, vernis: 0.2, reflets: 1.4, veines: 0 },
  verre: { motif: 0, rugosite: 0.05, metal: 0, opacite: 0.58, vernis: 1, reflets: 1.2, veines: 0 },
  pierre: { motif: 3, rugosite: 0.88, metal: 0, opacite: 1, vernis: 0, reflets: 0.15, veines: 0.7 },
  os: { motif: 4, rugosite: 0.7, metal: 0, opacite: 1, vernis: 0.1, reflets: 0.2, veines: 0.6 },
};

export type Rgb = [number, number, number]; // composantes de 0 à 1

// RGB → teinte (0-360), saturation et clarté (0-1).
export function versHsl([r, g, b]: Rgb): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
// Teinte, saturation, clarté → RGB.
export function depuisHsl(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s, hh = (((h % 360) + 360) % 360) / 60, x = c * (1 - Math.abs((hh % 2) - 1)), m = l - c / 2;
  const [r, g, b] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

// Second ton du marbre : la teinte glisse (+38°), plus claire et plus vive ; un dé très sombre ou très clair reste dans sa famille.
export function tonVeine(base: Rgb): Rgb {
  const [h, s, l] = versHsl(base);
  return depuisHsl(h + 38, Math.min(1, s * 1.15 + 0.1), l < 0.25 ? l + 0.3 : l > 0.8 ? l - 0.3 : Math.min(0.78, l + 0.22));
}
// Ton des veines sombres (fines fissures) : le même mais très foncé.
export function tonCreux(base: Rgb): Rgb {
  const [h, s, l] = versHsl(base);
  return depuisHsl(h - 10, s, l * 0.35);
}
