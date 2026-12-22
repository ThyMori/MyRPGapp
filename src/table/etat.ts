// État de la table : tout ce qui se sauvegarde (fond, vue, volet). Pur, sans DOM : séparé de l'affichage pour une future synchro multi-joueurs.
import { nettoyerCombat, type Combat } from './combat'; // combat
import { borner, vueDepart, type Vue } from './vue'; // la vue (déplacement, zoom)
import { nettoyerObjets, type ObjetCarte } from './objets'; // cartes posées
import { nettoyerFiches, type ObjetFiche } from './fiches'; // fiches posées
import { nettoyerAdversairesPoses, type ObjetAdversaire } from './adversaires'; // adversaires posés
import { nettoyerVoyagesPoses, type ObjetVoyage } from './voyages'; // voyages posés
import { nettoyerFeuilles, type ObjetFeuille } from './feuilles'; // feuilles de brouillon
import { nettoyerOraclesPoses, type ObjetOracle } from './oraclesPoses'; // feuilles d'oracle posées
import { nettoyerJetons, type ObjetJeton } from './jetons'; // jetons de personnages
import { etatDesDepart, nettoyerEtatDes, type EtatDes } from './des'; // réglages des dés
import { nettoyerJets, type ObjetJet } from './jets'; // jets de dés posés
import { etatJoueurDepart, nettoyerEtatJoueur, type EtatEcranJoueur } from './ecranJoueur'; // écran joueur
import { etatChatDepart, nettoyerChat, type EtatChat } from './chat'; // chat de la table

// Un fond de table : « uni » (couleur pleine avec quadrillage) ou une texture (image CC0 dans public/table/).
export interface Fond {
  id: string; // identifiant gardé dans l'état
  nom: string; // nom affiché
  fichier: string; // image dans public/table/ ('' = couleur pleine)
}

// Les fonds proposés (le premier est celui de départ).
export const FONDS: readonly Fond[] = [
  { id: 'uni', nom: 'Uni avec quadrillage', fichier: '' },
  { id: 'bois', nom: 'Bois sombre', fichier: 'bois.jpg' },
  { id: 'bois-clair', nom: 'Bois clair', fichier: 'bois-clair.jpg' },
  { id: 'tapis-vert', nom: 'Tapis vert', fichier: 'tapis-vert.jpg' },
  { id: 'tapis-bleu', nom: 'Tapis bleu', fichier: 'tapis-bleu.jpg' },
  { id: 'parchemin', nom: 'Parchemin', fichier: 'parchemin.jpg' },
  { id: 'cuir', nom: 'Cuir', fichier: 'cuir.jpg' },
  { id: 'ardoise', nom: 'Ardoise', fichier: 'ardoise.jpg' },
];

export const FOND_COTE = 512; // côté de l'image de texture, en pixels à zoom 100 %
export const COULEUR_DEPART = '#2b2f36'; // gris ardoise : couleur de la table unie au départ
export const VERSION_ETAT = 1; // à monter si la forme de l'état change

// L'état complet de la table.
export interface EtatTable {
  version: number; // version du format
  fond: string; // id du fond
  couleur: string; // couleur du fond uni, « #rrggbb »
  vue: Vue; // position et zoom
  volet: boolean; // volet de gauche ouvert ?
  objets: ObjetCarte[]; // cartes posées sur la table
  fiches: ObjetFiche[]; // fiches de personnages posées sur la table
  voyages: ObjetVoyage[]; // fiches Voyage posées sur la table
  adversaires: ObjetAdversaire[]; // adversaires / PNJ posés sur la table (photocopies)
  feuilles: ObjetFeuille[]; // feuilles de brouillon posées sur la table
  jetons: ObjetJeton[]; // jetons de personnages posés sur la table
  jets: ObjetJet[]; // jets de dés restés sur la table
  oracles: ObjetOracle[]; // feuilles d'oracle posées sur la table
  des: EtatDes; // réglages et dernier choix de dés
  chat: EtatChat; // historique et réglages du chat
  combat: Combat | null; // combat en cours (null : aucun)
  joueur: EtatEcranJoueur; // écran joueur : PJ autorisés
}

