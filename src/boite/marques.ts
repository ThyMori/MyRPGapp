// Marques communes aux fiches de personnage (Anneau Unique et BRP) pour la « boîte de choses » : PNJ, photocopie. Logique pure.

// Ce qu'une fiche peut porter en plus : PNJ (réutilisable à volonté), copie (photocopie d'un PNJ posée sur la table).
export interface Marques {
  pnj?: boolean; // personnage non joueur : chaque glissement sur la table en fait une photocopie
  copie?: boolean; // cette fiche est une photocopie : elle ne vit que sur la table, jamais dans la boîte
  copieDe?: string; // identifiant de l'original d'une photocopie
}

// Lit les marques d'une fiche enregistrée (tout ce qui n'est pas bien formé est ignoré).
export function lireMarques(brut: unknown): Marques {
  const r = (typeof brut === 'object' && brut !== null ? brut : {}) as Record<string, unknown>; // fiche lue
  const m: Marques = {}; // marques gardées
  if (r.pnj === true) m.pnj = true; // PNJ
  if (r.copie === true && typeof r.copieDe === 'string' && r.copieDe) { m.copie = true; m.copieDe = r.copieDe.slice(0, 80); } // photocopie : toujours avec son original
  return m;
}

// Nom d'une nouvelle photocopie : « Nom #n », n = plus grand numéro déjà pris + 1 (les numéros ne sont jamais réutilisés tant qu'une copie plus haute existe).
export function nomDeCopie(nomOriginal: string, nomsDesCopies: string[]): string {
  const base = nomOriginal.trim() || 'Sans nom'; // nom de l'original
  const debut = `${base} #`; // début d'un nom de copie
  let max = 0; // plus grand numéro rencontré
  for (const n of nomsDesCopies) {
    if (!n.startsWith(debut)) continue; // copie d'un autre
    const k = Number(n.slice(debut.length)); // numéro
    if (Number.isInteger(k) && k > max) max = k; // retient
  }
  return `${base} #${max + 1}`; // numéro suivant
}

// Vrai si la fiche s'affiche dans la boîte (une photocopie n'y figure pas).
export function dansLaBoite(m: Marques): boolean {
  return !m.copie; // les copies restent sur la table
}
