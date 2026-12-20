// Gestion des tables sur l'appareil : registre, création, ouverture, export, import, suppression. Le calcul pur est dans src/table/tables.ts.
import { CLES_DONNEES, ajouterTable, construireFichier, imagesDeCartes, lireFichier, nettoyerRegistre, nomFichierTable, nomSur, ouvrirTable, renommerImages, renommerTable, supprimerTable, type Registre } from '../table/tables'; // calculs purs
import { estImageSure } from '../table/images'; // contrôle des images
import { loadJson, loadJsonDe, removeJsonDe, saveJson, saveJsonDe, tableActive } from './storage'; // stockage
import { ouvrirBanque } from './images'; // banque d'images (IndexedDB)
import { VERSION } from '../version'; // version de l'app

const CLE = 'tables'; // clé du registre (réglage de l'appareil)
export const EVT_ENREGISTRER = 'myrpgapp:enregistrer'; // demande aux écrans d'écrire tout de suite leur état en attente

// Le registre actuel (relu à chaque fois : un autre onglet a pu le changer).
export function registre(): Registre {
  return nettoyerRegistre(loadJson(CLE), Date.now()); // nettoyé
}
// Écrit le registre. Rend false si le stockage a refusé.
function ecrire(r: Registre): boolean { return saveJson(CLE, r); }

// Demande aux écrans d'écrire leur état en attente (la table sauvegarde avec un petit délai).
export function enregistrerTout(): void { document.dispatchEvent(new Event(EVT_ENREGISTRER)); }

// Ouvre une autre table : la page se recharge (toutes les données sont relues dans l'espace de la nouvelle table).
export function ouvrir(id: string): void {
  enregistrerTout(); // la table quittée est sauvegardée d'abord
  if (!ecrire(ouvrirTable(registre(), id))) return; // stockage refusé : on reste
  location.reload(); // relit tout
}

// Crée une table vide et l'ouvre.
export function creer(nom: string): void {
  const r = ajouterTable(registre(), crypto.randomUUID(), nom, Date.now()); // table ajoutée
  const neuve = r.tables[r.tables.length - 1]; // la nouvelle
  if (r === registre() || !neuve || !ecrire(r)) return; // refus (plafond ou stockage)
  ouvrir(neuve.id); // l'ouvre
}

// Renomme une table.
export function renommer(id: string, nom: string): boolean { return ecrire(renommerTable(registre(), id, nom)); }

// Fabrique le texte du fichier d'une table (la table ouverte est d'abord sauvegardée).
export async function texteExport(id: string): Promise<{ nom: string; fichier: string; texte: string; manquantes: number } | null> {
  const info = registre().tables.find((t) => t.id === id); if (!info) return null; // inconnue
  if (id === tableActive) enregistrerTout(); // l'état en attente est écrit
  const donnees: Record<string, unknown> = {}; // clés de la table
  for (const k of CLES_DONNEES) { const v = loadJsonDe(id, k); if (v !== undefined) donnees[k] = v; }
  const banque = await ouvrirBanque(); // images
  const images: Record<string, string> = {}; let manquantes = 0; // images lues
  for (const iid of imagesDeCartes(donnees.cartes)) { const v = await banque.lire(iid); if (v !== undefined) images[iid] = v; else if (!iid.endsWith('.mini')) manquantes++; } // image absente : comptée
  return { nom: info.nom, fichier: nomFichierTable(info.nom, Date.now()), texte: construireFichier(info.nom, donnees, images, Date.now(), VERSION), manquantes }; // fichier
}

// Importe le texte d'un fichier comme NOUVELLE table (rien n'est écrasé). Rend l'identifiant, ou une phrase d'erreur.
export async function importer(texte: string, nom?: string): Promise<{ id: string; nom: string } | string> {
  const lu = lireFichier(texte, estImageSure); // lecture et contrôle
  if (typeof lu === 'string') return lu; // fichier refusé
  const c = renommerImages(lu, () => crypto.randomUUID()); // nouveaux identifiants d'images
  const id = crypto.randomUUID(); // la table
  const banque = await ouvrirBanque();
  if (!banque.durable && Object.keys(c.images).length > 0) return "Ce navigateur ne peut pas garder les images (navigation privée ?) : la table n'a pas été importée."; // sinon les cartes seraient vides au prochain lancement
  for (const [iid, v] of Object.entries(c.images)) if (!(await banque.ecrire(iid, v))) { for (const x of Object.keys(c.images)) await banque.supprimer(x); return "Impossible d'écrire les images (stockage plein ?)."; } // tout ou rien
  for (const [k, v] of Object.entries(c.donnees)) if (!saveJsonDe(id, k, v)) { for (const x of CLES_DONNEES) removeJsonDe(id, x); for (const x of Object.keys(c.images)) await banque.supprimer(x); return "Impossible d'enregistrer la table (stockage plein ?)."; } // tout ou rien
  if (c.donnees['pnj.catalogue'] === undefined) saveJsonDe(id, 'pnj.catalogue', 1); // le catalogue du livre n'est pas ajouté de force à une table importée
  const r = ajouterTable(registre(), id, nom ?? c.nom, Date.now()); // inscrite au registre
  const info = r.tables.find((t) => t.id === id);
  if (!info || !ecrire(r)) return 'Impossible d\'ajouter la table (trop de tables ?).';
  return { id, nom: info.nom }; // réussi
}

// Duplique une table (copie complète, images comprises) sous un nouveau nom.
export async function dupliquer(id: string): Promise<{ id: string; nom: string } | string> {
  const t = await texteExport(id); if (!t) return 'Table introuvable.'; // fichier en mémoire
  return importer(t.texte, `${t.nom} (copie)`); // réimporté
}

// Supprime une table et ses images. Refusé pour la table ouverte et pour la dernière.
export async function supprimer(id: string): Promise<boolean> {
  const r = registre(); const apres = supprimerTable(r, id); if (apres === r) return false; // refus
  const banque = await ouvrirBanque();
  for (const iid of imagesDeCartes(loadJsonDe(id, 'cartes'))) await banque.supprimer(iid); // ses images (jamais partagées : chaque table a les siennes)
  for (const k of CLES_DONNEES) removeJsonDe(id, k); // ses données
  return ecrire(apres); // retirée du registre
}

export { nomSur }; // pratique pour l'interface
