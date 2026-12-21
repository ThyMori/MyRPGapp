// Brouillard de guerre / caviardage d'une image : une base (tout clair ou tout caché) puis des traits de pinceau qui cachent ou révèlent. Pur, sans DOM, sérialisable.

export const TRAITS_MAX = 400; // plafond de traits par image
export const POINTS_MAX = 600; // plafond de points par trait
export const RAYON_MIN = 0.002; // rayon minimal du pinceau (fraction de la largeur de l'image)
export const RAYON_MAX = 0.3; // rayon maximal

// Ce que fait un trait : cacher (noircir) ou révéler (effacer le noir).
export type ModeTrait = 'cacher' | 'reveler';

// Un trait de pinceau. `p` = x0, y0, x1, y1… ; x en fraction de la LARGEUR de l'image, y en fraction de sa HAUTEUR ; `r` = rayon en fraction de la largeur.
export interface Trait {
  m: ModeTrait; // cacher ou révéler
  r: number; // rayon
  p: number[]; // points à plat
}

// Le brouillard d'une image : état de départ puis traits dans l'ordre (le dernier gagne).
export interface Brouillard {
  base: 'clair' | 'cache'; // tout visible ou tout caché au départ
  traits: Trait[]; // traits dans l'ordre
}

// Borne un nombre.
function borne(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n)); // dans l'intervalle
}

// Un brouillard vide : tout est visible.
export function brouillardVide(): Brouillard {
  return { base: 'clair', traits: [] }; // rien de caché
}

// Tout caché (les traits précédents sont oubliés).
export function toutCacher(): Brouillard {
  return { base: 'cache', traits: [] }; // noir complet
}

// Tout révélé (les traits précédents sont oubliés).
export function toutReveler(): Brouillard {
  return brouillardVide(); // plus rien de caché
}

// Le brouillard ne cache-t-il rien du tout ? (inutile de le dessiner ni de le garder)
export function estVide(b: Brouillard | undefined): boolean {
  return b === undefined || (b.base === 'clair' && b.traits.every((t) => t.m === 'reveler')); // des « révéler » sur du clair ne changent rien
}

// Un trait neuf d'un seul point (rayon et point bornés).
export function nouveauTrait(mode: ModeTrait, rayon: number, x: number, y: number): Trait {
  return { m: mode, r: borne(Number.isFinite(rayon) ? rayon : 0.02, RAYON_MIN, RAYON_MAX), p: [borne(x, 0, 1), borne(y, 0, 1)] }; // un point
}

// Ajoute un point à un trait (ignoré s'il est trop près du précédent ou si le plafond est atteint).
export function prolongerTrait(t: Trait, x: number, y: number): Trait {
  if (t.p.length >= POINTS_MAX * 2) return t; // plafond de points
  const px = t.p[t.p.length - 2], py = t.p[t.p.length - 1]; // dernier point
  const nx = borne(x, 0, 1), ny = borne(y, 0, 1); // point borné
  if (Math.hypot(nx - px, ny - py) < t.r / 4) return t; // trop près : inutile
  return { ...t, p: [...t.p, nx, ny] }; // trait prolongé
}

// Ajoute un trait ; null si le plafond de traits est atteint.
export function ajouterTrait(b: Brouillard | undefined, t: Trait): Brouillard | null {
  const base = b ?? brouillardVide(); // départ
  if (base.traits.length >= TRAITS_MAX) return null; // plein
  return { base: base.base, traits: [...base.traits, t] }; // avec le trait
}

// Remplace le dernier trait (pendant qu'on dessine) ou l'ajoute s'il n'y en avait pas encore d'en cours ; null si plein.
export function majDernierTrait(b: Brouillard | undefined, t: Trait, enCours: boolean): Brouillard | null {
  const base = b ?? brouillardVide(); // départ
  if (!enCours) return ajouterTrait(base, t); // premier point du trait
  return { base: base.base, traits: [...base.traits.slice(0, -1), t] }; // le dernier trait grandit
}

// Retire le dernier trait.
export function annulerDernier(b: Brouillard | undefined): Brouillard {
  const base = b ?? brouillardVide(); // départ
  return { base: base.base, traits: base.traits.slice(0, -1) }; // sans le dernier
}

// Nettoie un brouillard lu du stockage ou d'un message : jamais d'erreur ; undefined s'il ne cache rien.
export function nettoyerBrouillard(brut: unknown): Brouillard | undefined {
  if (typeof brut !== 'object' || brut === null) return undefined; // rien d'exploitable
  const o = brut as Record<string, unknown>; // champs
  const traits: Trait[] = []; // résultat
  for (const x of (Array.isArray(o.traits) ? o.traits : []).slice(0, TRAITS_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un trait
    const t = x as Record<string, unknown>; // champs du trait
    if ((t.m !== 'cacher' && t.m !== 'reveler') || !Array.isArray(t.p)) continue; // forme inconnue
    const p: number[] = []; // points propres
    for (let i = 0; i + 1 < t.p.length && p.length < POINTS_MAX * 2; i += 2) {
      const [x0, y0] = [Number(t.p[i]), Number(t.p[i + 1])]; // un point
      if (Number.isFinite(x0) && Number.isFinite(y0)) p.push(borne(x0, 0, 1), borne(y0, 0, 1)); // gardé s'il est lisible
    }
    if (p.length >= 2) traits.push({ m: t.m, r: borne(Number.isFinite(Number(t.r)) ? Number(t.r) : 0.02, RAYON_MIN, RAYON_MAX), p }); // trait propre
  }
  const b: Brouillard = { base: o.base === 'cache' ? 'cache' : 'clair', traits }; // brouillard propre
  return estVide(b) ? undefined : b; // un brouillard sans effet n'est pas gardé
}
