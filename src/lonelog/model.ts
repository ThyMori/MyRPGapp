// Modèle du module Lonelog : les types de ligne (un par notation du Lonelog), le carnet et ses lignes.
// Notation Lonelog © Roberto Bisceglie (CC BY-SA 4.0, traduction française d'Eilir Mistwind) : ici on n'en copie pas le texte, on implémente la notation.

// Les familles de lignes (regroupées dans la liste déroulante de la marge, et colorées).
export type Groupe = 'structure' | 'jeu' | 'suivi' | 'progression' | 'hasard' | 'recit' | 'meta';

// Les types de ligne.
export type LigneType =
  | 'session' | 'scene' | 'flashback' | 'montage' | 'parallele' // structure
  | 'action' | 'question' | 'jet' | 'resultat' | 'consequence' // les cinq symboles de base
  | 'pnj' | 'lieu' | 'evenement' | 'intrigue' | 'pj' | 'reference' // éléments persistants
  | 'horloge' | 'piste' | 'compteur' // progression
  | 'table' | 'generateur' // hasard
  | 'prose' | 'dialogue' | 'bloc' // récit
  | 'meta'; // notes hors fiction

// Description d'un type de ligne.
export interface TypeDef {
  id: LigneType; // identifiant
  groupe: Groupe; // famille
  libelle: string; // texte de la liste déroulante
  avant: string; // ce qui s'écrit avant le texte (« @ », « [N: »…)
  apres: string; // ce qui s'écrit après (« ] » pour une balise, « ) » pour une note)
  indice: string; // texte grisé d'un champ vide
  aide: string; // une phrase pour expliquer le type
  balise: boolean; // la ligne est une balise entre crochets
  multi: boolean; // Entrée fait un saut de ligne (au lieu de créer une nouvelle ligne)
}

