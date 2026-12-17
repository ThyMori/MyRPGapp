// Rôles de voyage proposés dans la fiche Voyage (résumés reformulés, aucun texte du livre recopié). La saisie libre reste toujours possible.
import type { Choix } from './anneauChoix'; // nom + rappel de règle

// Règles de base de L'Anneau Unique, 2e édition : quatre rôles, chacun lié à une compétence.
export const ROLES_BASE: Choix[] = [
  { nom: 'Guide', aide: 'Règles de base. Mène la Compagnie et choisit la route. Compétence : Voyage.' },
  { nom: 'Éclaireur', aide: 'Règles de base. Prend de l’avance pour trouver le chemin et choisir le camp. Compétence : Exploration.' },
  { nom: 'Chasseur', aide: 'Règles de base. Rapporte du gibier pour nourrir la Compagnie. Compétence : Chasse.' },
  { nom: 'Guetteur', aide: 'Règles de base. Veille et repère les dangers avant qu’ils n’arrivent. Compétence : Vigilance.' },
];

// Mode Arpenteur (d'après le PDF du mode, résumé reformulé) : en solo, aucun rôle de voyage n'est assigné ; le héros s'occupe de tous les aspects de l'expédition
// et les Événements de voyage sont liés directement à des compétences. À deux en coopératif, on ne choisit pas de rôle non plus : chacun décrit l'aspect du voyage qui l'occupe.
export const ROLES_ARPENTEUR: Choix[] = [
  { nom: 'Aucun rôle (Arpenteur)', aide: 'Mode Arpenteur : pas de rôle de voyage. Le héros gère tous les aspects de l’expédition ; les Événements de voyage dépendent directement de compétences. À deux, en coopératif : pas de rôle non plus, chacun écrit l’aspect du voyage dont il s’occupe (saisie libre). À trois ou quatre : rôles habituels.' },
];

export const ROLES: Choix[] = [...ROLES_BASE, ...ROLES_ARPENTEUR]; // tous les choix, dans l'ordre du menu
