// Règles de combat de L'Anneau Unique mises en fonctions : manœuvres par position, dégâts spéciaux, Coup perforant, Gravité des Blessures. Pur, sans DOM, testé.
// Seuls des intitulés et des valeurs de jeu, reformulés : aucun texte du livre n'est recopié (dépôt public).
import type { Position } from './combat';

// ---------- Manœuvres de combat (une par position) ----------
export interface Manoeuvre { id: string; nom: string; position: Position; competences: string[]; resume: string }
export const MANOEUVRES: Record<Position, Manoeuvre> = {
  avancee: { id: 'intimider', nom: 'Intimider l\'adversaire', position: 'avancee', competences: ['presence'], resume: 'Présence. Réussite : les adversaires de Puissance 1 sont Épuisés jusqu\'à la fin du round ; avec 1 rune aussi ceux de Puissance 2 ; avec 2 runes ou plus, tous.' },
  exposee: { id: 'rallier', nom: 'Rallier ses camarades', position: 'exposee', competences: ['inspiration'], resume: 'Inspiration (un seul Héros par round). Réussite : les Héros en position avancée gagnent 1d à leurs attaques au round suivant ; avec 1 rune aussi ceux en position exposée ; avec 2 runes, tous ceux en mêlée.' },
  defensive: { id: 'proteger', nom: 'Protéger un compagnon', position: 'defensive', competences: ['athletisme'], resume: 'Athlétisme, un compagnon en mêlée. Réussite : la prochaine attaque qui le vise perd 1d, plus 1d par rune.' },
  arriere: { id: 'mettre-en-joue', nom: 'Mettre en joue', position: 'arriere', competences: ['inspection'], resume: 'Inspection. Réussite : la prochaine attaque à distance gagne 1d, plus 1d par rune.' },
  escarmouche: { id: 'gagner-terrain', nom: 'Gagner du terrain', position: 'escarmouche', competences: ['athletisme', 'inspection'], resume: 'Arpenteur. Athlétisme ou Inspection. Réussite : la prochaine attaque à distance gagne 1d, plus 1d par rune (ces dés peuvent servir à un jet pour fuir).' },
};

// Combien d'adversaires une intimidation touche, selon la Puissance maximale affectée (runes : 0, 1, 2 ou plus ; null = tous).
export const puissanceIntimidee = (runes: number): number | null => (runes >= 2 ? null : runes + 1);
// Les Héros que rallie une réussite : positions concernées selon les runes.
export function positionsRalliees(runes: number): Position[] { return runes >= 2 ? ['avancee', 'exposee', 'defensive'] : runes === 1 ? ['avancee', 'exposee'] : ['avancee']; }
// Dés de manœuvre : 1 + 1 par rune.
export const desManoeuvre = (runes: number): number => 1 + Math.max(0, runes);

// ---------- Dégâts ----------
// Dégâts spéciaux qu'on peut payer d'un symbole de Réussite (rune) lors d'une attaque réussie.
export interface DegatSpecial { id: 'puissant' | 'perforation' | 'repositionnement' | 'bouclier'; nom: string; resume: string }
export const DEGATS_SPECIAUX: DegatSpecial[] = [
  { id: 'puissant', nom: 'Coup puissant', resume: 'Toute arme : perte d\'Endurance en plus, égale au CORPS de l\'attaquant (+1 à deux mains).' },
  { id: 'perforation', nom: 'Perforation', resume: 'Arc, épée, lance : +1 (épée), +2 (arc) ou +3 (lance) au dé du Destin, maximum 10 : peut déclencher un Coup perforant.' },
  { id: 'repositionnement', nom: 'Repositionnement', resume: 'Arme de mêlée : Parade +1 (hache, arme improvisée), +2 (épée) ou +3 (lance) pour le round.' },
  { id: 'bouclier', nom: 'Coup de bouclier', resume: 'Bouclier : si ton CORPS dépasse le niveau d\'Attribut de la cible, elle perd 1d pour le round.' },
];
// Symboles de Réussite disponibles d'après le niveau du jet.
export const symbolesReussite = (niveau: 'echec' | 'reussite' | 'grande' | 'extraordinaire'): number => (niveau === 'extraordinaire' ? 2 : niveau === 'grande' ? 1 : 0);

// Bonus de Perforation au dé du Destin selon la compétence de l'arme.
export const bonusPerforation = (competence: string): number => (competence === 'epees' ? 1 : competence === 'arcs' ? 2 : competence === 'lances' ? 3 : 0);

// Perte d'Endurance : dégâts de l'arme, plus le CORPS par Coup puissant ; réduite de moitié (arrondi au supérieur) si la cible cède du terrain.
export function perteEndurance(degats: number, corps: number, coupsPuissants: number, cede: boolean): number {
  const base = Math.max(0, degats) + Math.max(0, coupsPuissants) * Math.max(0, corps);
  return cede ? Math.ceil(base / 2) : base;
}