// Tous les types, dans l'ordre de la liste déroulante.
export const TYPES: TypeDef[] = [
  { id: 'session', groupe: 'structure', libelle: 'Session', avant: '', apres: '', indice: 'Résumé de la session', aide: "Marque le début d'une séance de jeu : date, durée, résumé, objectifs.", balise: false, multi: false },
  { id: 'scene', groupe: 'structure', libelle: 'S# Scène', avant: '', apres: '', indice: 'Lieu, heure', aide: "Début d'une scène : un numéro et son contexte (lieu, moment).", balise: false, multi: false },
  { id: 'flashback', groupe: 'structure', libelle: 'S#a Flashback', avant: '', apres: '', indice: 'Flashback : lieu, il y a longtemps', aide: 'Retour en arrière : le numéro de la scène présente suivi d’une lettre.', balise: false, multi: false },
  { id: 'montage', groupe: 'structure', libelle: 'S#.# Montage', avant: '', apres: '', indice: 'Jour 3 : le col', aide: 'Plusieurs vignettes rapides ou un voyage : numéro décimal.', balise: false, multi: false },
  { id: 'parallele', groupe: 'structure', libelle: 'T#-S# Fil parallèle', avant: '', apres: '', indice: 'Pendant ce temps, en ville', aide: 'Scène d’une intrigue menée en parallèle : numéro du fil puis de la scène.', balise: false, multi: false },
  { id: 'action', groupe: 'jeu', libelle: '@ Action', avant: '@ ', apres: '', indice: 'Ce que tu tentes de faire', aide: 'Une action du joueur, résolue par la mécanique.', balise: false, multi: false },
  { id: 'question', groupe: 'jeu', libelle: '? Question', avant: '? ', apres: '', indice: 'Ta question à l’oracle', aide: 'Une question posée au monde (oracle).', balise: false, multi: false },
  { id: 'jet', groupe: 'jeu', libelle: 'd: Jet', avant: 'd: ', apres: '', indice: 'Compétence d100=42 vs 55 -> Succès', aide: 'Un jet de mécanique : ce qui est lancé, la cible, puis -> le résultat.', balise: false, multi: false },
  { id: 'resultat', groupe: 'jeu', libelle: '-> Résultat', avant: '-> ', apres: '', indice: 'Oui, mais… (d6=4)', aide: 'La réponse de l’oracle ou le verdict d’un jet.', balise: false, multi: false },
  { id: 'consequence', groupe: 'jeu', libelle: '=> Conséquence', avant: '=> ', apres: '', indice: 'Ce qui se passe dans l’histoire', aide: 'Ce qui découle du jet ou de la réponse, dans la fiction.', balise: false, multi: false },
  { id: 'pnj', groupe: 'suivi', libelle: '[N:] PNJ', avant: '[N:', apres: ']', indice: 'Jonah|amical|blessé', aide: 'Un personnage non joueur suivi : nom puis balises séparées par |.', balise: true, multi: false },
  { id: 'lieu', groupe: 'suivi', libelle: '[L:] Lieu', avant: '[L:', apres: ']', indice: 'Phare|en ruine|orageux', aide: 'Un lieu suivi : nom puis balises.', balise: true, multi: false },
  { id: 'evenement', groupe: 'suivi', libelle: '[E:] Événement', avant: '[E:', apres: ']', indice: 'ComplotCultiste 2/6', aide: 'Un événement ou une horloge d’intrigue : nom et progression X/Y.', balise: true, multi: false },
  { id: 'intrigue', groupe: 'suivi', libelle: '[Fil:] Fil conducteur', avant: '[Fil:', apres: ']', indice: 'Retrouver la sœur|Ouvert', aide: 'Une question ou un objectif de l’histoire : nom puis état (Ouvert, Fermé, Abandonné…).', balise: true, multi: false },
  { id: 'pj', groupe: 'suivi', libelle: '[PJ:] Personnage', avant: '[PJ:', apres: ']', indice: 'Alex|PV 8|Stress 0', aide: 'Ton personnage : nom puis ses valeurs (PV+3 ou PV-2 pour un changement).', balise: true, multi: false },
  { id: 'reference', groupe: 'suivi', libelle: '[#] Rappel', avant: '[#', apres: ']', indice: 'N:Jonah', aide: 'Renvoie à un élément déjà présenté plus haut, sans répéter ses balises.', balise: true, multi: false },
  { id: 'horloge', groupe: 'progression', libelle: '[Horloge:]', avant: '[Horloge:', apres: ']', indice: 'Méfiance 3/6', aide: 'Une menace qui se remplit : quand elle est pleine, ça tourne mal.', balise: true, multi: false },
  { id: 'piste', groupe: 'progression', libelle: '[Piste:]', avant: '[Piste:', apres: ']', indice: 'Évasion 3/8', aide: 'Un progrès qui se remplit : quand elle est pleine, tu réussis.', balise: true, multi: false },
  { id: 'compteur', groupe: 'progression', libelle: '[Compteur:]', avant: '[Compteur:', apres: ']', indice: 'Aube 3', aide: 'Un compte à rebours : à zéro, le temps est écoulé.', balise: true, multi: false },
  { id: 'table', groupe: 'hasard', libelle: 'tbl: Table', avant: 'tbl: ', apres: '', indice: 'Rencontre d100=42 -> Une épée brisée', aide: 'Un tirage dans une table (Entrée ajoute une ligne : pour définir la table).', balise: false, multi: true },
  { id: 'generateur', groupe: 'hasard', libelle: 'gen: Générateur', avant: 'gen: ', apres: '', indice: 'PNJ -> Marchand / Secret', aide: 'Un générateur à plusieurs axes (une ligne par axe).', balise: false, multi: true },
  { id: 'prose', groupe: 'recit', libelle: 'Narration', avant: '', apres: '', indice: 'Texte libre', aide: 'De la prose, sans symbole.', balise: false, multi: false },
  { id: 'dialogue', groupe: 'recit', libelle: 'Dialogue', avant: '', apres: '', indice: 'N (Garde) : "Qui est là ?"', aide: 'Une réplique : N (nom) : « … » pour un PNJ, PJ : « … » pour toi.', balise: false, multi: false },
  { id: 'bloc', groupe: 'recit', libelle: '--- Bloc narratif', avant: '', apres: '', indice: 'Document trouvé, longue description…', aide: 'Un long passage de fiction (lettre, journal), entre deux traits.', balise: false, multi: true },
  { id: 'meta', groupe: 'meta', libelle: '( ) Note méta', avant: '(', apres: ')', indice: 'note : …', aide: 'Un aparté hors fiction : note, réflexion, rappel, règle maison.', balise: false, multi: false },
];

// Retrouve la description d'un type.
export function typeDef(id: LigneType): TypeDef {
  return TYPES.find((t) => t.id === id) ?? TYPES.find((t) => t.id === 'prose')!; // repli : narration
}

