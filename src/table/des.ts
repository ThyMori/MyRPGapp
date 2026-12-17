// Dés de la table : types, choix, réglages, tirage, texte du résultat. Pur, sans DOM ni réseau : sérialisable et testé.

// Les types de dés qu'on peut choisir dans la boîte de dialogue (une ligne chacun).
export const TYPES_CHOIX = ['d2', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'] as const;
export type TypeChoix = (typeof TYPES_CHOIX)[number];
// Les types réellement lancés : d6s = D6 « runes » (petite rune sur la face 6), d12a = D12 Anneau (11 = Œil, 12 = rune de Gandalf).
export type TypeDe = TypeChoix | 'd6s' | 'd12a';
export const TYPES_DE: readonly TypeDe[] = ['d2', 'd4', 'd6', 'd6s', 'd8', 'd10', 'd12', 'd12a', 'd20', 'd100'];

export const MAX_DES = 20; // nombre maximal de dés lancés d'un coup

// Nombre de faces de chaque type (le d100 est lu 1 à 100).
export const FACES: Record<TypeDe, number> = { d2: 2, d4: 4, d6: 6, d6s: 6, d8: 8, d10: 10, d12: 12, d12a: 12, d20: 20, d100: 100 };
// Nom court de chaque type.
export const NOM_DE: Record<TypeDe, string> = { d2: 'D2', d4: 'D4', d6: 'D6', d6s: 'D6 runes', d8: 'D8', d10: 'D10', d12: 'D12', d12a: 'D12 Anneau', d20: 'D20', d100: 'D100' };

// Un choix : combien de dés de chaque type.
export type Choix = Partial<Record<TypeChoix, number>>;

// Les réglages des dés (mémorisés avec la table).
export const MATIERES = [
  { id: 'resine', nom: 'Résine', son: 'dur' },
  { id: 'bois', nom: 'Bois', son: 'bois' },
  { id: 'metal', nom: 'Métal', son: 'metal' },
  { id: 'verre', nom: 'Verre', son: 'verre' },
  { id: 'pierre', nom: 'Pierre', son: 'grave' },
  { id: 'os', nom: 'Os', son: 'bois' },
] as const;
export type Matiere = (typeof MATIERES)[number]['id'];
export const COULEURS = [
  { id: 'noir', nom: 'Noir' }, { id: 'blanc', nom: 'Blanc' }, { id: 'rouge', nom: 'Rouge' }, { id: 'bleu', nom: 'Bleu' },
  { id: 'vert', nom: 'Vert' }, { id: 'violet', nom: 'Violet' }, { id: 'or', nom: 'Or' }, { id: 'orange', nom: 'Orange' },
] as const;
export type CouleurDe = (typeof COULEURS)[number]['id'];
// Tailles : multiplicateur de la taille de départ.
export const TAILLES = [
  { id: 'petit', nom: 'Petits', facteur: 0.6 }, { id: 'moyen', nom: 'Moyens', facteur: 1 },
  { id: 'grand', nom: 'Grands', facteur: 1.6 }, { id: 'geant', nom: 'Géants', facteur: 2.4 },
] as const;
export type TailleDe = (typeof TAILLES)[number]['id'];

export interface ReglagesDes {
  matiere: Matiere; // matière des dés
  taille: TailleDe; // taille des dés
  couleur: CouleurDe; // couleur du corps
  anneau: boolean; // D12 ↔ D12 Anneau (L'Anneau Unique)
  runes: boolean; // D6 ↔ D6 runes (petite rune sur la face 6)
}
export interface EtatDes {
  reglages: ReglagesDes; // réglages courants
  dernier: Choix; // dernier choix de dés (ancien réglage, gardé pour les anciennes sauvegardes)
  barreRepliee: boolean; // la barre de dés du bas est repliée
  modif: number; // modificateur fixe du prochain jet (ajouté au total ; la boîte « Modifier » n'y touche plus)
  modifDes: number; // dés en plus ou en moins au prochain jet (+1D, −2D…), boîte « Modifier »
  mode: ModeJet; // avantage / désavantage du prochain jet
}

// Valeurs de départ.
export function reglagesDepart(): ReglagesDes {
  return { matiere: 'resine', taille: 'moyen', couleur: 'noir', anneau: false, runes: false };
}
export function etatDesDepart(): EtatDes {
  return { reglages: reglagesDepart(), dernier: { d20: 1 }, barreRepliee: false, modif: 0, modifDes: 0, mode: 'normal' };
}

// Un identifiant parmi une liste, sinon le repli.
function parmi<T extends string>(liste: readonly { id: T }[], v: unknown, repli: T): T {
  return liste.some((x) => x.id === v) ? (v as T) : repli;
}

// Remet des réglages lus du stockage en ordre.
export function nettoyerReglages(brut: unknown): ReglagesDes {
  const b = reglagesDepart();
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {};
  return {
    matiere: parmi(MATIERES, o.matiere, b.matiere), taille: parmi(TAILLES, o.taille, b.taille), couleur: parmi(COULEURS, o.couleur, b.couleur),
    anneau: o.anneau === true, runes: o.runes === true,
  };
}

// Remet un choix en ordre : types connus, entiers, MAX_DES dés au plus.
export function nettoyerChoix(brut: unknown): Choix {
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {};
  const choix: Choix = {};
  let reste = MAX_DES;
  for (const t of TYPES_CHOIX) {
    const v = Number(o[t]);
    if (!Number.isInteger(v) || v < 1 || reste < 1) continue;
    choix[t] = Math.min(v, reste);
    reste -= choix[t] as number;
  }
  return choix;
}

// Un modificateur lu du stockage : entier entre -MODIF_MAX et MODIF_MAX.
export function modifSur(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(-MODIF_MAX, Math.min(MODIF_MAX, Math.round(v))) : 0;
}

// Remet l'état des dés en ordre.
export function nettoyerEtatDes(brut: unknown): EtatDes {
  const o = typeof brut === 'object' && brut !== null ? (brut as Record<string, unknown>) : {};
  return { reglages: nettoyerReglages(o.reglages), dernier: nettoyerChoix(o.dernier), barreRepliee: o.barreRepliee === true, modif: modifSur(o.modif), modifDes: modifDesSur(o.modifDes), mode: o.mode === 'adv' || o.mode === 'dis' ? o.mode : 'normal' };
}

// Nombre total de dés d'un choix.
export function nombreDeDes(c: Choix): number {
  return TYPES_CHOIX.reduce((n, t) => n + (c[t] ?? 0), 0);
}

// Ajoute ou retire des dés d'un type (jamais plus de MAX_DES au total). Rend un nouveau choix.
export function modifierChoix(c: Choix, t: TypeChoix, delta: number): Choix {
  const actuel = c[t] ?? 0;
  const place = MAX_DES - nombreDeDes(c) + actuel;
  const nouveau = Math.max(0, Math.min(actuel + delta, place));
  const suite: Choix = { ...c };
  if (nouveau === 0) delete suite[t]; else suite[t] = nouveau;
  return suite;
}

// Le type réellement lancé selon les interrupteurs.
export function typeLance(t: TypeChoix, r: ReglagesDes): TypeDe {
  if (t === 'd6' && r.runes) return 'd6s';
  if (t === 'd12' && r.anneau) return 'd12a';
  return t;
}

// Taille d'un dé sur le canevas : un 18e de la largeur visible, fois le facteur de la taille choisie.
export function tailleDe(t: TailleDe, largeurVue: number): number {
  const vue = Number.isFinite(largeurVue) && largeurVue > 0 ? largeurVue : 1000;
  const f = TAILLES.find((x) => x.id === t)?.facteur ?? 1;
  return Math.min(2000, Math.max(8, (vue / 18) * f));
}

// Un dé tiré. D12 Anneau : face 1 à 12 (11 = Œil, 12 = Gandalf) ; valeur = ce qui compte dans le total (Œil 0, Gandalf 12, comme dans les règles de L'Anneau Unique).
export interface DeTire {
  type: TypeDe;
  valeur: number; // valeur numérique (d100 : 1 à 100)
  face: number; // face (= valeur, sauf D12 Anneau)
  ecarte?: boolean; // dé non retenu (avantage / désavantage) : il reste sur la table mais ne compte pas
}

// Valeur comptée d'une face du D12 Anneau.
export function valeurAnneau(face: number): number {
  return face === 11 ? 0 : face; // Œil = 0 ; 12 = Gandalf
}

// Tirage d'un entier de 0 à n-1 avec un générateur de 0 (inclus) à 1 (exclu).
export function entier(n: number, rng: () => number): number {
  return Math.min(n - 1, Math.floor(rng() * n));
}

// Générateur de hasard sûr du navigateur.
export function rngSur(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

// Tire un dé d'un type.
export function tirerUn(t: TypeDe, rng: () => number): DeTire {
  const face = entier(FACES[t], rng) + 1;
  return { type: t, face, valeur: t === 'd12a' ? valeurAnneau(face) : face };
}

// Tire les dés d'un choix (dans l'ordre de TYPES_CHOIX).
export function tirer(c: Choix, r: ReglagesDes, rng: () => number): DeTire[] {
  const des: DeTire[] = [];
  for (const t of TYPES_CHOIX) for (let i = 0; i < (c[t] ?? 0); i++) des.push(tirerUn(typeLance(t, r), rng));
  return des.slice(0, MAX_DES);
}

// Un dé physique à dessiner : le d100 en donne deux (dizaines et unités).
export type Forme = 'd2' | 'd4' | 'd6' | 'd6s' | 'd8' | 'd10' | 'dizaines' | 'unites' | 'd12' | 'd12a' | 'd20';
export interface DePhysique { forme: Forme; face: number; ecarte?: boolean } // face : 1..n ; unités et dizaines : 0..9
export function desPhysiques(des: readonly DeTire[]): DePhysique[] {
  const r: DePhysique[] = [];
  for (const d of des) {
    if (d.type === 'd100') { const v = d.valeur === 100 ? 0 : d.valeur; r.push({ forme: 'dizaines', face: Math.floor(v / 10), ...(d.ecarte ? { ecarte: true } : {}) }, { forme: 'unites', face: v % 10, ...(d.ecarte ? { ecarte: true } : {}) }); }
    else r.push({ forme: d.type, face: d.face, ...(d.ecarte ? { ecarte: true } : {}) });
  }
  return r;
}

// Ce qu'on écrit sur une face : un texte, ou un symbole (Œil, Gandalf, rune du D6).
export type Face = { texte: string } | { glyphe: 'oeil' | 'gandalf' | 'rune' };
export function faceEcrite(p: DePhysique): Face {
  switch (p.forme) {
    case 'dizaines': return { texte: `${p.face}0` };
    case 'unites': return { texte: String(p.face) };
    case 'd10': return { texte: String(p.face % 10) }; // 10 s'écrit 0
    case 'd6s': return p.face === 6 ? { glyphe: 'rune' } : { texte: String(p.face) };
    case 'd12a': return p.face === 11 ? { glyphe: 'oeil' } : p.face === 12 ? { glyphe: 'gandalf' } : { texte: String(p.face) };
    default: return { texte: String(p.face) };
  }
}

// Une face au hasard pour un dé physique (pour faire défiler pendant le roulement).
export function faceAuHasard(forme: Forme, rng: () => number): number {
  if (forme === 'unites' || forme === 'dizaines') return entier(10, rng);
  const n = forme === 'd6s' ? 6 : forme === 'd12a' ? 12 : Number(forme.slice(1));
  return entier(n, rng) + 1;
}

// Texte d'une valeur de dé.
export function texteValeur(d: DeTire): string {
  if (d.type === 'd12a' && d.face === 11) return 'Œil';
  if (d.type === 'd12a' && d.face === 12) return 'Gandalf';
  if (d.type === 'd6s' && d.face === 6) return '6 (rune)';
  return String(d.valeur);
}

// Mode d'un jet : normal, avantage (le meilleur de deux dés) ou désavantage (le moins bon).
export type ModeJet = 'normal' | 'adv' | 'dis';
export const MODIF_MAX = 999; // le modificateur reste entre -999 et 999

export const MODIF_DES_MAX = 10; // la boîte « Modifier » ajoute ou retire 10 dés au plus
// Un modificateur de dés lu du stockage : entier entre -MODIF_DES_MAX et MODIF_DES_MAX.
export function modifDesSur(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(-MODIF_DES_MAX, Math.min(MODIF_DES_MAX, Math.round(v))) : 0;
}
// Texte d'un modificateur de dés : « +1D », « −2D », ou « 0 ».
export function texteModifDes(m: number): string {
  return m === 0 ? '0' : `${m > 0 ? '+' : '−'}${Math.abs(m)}D`;
}

// Texte d'un modificateur : « +2 », « −5 », ou « 0 ».
export function texteModif(m: number): string {
  return m > 0 ? `+${m}` : m < 0 ? `−${-m}` : '0';
}

// Résumé d'un jet.
export interface Resume {
  lignes: string[]; // une ligne par type (« 3 D6 : 4 + 2 + 5 = 11 »), puis le mode et le modificateur
  total: number; // somme des dés retenus + modificateur
}
export function resumer(des: readonly DeTire[], modif = 0, mode: ModeJet = 'normal'): Resume {
  const lignes: string[] = [];
  if (mode !== 'normal') lignes.push(mode === 'adv' ? 'Avantage : le meilleur de chaque paire' : 'Désavantage : le moins bon de chaque paire');
  for (const t of TYPES_DE) {
    const g = des.filter((d) => d.type === t);
    if (g.length === 0) continue;
    const gardes = g.filter((d) => !d.ecarte), ecartes = g.filter((d) => d.ecarte);
    const somme = gardes.reduce((n, d) => n + d.valeur, 0);
    const reste = ecartes.length > 0 ? ` (écarté${ecartes.length > 1 ? 's' : ''} : ${ecartes.map(texteValeur).join(', ')})` : '';
    lignes.push(`${gardes.length > 1 ? `${gardes.length} ` : ''}${NOM_DE[t]} : ${gardes.map(texteValeur).join(' + ')}${gardes.length > 1 ? ` = ${somme}` : ''}${reste}`);
  }
  if (modif !== 0) lignes.push(`Modificateur : ${texteModif(modif)}`);
  return { lignes, total: des.filter((d) => !d.ecarte).reduce((n, d) => n + d.valeur, 0) + modif };
}

// Les dés de la barre, dans l'ordre d'affichage (comme dans Fantasy Grounds : du plus grand au plus petit, le D100 à la fin, le D2 au bout).
export const BARRE_DES: readonly TypeChoix[] = ['d20', 'd12', 'd10', 'd8', 'd6', 'd4', 'd100', 'd2'];
// Multiplicateurs du menu radial d'un dé de la barre (clic droit ou appui long).
export const MULTIPLICATEURS: readonly number[] = [2, 3, 4, 5, 10, 15, 20];

// Le choix « n dés du même type » (jamais plus de MAX_DES).
export function choixMultiple(t: TypeChoix, n: number): Choix {
  const k = Math.max(1, Math.min(MAX_DES, Math.floor(Number.isFinite(n) ? n : 1)));
  return { [t]: k };
}
