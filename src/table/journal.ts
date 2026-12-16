// Journal des jets de la table (façon fenêtre de discussion de Fantasy Grounds) : liste bornée, pure, sérialisable. Testée.

export interface Jet {
  t: number; // date du jet (ms)
  texte: string; // ce qui a été lancé (« 2d6 + 3 »)
  detail: string; // résultat détaillé (« 4 + 2 »)
  total: number; // total, modificateur compris
}

export const MAX_JETS = 40; // nombre de jets gardés

// Ajoute un jet en fin de liste, en gardant les plus récents.
export function ajouterJet(liste: readonly Jet[], jet: Jet): Jet[] {
  return [...liste, jet].slice(-MAX_JETS); // borne
}

// Nettoie une liste lue du disque (valeurs inconnues ignorées).
export function nettoyerJournal(brut: unknown): Jet[] {
  if (!Array.isArray(brut)) return []; // rien de valable
  const sortie: Jet[] = [];
  for (const j of brut) {
    if (typeof j !== 'object' || j === null) continue; // pas un jet
    const o = j as Record<string, unknown>;
    if (typeof o.texte !== 'string' || typeof o.total !== 'number' || !Number.isFinite(o.total)) continue; // incomplet
    sortie.push({ t: typeof o.t === 'number' && Number.isFinite(o.t) ? o.t : 0, texte: o.texte.slice(0, 80), detail: typeof o.detail === 'string' ? o.detail.slice(0, 120) : '', total: o.total });
  }
  return sortie.slice(-MAX_JETS);
}

// Texte du modificateur : « + 3 », « − 2 » ou vide.
export function texteModif(m: number): string {
  if (!m) return ''; // aucun
  return m > 0 ? ` + ${m}` : ` − ${-m}`; // signe
}

// Borne le modificateur à −99..99.
export function bornerModif(m: number): number {
  return Math.max(-99, Math.min(99, Math.trunc(Number.isFinite(m) ? m : 0))); // entier borné
}
