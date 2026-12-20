// Plusieurs tables (parties) : registre, clés de stockage par table, fichier d'export. Pur : aucun DOM, aucun stockage (testé).
// Une « table » = toute une partie : la table elle-même (cartes posées, fiches, jetons, dés, chat, sessions), la bibliothèque de cartes, les PJ, les PNJ et les voyages.

export const PRINCIPALE = 'principale'; // la table d'origine : ses clés de stockage n'ont pas changé (rien à migrer)
// Les clés de stockage qui appartiennent à une table (le reste, comme la place de la barre de sélection, est un réglage de l'appareil).
export const CLES_DONNEES: readonly string[] = ['table-vierge', 'cartes', 'pj.anneau', 'pnj.anneau', 'pnj.catalogue', 'pj.voyage'];
export const NOM_MAX = 60; // longueur maximale d'un nom de table
export const TABLES_MAX = 50; // nombre maximal de tables
export const FORMAT_FICHIER = 'myrpgapp-table'; // marque du fichier d'export
export const VERSION_FICHIER = 1; // à monter si la forme du fichier change
export const MINI = '.mini'; // suffixe de la miniature d'une image de carte (même valeur que table/cartes.ts)
export const FICHIER_CARACTERES_MAX = 150_000_000; // un fichier plus gros n'est pas lu

// Une table du registre.
export interface InfoTable {
  id: string; // identifiant stable (jamais réutilisé)
  nom: string; // nom affiché
  creee: number; // date de création (ms)
}

// Le registre : la liste des tables et celle qui est ouverte.
export interface Registre {
  version: number; // version du format
  active: string; // identifiant de la table ouverte
  tables: InfoTable[]; // toutes les tables
}

// Un identifiant sûr : lettres, chiffres, point, tiret, tiret bas.
export function idSur(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(id); // forme stricte
}

// Un nom de table propre (sinon le repli).
export function nomSur(nom: unknown, repli = 'Table'): string {
  const n = typeof nom === 'string' ? nom.replace(/\s+/g, ' ').trim().slice(0, NOM_MAX) : ''; // espaces nettoyés, longueur limitée
  return n === '' ? repli : n; // jamais vide
}

// Le registre d'une installation neuve : la seule table d'origine.
export function registreDepart(now: number): Registre {
  return { version: 1, active: PRINCIPALE, tables: [{ id: PRINCIPALE, nom: 'Ma table', creee: now }] }; // une table
}

// Nettoie un registre lu du stockage : jamais d'erreur, toujours au moins une table, une table ouverte qui existe.
export function nettoyerRegistre(brut: unknown, now: number): Registre {
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {}; // lecture champ par champ
  const tables: InfoTable[] = []; // tables valides
  if (Array.isArray(o.tables)) {
    for (const t of o.tables.slice(0, TABLES_MAX)) {
      if (typeof t !== 'object' || t === null) continue; // pas une table
      const r = t as Record<string, unknown>;
      if (!idSur(r.id) || tables.some((x) => x.id === r.id)) continue; // identifiant absurde ou doublon
      tables.push({ id: r.id, nom: nomSur(r.nom), creee: Number.isFinite(r.creee) ? Number(r.creee) : now }); // table gardée
    }
  }
  if (tables.length === 0) return registreDepart(now); // rien d'exploitable
  const active = typeof o.active === 'string' && tables.some((t) => t.id === o.active) ? o.active : tables[0].id; // ouverte connue, sinon la première
  return { version: 1, active, tables }; // registre propre
}

// La clé de stockage d'une donnée pour une table (la table d'origine garde les clés historiques).
export function cleStockage(tableId: string, cle: string): string {
  if (tableId === PRINCIPALE || !CLES_DONNEES.includes(cle)) return cle; // historique, ou réglage de l'appareil
  return `t.${tableId}.${cle}`; // espace propre à la table
}

// Un nom qui n'existe pas encore : « Nom », puis « Nom (2) », « Nom (3) »…
export function nomLibre(registre: Registre, nom: string): string {
  const base = nomSur(nom); // nom propre
  const pris = new Set(registre.tables.map((t) => t.nom.toLowerCase())); // noms déjà pris (sans tenir compte des majuscules)
  if (!pris.has(base.toLowerCase())) return base; // libre
  for (let i = 2; i < 1000; i++) {
    const c = `${base.slice(0, NOM_MAX - 6)} (${i})`; // essai suivant
    if (!pris.has(c.toLowerCase())) return c; // libre
  }
  return base; // (inatteignable en pratique)
}

// Ajoute une table (sans l'ouvrir). Rend le registre ; inchangé si le plafond est atteint ou l'identifiant déjà pris.
export function ajouterTable(r: Registre, id: string, nom: string, now: number): Registre {
  if (r.tables.length >= TABLES_MAX || !idSur(id) || r.tables.some((t) => t.id === id)) return r; // refus
  return { ...r, tables: [...r.tables, { id, nom: nomLibre(r, nom), creee: now }] }; // ajoutée
}

// Renomme une table.
export function renommerTable(r: Registre, id: string, nom: string): Registre {
  const sans = { ...r, tables: r.tables.filter((t) => t.id !== id) }; // les AUTRES noms comptent pour l'unicité
  const n = nomLibre(sans, nom); // nom libre
  return { ...r, tables: r.tables.map((t) => (t.id === id ? { ...t, nom: n } : t)) }; // renommée
}

