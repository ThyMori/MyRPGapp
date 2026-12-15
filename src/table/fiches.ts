// Fiches de personnage posées sur la table : version « carte » réduite d'une fiche complète. Logique pure (sans DOM ni stockage).
import { pvMax, ppMax } from '../brp/derive'; // calculs BRP
import { CARACS, type BrpChar } from '../brp/model'; // fiche BRP
import type { Character } from '../characters/model'; // fiche de l'écran Personnages
import { COORD_MAX, MAX_LIGNES_FICHE, MAX_LIGNE_FICHE, MAX_NOM_PIN, nouvelId, type FicheTable, type GenreFiche, type JeuFiche, type ObjetTable } from './model'; // modèle
import { zMax } from './objets'; // empilement

export const FICHE_W = 230; // largeur d'une fiche neuve
export const FICHE_H = 150; // hauteur d'une fiche neuve

// Ce que le panneau des personnages propose : une entrée par fiche.
export interface EntreeFiche {
  jeu: JeuFiche; // d'où vient la fiche
  genre: GenreFiche; // PJ ou PNJ
  persoId: string; // identifiant de la fiche complète
  nom: string; // nom affiché
  sous: string; // petite ligne sous le nom
  lignes: string[]; // résumé posé sur la table
  pnj: boolean; // personnage non joueur (se photocopie)
  copie: boolean; // photocopie : ne vit que sur la table
  copieDe?: string; // identifiant de l'original d'une photocopie
}

// Borne un texte.
const court = (t: string, n: number): string => t.trim().slice(0, n);

// Résumé d'une fiche BRP (mes mots, aucun texte de règle).
export function entreeBrp(c: BrpChar): EntreeFiche {
  const sous = court(c.profession ?? '', 40); // métier
  return {
    jeu: 'brp', genre: c.pnj ? 'pnj' : 'pj', pnj: c.pnj === true, copie: c.copie === true, copieDe: c.copieDe, persoId: c.id, nom: court(c.nom || 'Sans nom', MAX_NOM_PIN), sous: sous || 'BRP', // identité
    lignes: [
      `PV ${c.pvActuels} / ${pvMax(c)} · PP ${c.ppActuels} / ${ppMax(c)}`, // points
      CARACS.map((x) => `${x.court} ${c.caracs[x.id]}`).join(' '), // caractéristiques
    ].map((l) => court(l, MAX_LIGNE_FICHE)),
  };
}

// Résumé d'une fiche de l'écran Personnages.
export function entreeTor(c: Character): EntreeFiche {
  const cv = [c.info.culture, c.info.vocation].map((x) => x.trim()).filter(Boolean).join(' · '); // culture et vocation
  const etats = [c.etats.epuise ? 'Épuisé' : '', c.etats.melancolique ? 'Mélancolique' : '', c.etats.blesse ? 'Blessé' : ''].filter(Boolean).join(', '); // états actifs
  return {
    jeu: 'tor', genre: c.pnj ? 'pnj' : 'pj', pnj: c.pnj === true, copie: c.copie === true, copieDe: c.copieDe, persoId: c.id, nom: court(c.nom || 'Sans nom', MAX_NOM_PIN), sous: court(cv, 40) || 'Fiche', // identité
    lignes: [
      cv, // culture et vocation
      `Endurance ${c.endurance.actuelle} / ${c.endurance.max} · Espoir ${c.espoir.actuelle} / ${c.espoir.max}`, // compteurs
      etats, // états
    ].filter(Boolean).slice(0, MAX_LIGNES_FICHE).map((l) => court(l, MAX_LIGNE_FICHE)),
  };
}

// Toutes les entrées proposées (les fiches BRP puis celles de l'écran Personnages).
export function toutesLesEntrees(brp: BrpChar[], tor: Character[]): EntreeFiche[] {
  return [...tor.map(entreeTor), ...brp.map(entreeBrp)]; // une entrée par fiche
}

// Une fiche neuve centrée sur (cx, cy), posée au-dessus de tout.
export function creerFiche(objets: ObjetTable[], cx: number, cy: number, e: EntreeFiche, id: string = nouvelId()): FicheTable {
  const borne = (n: number): number => Math.round(Math.min(COORD_MAX, Math.max(-COORD_MAX, n))); // reste dans le canevas
  return { id, type: 'fiche', x: borne(cx - FICHE_W / 2), y: borne(cy - FICHE_H / 2), w: FICHE_W, h: FICHE_H, z: zMax(objets) + 1, jeu: e.jeu, genre: e.genre, persoId: e.persoId, nom: e.nom, lignes: e.lignes }; // fiche prête
}

// La fiche déjà posée pour ce personnage (undefined si aucune).
export function ficheDeja(objets: ObjetTable[], jeu: JeuFiche, persoId: string): FicheTable | undefined {
  return objets.find((o): o is FicheTable => o.type === 'fiche' && o.jeu === jeu && o.persoId === persoId); // la première
}

// Remet à jour nom et résumé des fiches posées d'après les entrées actuelles. Rend la MÊME liste si rien n'a changé.
export function actualiserFiches(objets: ObjetTable[], entrees: EntreeFiche[]): ObjetTable[] {
  let change = false; // quelque chose a bougé
  const res = objets.map((o) => {
    if (o.type !== 'fiche') return o; // pas une fiche
    const e = entrees.find((x) => x.jeu === o.jeu && x.persoId === o.persoId); // sa fiche complète
    if (!e) return o; // fiche supprimée : on garde le dernier résumé
    if (e.nom === o.nom && e.lignes.length === o.lignes.length && e.lignes.every((l, i) => l === o.lignes[i])) return o; // identique
    change = true; // à remplacer
    return { ...o, nom: e.nom, lignes: e.lignes }; // résumé à jour
  });
  return change ? res : objets; // même liste si rien
}