// L'état d'une table neuve.
export function etatDepart(): EtatTable {
  return { version: VERSION_ETAT, fond: 'uni', couleur: COULEUR_DEPART, vue: vueDepart(), volet: true, objets: [], fiches: [], voyages: [], adversaires: [], feuilles: [], jetons: [], jets: [], oracles: [], des: etatDesDepart(), chat: etatChatDepart(), combat: null, joueur: etatJoueurDepart() }; // départ
}

// Un identifiant de fond sûr (inconnu : « uni »).
export function fondSur(id: unknown): string {
  return typeof id === 'string' && FONDS.some((f) => f.id === id) ? id : 'uni'; // connu ou repli
}

// Le fond d'un identifiant.
export function fondDe(id: unknown): Fond {
  return FONDS.find((f) => f.id === fondSur(id)) ?? FONDS[0]; // trouvé
}

// Une couleur « #rrggbb » sûre (sinon la couleur de départ).
export function couleurSure(c: unknown): string {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : COULEUR_DEPART; // forme stricte
}

// Taille d'une tuile de texture à l'écran : elle suit le zoom, dans des limites raisonnables.
export function tailleFond(zoom: number): number {
  return FOND_COTE * (Number.isFinite(zoom) && zoom > 0 ? zoom : 1); // pixels : strictement proportionnelle au zoom (ni arrondi ni plafond, sinon la texture glisse par rapport aux objets)
}

// Décalage du motif (pixels) pour que la texture reste collée au canevas : le décalage de la vue ramené dans [0, taille[ (petits nombres, donc précis même très loin de l'origine).
export function decalageFond(decalage: number, taille: number): number {
  if (!Number.isFinite(decalage) || !(taille > 0)) return 0; // valeur absurde : pas de décalage
  return ((decalage % taille) + taille) % taille; // modulo toujours positif
}

// Nettoie un état lu du stockage (ou d'un futur fichier) : jamais d'erreur, toujours un état utilisable.
export function nettoyerEtat(brut: unknown): EtatTable {
  const base = etatDepart(); // valeurs de repli
  if (typeof brut !== 'object' || brut === null) return base; // rien d'exploitable
  const o = brut as Record<string, unknown>; // lecture champ par champ
  const v = typeof o.vue === 'object' && o.vue !== null ? (o.vue as Record<string, unknown>) : {}; // vue brute
  return {
    version: VERSION_ETAT, // toujours la version courante
    fond: fondSur(o.fond), // fond sûr
    couleur: couleurSure(o.couleur), // couleur sûre
    vue: borner({ tx: Number(v.tx), ty: Number(v.ty), zoom: Number(v.zoom) }), // vue bornée (absurde : neutre)
    volet: typeof o.volet === 'boolean' ? o.volet : base.volet, // volet ouvert ou fermé
    objets: nettoyerObjets(o.objets), // cartes posées, nettoyées
    fiches: nettoyerFiches(o.fiches), // fiches posées, nettoyées
    voyages: nettoyerVoyagesPoses(o.voyages), // voyages posés, nettoyés
    adversaires: nettoyerAdversairesPoses(o.adversaires), // adversaires posés, nettoyés
    feuilles: nettoyerFeuilles(o.feuilles), // feuilles de brouillon, nettoyées
    jetons: nettoyerJetons(o.jetons), // jetons posés, nettoyés
    jets: nettoyerJets(o.jets), // jets de dés, nettoyés
    oracles: nettoyerOraclesPoses(o.oracles), // feuilles d'oracle, nettoyées
    des: nettoyerEtatDes(o.des), // réglages des dés
    chat: nettoyerChat(o.chat), // chat
    combat: nettoyerCombat(o.combat), // combat en cours, nettoyé
    joueur: nettoyerEtatJoueur(o.joueur), // écran joueur
  };
}
