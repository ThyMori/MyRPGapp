// Rôles de voyage proposés dans la fiche Voyage (résumés reformulés, aucun texte du livre recopié). La saisie libre reste toujours possible.
import type { Choix } from './anneauChoix'; // nom + rappel de règle

// Règles de base de L'Anneau Unique, 2e édition : quatre rôles, chacun lié à une compétence.
export const ROLES_BASE: Choix[] = [
  { nom: 'Guide', aide: 'Règles de base. Mène la Compagnie et choisit la route. Compétence : Voyage.' },
  { nom: 'Éclaireur', aide: 'Règles de base. Prend de l’avance pour trouver le chemin et choisir le camp. Compétence : Exploration.' },
  { nom: 'Chasseur', aide: 'Règles de base. Rapporte du gibier pour nourrir la Compagnie. Compétence : Chasse.' },
  { nom: 'Guetteur', aide: 'Règles de base. Veille et repère les dangers avant qu’ils n’arrivent. Compétence : Vigilance.' },
];

// Mode Arpenteur (héros solitaire) : le héros voyage seul et tient lui-même les rôles.
// ⚠ À vérifier avec le PDF du mode Arpenteur (non disponible pour cette version) : le texte est volontairement général.
export const ROLES_ARPENTEUR: Choix[] = [
  { nom: 'Tous les rôles (Arpenteur)', aide: 'Mode Arpenteur : seul en voyage, le héros tient tous les rôles (Guide, Éclaireur, Chasseur, Guetteur). Un héros Arpenteur est Inspiré en voyage. À vérifier avec le PDF du mode.' },
];

export const ROLES: Choix[] = [...ROLES_BASE, ...ROLES_ARPENTEUR]; // tous les choix, dans l'ordre du menu