// Supprime une table : refusé pour la table ouverte et pour la dernière.
export function supprimerTable(r: Registre, id: string): Registre {
  if (id === r.active || r.tables.length <= 1) return r; // refus
  return { ...r, tables: r.tables.filter((t) => t.id !== id) }; // retirée
}

// Ouvre une table (si elle existe).
export function ouvrirTable(r: Registre, id: string): Registre {
  return r.tables.some((t) => t.id === id) ? { ...r, active: id } : r; // ouverte ou inchangé
}

// Les identifiants d'images (et de miniatures) d'une bibliothèque de cartes brute (déjà nettoyée ou non : on lit prudemment).
export function imagesDeCartes(brut: unknown): string[] {
  const ids = new Set<string>(); // sans doublon
  const cartes = typeof brut === 'object' && brut !== null ? (brut as { cartes?: unknown }).cartes : undefined; // la liste
  if (Array.isArray(cartes)) for (const c of cartes) {
    const id = typeof c === 'object' && c !== null ? (c as { imageId?: unknown }).imageId : undefined; // image de la carte
    if (typeof id === 'string' && id !== '') { ids.add(id); ids.add(id + MINI); } // image et miniature
  }
  return [...ids]; // liste
}

// Le contenu d'un fichier de table, une fois lu.
export interface ContenuTable {
  nom: string; // nom de la table
  donnees: Record<string, unknown>; // clé de stockage → valeur JSON
  images: Record<string, string>; // identifiant d'image → data URL
}

// Fabrique le texte du fichier d'export.
export function construireFichier(nom: string, donnees: Record<string, unknown>, images: Record<string, string>, now: number, versionApp: string): string {
  const propres: Record<string, unknown> = {}; // seulement les clés connues
  for (const k of CLES_DONNEES) if (donnees[k] !== undefined) propres[k] = donnees[k]; // copie
  return JSON.stringify({ format: FORMAT_FICHIER, version: VERSION_FICHIER, app: versionApp, exporte: new Date(now).toISOString(), nom: nomSur(nom), donnees: propres, images }); // texte
}

// Lit un fichier de table. Rend le contenu, ou une phrase d'erreur (français) si le fichier n'est pas utilisable.
export function lireFichier(texte: string, estImage: (s: unknown) => boolean): ContenuTable | string {
  if (texte.length > FICHIER_CARACTERES_MAX) return 'Ce fichier est trop gros.'; // plafond
  let brut: unknown;
  try { brut = JSON.parse(texte); } catch { return "Ce fichier n'est pas une table MyRPGapp (texte illisible)."; } // JSON abîmé
  if (typeof brut !== 'object' || brut === null) return "Ce fichier n'est pas une table MyRPGapp.";
  const o = brut as Record<string, unknown>;
  if (o.format !== FORMAT_FICHIER) return "Ce fichier n'est pas une table MyRPGapp.";
  if (typeof o.version !== 'number' || o.version > VERSION_FICHIER) return "Ce fichier vient d'une version plus récente de MyRPGapp : mets l'app à jour pour l'ouvrir.";
  const donnees: Record<string, unknown> = {}; // données retenues
  const d = typeof o.donnees === 'object' && o.donnees !== null ? (o.donnees as Record<string, unknown>) : {};
  for (const k of CLES_DONNEES) if (d[k] !== undefined) donnees[k] = d[k]; // seulement les clés connues (le reste est ignoré)
  const images: Record<string, string> = {}; // images retenues
  const im = typeof o.images === 'object' && o.images !== null ? (o.images as Record<string, unknown>) : {};
  for (const [id, v] of Object.entries(im)) if (idSur(id.endsWith(MINI) ? id.slice(0, -MINI.length) : id) && estImage(v)) images[id] = v as string; // identifiant sûr et image sûre
  return { nom: nomSur(o.nom, 'Table importée'), donnees, images }; // contenu
}

// Donne de nouveaux identifiants aux images d'un fichier importé (la même table importée deux fois ne partage aucune image : supprimer l'une ne casse pas l'autre).
export function renommerImages(c: ContenuTable, nouvelId: () => string): ContenuTable {
  const base = new Map<string, string>(); // ancien identifiant (sans miniature) → nouveau
  for (const id of Object.keys(c.images)) { const b = id.endsWith(MINI) ? id.slice(0, -MINI.length) : id; if (!base.has(b)) base.set(b, nouvelId()); } // un nouvel id par image
  const nouveau = (s: string): string | undefined => { // le nouveau texte pour un identifiant d'image (ou d'une miniature)
    if (base.has(s)) return base.get(s); // image
    if (s.endsWith(MINI) && base.has(s.slice(0, -MINI.length))) return base.get(s.slice(0, -MINI.length)) + MINI; // miniature
    return undefined; // autre texte
  };
  const marche = (v: unknown): unknown => { // parcourt le JSON et remplace les identifiants
    if (typeof v === 'string') return nouveau(v) ?? v;
    if (Array.isArray(v)) return v.map(marche);
    if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, marche(x)]));
    return v;
  };
  const images: Record<string, string> = {}; // images sous leurs nouveaux identifiants
  for (const [id, v] of Object.entries(c.images)) images[nouveau(id) ?? id] = v;
  return { nom: c.nom, donnees: marche(c.donnees) as Record<string, unknown>, images }; // contenu renommé
}

// Nom du fichier à télécharger : « table-<nom>-<date>.myrpgapp.json ».
export function nomFichierTable(nom: string, now: number): string {
  const s = nomSur(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'table'; // nom sans accents ni symboles
  return `table-${s}-${new Date(now).toISOString().slice(0, 10)}.myrpgapp.json`; // nom final
}