// Libellé de chaque famille (titre des groupes de la liste déroulante).
export const GROUPES: { id: Groupe; libelle: string }[] = [
  { id: 'structure', libelle: 'Structure' },
  { id: 'jeu', libelle: 'Jeu' },
  { id: 'suivi', libelle: 'Suivi' },
  { id: 'progression', libelle: 'Progression' },
  { id: 'hasard', libelle: 'Hasard' },
  { id: 'recit', libelle: 'Récit' },
  { id: 'meta', libelle: 'Méta' },
];

// Ce type s'écrit-il sur une ligne d'en-tête (session, scène…) ?
export function estScene(t: LigneType): boolean {
  return t === 'scene' || t === 'flashback' || t === 'montage' || t === 'parallele'; // les quatre formes de scène
}

// Une ligne du carnet.
export interface Ligne {
  id: string; // identifiant unique
  type: LigneType; // type
  texte: string; // contenu (hors symbole)
  etiq: string; // numéro de scène (« S3 », « S3a »…) ou de session (« 2 ») ; vide pour les autres types
  date?: string; // session : date
  duree?: string; // session : durée
  objectifs?: string; // session : objectifs
}

// Les champs de la fiche du carnet (l'en-tête de campagne du Lonelog).
export const CHAMPS_META = ['regles', 'genre', 'joueur', 'pjs', 'debut', 'outils', 'themes', 'ton', 'cadre', 'inspiration', 'securite', 'notes'] as const;
export type ChampMeta = (typeof CHAMPS_META)[number];
export type Meta = Record<ChampMeta, string>;

// Libellé affiché de chaque champ, clé YAML et libellé de l'en-tête analogique.
export const META_DEF: Record<ChampMeta, { libelle: string; yaml: string; analogique: string; multi: boolean }> = {
  regles: { libelle: 'Règles', yaml: 'ruleset', analogique: 'Règles', multi: false },
  genre: { libelle: 'Genre', yaml: 'genre', analogique: 'Genre', multi: false },
  joueur: { libelle: 'Joueur', yaml: 'player', analogique: 'Joueur', multi: false },
  pjs: { libelle: 'Personnages joueurs', yaml: 'pcs', analogique: 'PJs', multi: false },
  debut: { libelle: 'Date de début', yaml: 'start_date', analogique: 'Date de début', multi: false },
  outils: { libelle: 'Outils (oracles, tables)', yaml: 'tools', analogique: 'Outils', multi: false },
  themes: { libelle: 'Thèmes', yaml: 'themes', analogique: 'Thèmes', multi: false },
  ton: { libelle: 'Ton', yaml: 'tone', analogique: 'Ton', multi: false },
  cadre: { libelle: 'Cadre (lieux, monde)', yaml: 'setting', analogique: 'Cadre', multi: false },
  inspiration: { libelle: 'Inspiration', yaml: 'inspiration', analogique: 'Inspiration', multi: false },
  securite: { libelle: 'Outils de sécurité', yaml: 'safety', analogique: 'Outils de sécurité', multi: false },
  notes: { libelle: 'Notes', yaml: 'notes', analogique: 'Notes', multi: true },
};

// Un carnet : une histoire.
export interface Carnet {
  id: string; // identifiant unique
  titre: string; // titre de l'histoire
  meta: Meta; // fiche de campagne
  lignes: Ligne[]; // le texte, ligne par ligne
  creeLe: number; // date de création (ms)
  modifieLe: number; // dernière modification (ms)
}

// Une fiche de campagne vide.
export function metaVide(): Meta {
  return Object.fromEntries(CHAMPS_META.map((c) => [c, ''])) as Meta; // tous les champs vides
}

// Identifiant aléatoire.
export function nouvelId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto; // outil de hasard du navigateur
  if (c?.randomUUID) return c.randomUUID(); // identifiant sûr
  return `id${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; // repli
}

// Une ligne neuve.
export function nouvelleLigne(type: LigneType, texte = '', etiq = ''): Ligne {
  return { id: nouvelId(), type, texte, etiq }; // ligne
}

// Date du jour au format AAAA-MM-JJ (heure locale).
export function aujourdhui(maintenant: Date = new Date()): string {
  const m = String(maintenant.getMonth() + 1).padStart(2, '0'); // mois sur deux chiffres
  const j = String(maintenant.getDate()).padStart(2, '0'); // jour sur deux chiffres
  return `${maintenant.getFullYear()}-${m}-${j}`; // date
}