// Le dé du Destin (face 1 à 12 : 11 = Œil, 12 = Gandalf) déclenche-t-il un Coup perforant ? 10 ou Gandalf, après Perforation éventuelle (jamais au-delà de 10, l'Œil et Gandalf ne se modifient pas).
export function coupPerforant(face: number | null, perforations = 0, bonus = 0): boolean {
  if (face === null) return false;
  if (face === 12) return true;
  if (face === 11) return false;
  return Math.min(10, face + Math.max(0, perforations) * Math.max(0, bonus)) >= 10;
}

// ---------- Blessures ----------
export type Gravite = { genre: 'legere' } | { genre: 'severe'; jours: number } | { genre: 'fatale' };
// Gravité d'une Blessure d'après le dé du Destin : Gandalf = légère, 1 à 10 = sévère (le chiffre donne les jours), Œil = fatale.
export function gravite(face: number): Gravite {
  if (face === 12) return { genre: 'legere' };
  if (face === 11) return { genre: 'fatale' };
  return { genre: 'severe', jours: Math.min(10, Math.max(1, Math.round(face))) };
}
export const texteGravite = (g: Gravite): string => (g.genre === 'legere' ? 'Blessure légère (quelques heures)' : g.genre === 'fatale' ? 'Blessure fatale : inconscient, Endurance à 0, à l\'agonie' : `Blessure sévère : ${g.jours} jour${g.jours > 1 ? 's' : ''} pour guérir`);

// Nombre de dés de Protection d'une armure ou d'un casque écrit sur une fiche (« 3d », « 2 », « +1d »…).
export const desProtection = (texte: string): number => { const m = /\d+/.exec(texte); return m ? Math.min(12, Number(m[0])) : 0; };
// Un nombre lu dans un texte de fiche (« 14 », « 16/18 » → 16), ou null.
export const nombreDans = (texte: string): number | null => { const m = /\d+/.exec(texte); return m ? Number(m[0]) : null; };

// Rappels des règles (le panneau « Règles »).
export const RAPPELS: { titre: string; lignes: string[] }[] = [
  { titre: 'Un round', lignes: ['Position : chaque Héros choisit la sienne (les adversaires n\'en ont pas).', 'Engagement : chacun en mêlée est associé à un adversaire (3 humains au plus).', 'Résolution : les Héros agissent par position (avancée, exposée, défensive, arrière), puis les adversaires ; une action principale et une secondaire chacun.'] },
  { titre: 'Attaque', lignes: ['Héros : jet de la compétence de l\'arme contre le SR de CORPS, plus la Parade de la cible.', 'Adversaire : jet contre la Parade du Héros visé.', 'Réussite : perte d\'Endurance égale aux dégâts de l\'arme ; un Héros dont l\'Endurance passe sous sa Charge est Épuisé, à 0 il est inconscient ; un adversaire à 0 est éliminé.', 'Céder du terrain (une fois par round, Héros) : moitié de la perte, arrondie au supérieur, mais l\'action principale suivante sert à se remettre en position.'] },
  { titre: 'Dégâts spéciaux (1 rune chacun)', lignes: DEGATS_SPECIAUX.map((d) => `${d.nom} : ${d.resume}`) },
  { titre: 'Coup perforant', lignes: ['Déclenché par un 10 ou un Gandalf au dé du Destin de l\'attaque.', 'La victime lance un dé du Destin et autant de dés de Maîtrise que la Protection de son armure (casque compris) ; le seuil est la valeur de Blessure de l\'arme.', 'Échec : une Blessure.'] },
  { titre: 'Blessures', lignes: ['Héros : première Blessure = case Blessé cochée et dé du Destin (Gandalf : légère ; 1 à 10 : sévère, le chiffre donne les jours ; Œil : fatale).', 'Seconde Blessure : Endurance à 0, inconscient, à l\'agonie (Soins réussis dans l\'heure, sinon mort).', 'Adversaire : meurt à sa Puissance en Blessures (la plupart : une seule).'] },
  { titre: 'Manœuvres', lignes: Object.values(MANOEUVRES).map((m) => `${m.nom} (${m.position === 'avancee' ? 'avancée' : m.position === 'exposee' ? 'exposée' : m.position === 'defensive' ? 'défensive' : m.position === 'arriere' ? 'arrière' : 'escarmouche'}) : ${m.resume}`) },
  { titre: 'Fuir', lignes: ['Se mettre en position arrière puis partir à son tour : aucun jet.', 'Ou rester en position défensive et attaquer normalement : une réussite n\'inflige aucun dégât mais permet de quitter le combat ; un échec laisse engagé.', 'Escarmouche (Arpenteur) : attaque pour fuir sans le −1d.'] },
  { titre: 'Complications et avantages', lignes: ['Le Gardien (ou toi, en solo) peut accorder ±1d ou ±2d selon le terrain, la météo, l\'obscurité ; un test d\'Art de la guerre peut les obtenir ou les retirer.'] },
];
