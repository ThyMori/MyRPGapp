// Fiche de personnage BRP (jeu GodHorizon). Types et listes fixes, sans DOM ni stockage.
// Les noms suivent l'usage du jeu de rôle BRP ; aucun texte de règle n'est copié. Les valeurs de base sont écrites de mémoire :
// À VÉRIFIER avec le livre de base (le livre fait foi), chaque base reste modifiable sur la fiche.

import type { Marques } from '../boite/marques'; // PNJ et photocopies

// Les sept caractéristiques.
export type CaracId = 'for' | 'con' | 'tai' | 'dex' | 'int' | 'pou' | 'app';

export const CARACS: { id: CaracId; label: string; court: string }[] = [
  { id: 'for', label: 'Force', court: 'FOR' },
  { id: 'con', label: 'Constitution', court: 'CON' },
  { id: 'tai', label: 'Taille', court: 'TAI' },
  { id: 'dex', label: 'Dextérité', court: 'DEX' },
  { id: 'int', label: 'Intelligence', court: 'INT' },
  { id: 'pou', label: 'Pouvoir', court: 'POU' },
  { id: 'app', label: 'Apparence', court: 'APP' },
]; // dans l'ordre de la fiche

export const CARAC_MIN = 1; // valeur minimale d'une caractéristique
export const CARAC_MAX = 30; // valeur maximale acceptée (au-delà de la norme humaine, pour les créatures)
export const CARAC_DEFAUT = 10; // valeur d'une nouvelle fiche

// Une base de compétence : un nombre fixe, ou un multiple d'une caractéristique.
export type Base = { fixe: number } | { carac: CaracId; mult: number };

// Une compétence prévue par la liste.
export interface CompDef {
  id: string; // identifiant interne
  label: string; // nom affiché
  base: Base; // chance de base
  famille: string; // rubrique de la fiche
}

// Les rubriques, dans l'ordre d'affichage.
export const FAMILLES: string[] = ['Corps', 'Perception', 'Relations', 'Savoirs', 'Techniques', 'Combat'];

// Liste de départ (modifiable : on peut ajouter ses propres compétences).
export const COMPETENCES: CompDef[] = [
  { id: 'escalade', label: 'Escalade', base: { fixe: 40 }, famille: 'Corps' },
  { id: 'esquive', label: 'Esquive', base: { carac: 'dex', mult: 2 }, famille: 'Corps' },
  { id: 'natation', label: 'Natation', base: { fixe: 25 }, famille: 'Corps' },
  { id: 'saut', label: 'Saut', base: { fixe: 25 }, famille: 'Corps' },
  { id: 'lancer', label: 'Lancer', base: { fixe: 25 }, famille: 'Corps' },
  { id: 'equitation', label: 'Équitation', base: { fixe: 5 }, famille: 'Corps' },
  { id: 'conduite', label: 'Conduite', base: { fixe: 20 }, famille: 'Corps' },
  { id: 'ecouter', label: 'Écouter', base: { fixe: 25 }, famille: 'Perception' },
  { id: 'reperer', label: 'Repérer', base: { fixe: 25 }, famille: 'Perception' },
  { id: 'pister', label: 'Pister', base: { fixe: 10 }, famille: 'Perception' },
  { id: 'discretion', label: 'Discrétion', base: { fixe: 10 }, famille: 'Perception' },
  { id: 'cacher', label: 'Se cacher', base: { fixe: 10 }, famille: 'Perception' },
  { id: 'persuasion', label: 'Persuasion', base: { fixe: 15 }, famille: 'Relations' },
  { id: 'baratin', label: 'Baratin', base: { fixe: 5 }, famille: 'Relations' },
  { id: 'marchandage', label: 'Marchandage', base: { fixe: 5 }, famille: 'Relations' },
  { id: 'psychologie', label: 'Psychologie', base: { fixe: 10 }, famille: 'Relations' },
  { id: 'langue', label: 'Langue maternelle', base: { carac: 'int', mult: 5 }, famille: 'Relations' },
  { id: 'soins', label: 'Premiers soins', base: { fixe: 30 }, famille: 'Savoirs' },
  { id: 'medecine', label: 'Médecine', base: { fixe: 5 }, famille: 'Savoirs' },
  { id: 'survie', label: 'Survie', base: { fixe: 15 }, famille: 'Savoirs' },
  { id: 'orientation', label: 'Orientation', base: { fixe: 10 }, famille: 'Savoirs' },
  { id: 'recherche', label: 'Recherche', base: { fixe: 25 }, famille: 'Savoirs' },
  { id: 'nature', label: 'Connaissance de la nature', base: { fixe: 10 }, famille: 'Savoirs' },
  { id: 'histoire', label: 'Histoire', base: { fixe: 5 }, famille: 'Savoirs' },
  { id: 'reparation', label: 'Réparation', base: { fixe: 15 }, famille: 'Techniques' },
  { id: 'mecanique', label: 'Mécanique', base: { fixe: 10 }, famille: 'Techniques' },
  { id: 'electricite', label: 'Électricité', base: { fixe: 10 }, famille: 'Techniques' },
  { id: 'artisanat', label: 'Artisanat', base: { fixe: 5 }, famille: 'Techniques' },
  { id: 'bagarre', label: 'Bagarre', base: { fixe: 25 }, famille: 'Combat' },
  { id: 'melee', label: 'Arme de mêlée', base: { fixe: 25 }, famille: 'Combat' },
  { id: 'arc', label: 'Arc', base: { fixe: 15 }, famille: 'Combat' },
  { id: 'poing', label: 'Arme de poing', base: { fixe: 20 }, famille: 'Combat' },
  { id: 'fusil', label: 'Fusil', base: { fixe: 25 }, famille: 'Combat' },
];

// Ce que la fiche garde pour une compétence.
export interface CompEtat {
  ajout: number; // points ajoutés à la base (expérience, création)
  coche: boolean; // marquée pour la progression à la veillée
}

// Une compétence ajoutée par le joueur.
export interface CompPerso {
  id: string; // identifiant
  label: string; // nom
  base: number; // chance de base (fixe)
  famille: string; // rubrique
  ajout: number; // points ajoutés
  coche: boolean; // marquée pour la progression
}

// Une fiche BRP.
export interface BrpChar extends Marques {
  id: string; // identifiant unique
  nom: string; // nom du personnage
  profession: string; // métier d'avant
  age: string; // âge
  caracs: Record<CaracId, number>; // caractéristiques
  pvActuels: number; // points de vie actuels
  ppActuels: number; // points de pouvoir actuels
  comps: Record<string, CompEtat>; // état des compétences de la liste
  perso: CompPerso[]; // compétences ajoutées
  notes: string; // notes libres
  creeLe: number; // date de création (ms)
}
