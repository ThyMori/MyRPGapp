// Écran joueur : ce que le MJ envoie à la seconde fenêtre et ce que la fenêtre joueur en fait. Pur, sans DOM : données sérialisables.
// RÈGLE : le joueur ne reçoit JAMAIS que des images déjà masquées (brouillard et caviardage noircis côté MJ) ; le contenu caché ne voyage pas.
import { estImageSure } from './images'; // contrôle des images reçues
import { abrege, persosDe, type ObjetJeton } from './jetons'; // jetons
import { hauteur, type ObjetCarte } from './objets'; // cartes posées
import { nettoyerPj, type FicheAnneau } from '../pj/anneau'; // fiches de PJ
import { nettoyerMessages, TEXTE_MAX, type MessageChat, type PastilleDe } from './chat'; // chat

export const CANAL = 'myrpgapp-ecran-joueur-1'; // nom du canal entre les deux fenêtres
export const ELEMENTS_MAX = 40; // plafond d'éléments sur l'écran joueur
export const NOM_MAX = 80; // longueur maximale d'un nom
export const COTE_JOUEUR_MAX = 1600; // plus grand côté d'une image envoyée au joueur, en pixels

export const CHAT_JOUEUR_MAX = 100; // messages envoyés à la fenêtre joueur
export const JETONS_MAX = 60; // jetons visibles au plus par élément

// Un jeton montré au joueur, posé SUR un élément (il suit l'élément quand le joueur le déplace ou le zoome).
export interface JetonJoueur {
  id: string; // identifiant du jeton
  nom: string; // nom abrégé
  teinte: number; // couleur (0 à 359)
  x: number; // centre, en fraction de la largeur de l'élément
  y: number; // centre, en fraction de sa hauteur
  d: number; // diamètre, en fraction de la largeur
  angle: number | null; // direction regardée (degrés, 0 = haut, sens horaire) ; null = aucune
}

// Un élément montré au joueur : une image déjà masquée.
export interface ElementJoueur {
  id: string; // identifiant (celui de l'objet sur la table du MJ)
  nom: string; // nom affiché
  image: string; // image « data URL » déjà masquée
  w: number; // largeur en pixels
  h: number; // hauteur en pixels
  maj: number; // numéro de version (le plus grand gagne)
  jetons: JetonJoueur[]; // jetons visibles posés dessus
}

// Messages du MJ vers le joueur.
export type MsgMj =
  | { t: 'tout'; elements: ElementJoueur[] } // l'état complet (réponse à « bonjour » ou à l'ouverture)
  | { t: 'maj'; element: ElementJoueur } // un élément ajouté ou changé
  | { t: 'fiches'; fiches: FicheAnneau[] } // les fiches des PJ autorisés (chacun a la sienne)
  | { t: 'chat'; messages: MessageChat[]; pj: PjJoueur[]; actif: boolean } // le chat (messages publics seulement) et les PJ autorisés
  | { t: 'jetons'; id: string; jetons: JetonJoueur[] } // les jetons d'un élément ont changé (l'image non)
  | { t: 'retire'; id: string }; // un élément retiré

// Messages du joueur vers le MJ.
export type MsgJoueur =
  | { t: 'bonjour' } // « je viens d'ouvrir ma fenêtre, envoie-moi tout »
  | { t: 'fiche'; fiche: FicheAnneau } // une fiche modifiée par son joueur
  | { t: 'dit'; persoId: string; texte: string } // une parole dite au chat par un PJ
  | { t: 'jet'; persoId: string | null; dest: 'chat' | 'table'; lignes: string[]; total: number; des: PastilleDe[]; verdict?: { texte: string; ok: boolean } }; // un jet : dans le chat (vu de tous) ou sur la table (vu du MJ seul)

// Un PJ autorisé, tel que la fenêtre joueur le connaît.
export interface PjJoueur { id: string; nom: string; teinte: number }

// Nettoie la liste des PJ reçus.
export function nettoyerPjJoueur(brut: unknown): PjJoueur[] {
  if (!Array.isArray(brut)) return []; // rien
  const res: PjJoueur[] = []; // résultat
  for (const x of brut.slice(0, PJ_AUTORISES_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un PJ
    const o = x as Record<string, unknown>; // champs
    if (typeof o.id !== 'string' || o.id === '' || o.id.length > 100) continue; // identifiant invalide
    res.push({ id: o.id, nom: typeof o.nom === 'string' && o.nom !== '' ? o.nom.slice(0, NOM_MAX) : 'Sans nom', teinte: Number.isFinite(Number(o.teinte)) ? ((Math.round(Number(o.teinte)) % 360) + 360) % 360 : 0 }); // PJ propre
  }
  return res; // propre
}

// Un nombre fini ≥ 1, sinon le repli.
function dim(v: unknown, repli: number): number {
  const n = Math.round(Number(v)); // entier
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 20000) : repli; // sûr
}

// Nettoie les jetons reçus.
export function nettoyerJetonsJoueur(brut: unknown): JetonJoueur[] {
  if (!Array.isArray(brut)) return []; // rien
  const res: JetonJoueur[] = []; // résultat
  for (const x of brut.slice(0, JETONS_MAX)) {
    if (typeof x !== 'object' || x === null) continue; // pas un jeton
    const o = x as Record<string, unknown>; // champs
    const [px, py, d, t] = [Number(o.x), Number(o.y), Number(o.d), Number(o.teinte)]; // nombres
    if (typeof o.id !== 'string' || o.id === '' || ![px, py, d, t].every(Number.isFinite)) continue; // illisible
    const a = o.angle === null || o.angle === undefined ? null : Number(o.angle); // direction
    res.push({ id: o.id.slice(0, 100), nom: typeof o.nom === 'string' ? o.nom.slice(0, 12) : '?', teinte: ((Math.round(t) % 360) + 360) % 360, x: Math.min(2, Math.max(-1, px)), y: Math.min(2, Math.max(-1, py)), d: Math.min(1, Math.max(0.005, d)), angle: a !== null && Number.isFinite(a) ? ((a % 360) + 360) % 360 : null }); // jeton propre
  }
  return res; // propre
}

// Nettoie un élément reçu ; null s'il est inutilisable (identifiant vide, image douteuse).
export function nettoyerElement(brut: unknown): ElementJoueur | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un objet
  const o = brut as Record<string, unknown>; // champs
  if (typeof o.id !== 'string' || o.id === '' || o.id.length > 100 || !estImageSure(o.image)) return null; // identifiant ou image refusés
  return {
    id: o.id, nom: typeof o.nom === 'string' && o.nom.trim() !== '' ? o.nom.trim().slice(0, NOM_MAX) : 'Image',
    image: o.image, w: dim(o.w, 1), h: dim(o.h, 1), maj: Number.isFinite(Number(o.maj)) ? Number(o.maj) : 0, jetons: nettoyerJetonsJoueur(o.jetons),
  }; // élément propre
}

// Nettoie un message du MJ ; null si on ne le comprend pas.
export function nettoyerMsgMj(brut: unknown): MsgMj | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un message
  const o = brut as Record<string, unknown>; // champs
  if (o.t === 'tout' && Array.isArray(o.elements)) return { t: 'tout', elements: o.elements.slice(0, ELEMENTS_MAX).map(nettoyerElement).filter((e): e is ElementJoueur => e !== null) }; // état complet
  if (o.t === 'maj') { const e = nettoyerElement(o.element); return e ? { t: 'maj', element: e } : null; } // un élément
  if (o.t === 'fiches') return { t: 'fiches', fiches: nettoyerPj({ fiches: Array.isArray(o.fiches) ? o.fiches.slice(0, PJ_AUTORISES_MAX) : [] }).fiches }; // fiches propres
  if (o.t === 'chat') return { t: 'chat', messages: nettoyerMessages(o.messages).filter((m) => m.prive !== true).slice(-CHAT_JOUEUR_MAX), pj: nettoyerPjJoueur(o.pj), actif: o.actif !== false }; // chat (jamais de message privé)
  if (o.t === 'jetons' && typeof o.id === 'string') return { t: 'jetons', id: o.id, jetons: nettoyerJetonsJoueur(o.jetons) }; // jetons d'un élément
  if (o.t === 'retire' && typeof o.id === 'string') return { t: 'retire', id: o.id }; // retrait
  return null; // inconnu
}

// Nettoie un message du joueur ; null si on ne le comprend pas.
export function nettoyerMsgJoueur(brut: unknown): MsgJoueur | null {
  if (typeof brut !== 'object' || brut === null) return null; // pas un message
  const o = brut as Record<string, unknown>; // champs
  if (o.t === 'bonjour') return { t: 'bonjour' }; // ouverture
  const pid = typeof o.persoId === 'string' && o.persoId !== '' && o.persoId.length <= 100 ? o.persoId : null; // PJ qui agit
  if (o.t === 'fiche') { const fi = nettoyerPj({ fiches: [o.fiche] }).fiches[0]; return fi ? { t: 'fiche', fiche: fi } : null; } // fiche modifiée
  if (o.t === 'dit') { const texte = typeof o.texte === 'string' ? o.texte.trim().slice(0, TEXTE_MAX) : ''; return pid && texte !== '' ? { t: 'dit', persoId: pid, texte } : null; } // parole
  if (o.t === 'jet' && (o.dest === 'chat' || o.dest === 'table')) {
    const lignes = (Array.isArray(o.lignes) ? o.lignes : []).filter((l): l is string => typeof l === 'string').slice(0, 12).map((l) => l.slice(0, 200)); // détail
    const total = Number(o.total); if (!Number.isFinite(total)) return null; // total illisible
    const des = (Array.isArray(o.des) ? o.des : []).slice(0, 40).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && typeof (x as Record<string, unknown>).texte === 'string')
      .map((x) => ({ texte: String(x.texte).slice(0, 12), ...(x.genre === 'destin' ? { genre: 'destin' as const } : {}), ...(x.ecarte === true ? { ecarte: true } : {}) })); // pastilles
    if (o.dest === 'chat' && !pid) return null; // le chat exige un PJ
    const v = o.verdict as Record<string, unknown> | undefined; // verdict d'un jet de compétence
    const verdict = v && typeof v.texte === 'string' ? { texte: v.texte.slice(0, 80), ok: v.ok === true } : undefined; // verdict propre
    return { t: 'jet', persoId: pid, dest: o.dest, lignes, total, des, ...(verdict ? { verdict } : {}) }; // jet propre
  }
  return null; // inconnu
}

// Applique un message du MJ à la liste d'éléments du joueur (une version plus ancienne n'écrase pas une plus récente).
export function appliquerMsg(liste: readonly ElementJoueur[], m: MsgMj): ElementJoueur[] {
  if (m.t === 'tout') return m.elements.slice(0, ELEMENTS_MAX); // remplace tout
  if (m.t === 'retire') return liste.filter((e) => e.id !== m.id); // sans lui
  if (m.t === 'chat' || m.t === 'fiches') return [...liste]; // le chat et les fiches ne touchent pas aux éléments
  if (m.t === 'jetons') return liste.map((e) => (e.id === m.id ? { ...e, jetons: m.jetons } : e)); // jetons à jour
  const i = liste.findIndex((e) => e.id === m.element.id); // déjà là ?
  if (i < 0) return liste.length >= ELEMENTS_MAX ? [...liste] : [...liste, m.element]; // nouveau (sous le plafond)
  if (m.element.maj < liste[i].maj) return [...liste]; // ancienne version : ignorée
  return liste.map((e, k) => (k === i ? m.element : e)); // remplacé
}

// Taille d'un côté réduite pour tenir dans COTE_JOUEUR_MAX (jamais d'agrandissement).
export function tailleJoueur(w: number, h: number): { w: number; h: number } {
  const k = Math.min(1, COTE_JOUEUR_MAX / Math.max(1, w, h)); // facteur
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; // taille finale
}

// Où un élément est posé sur la table du joueur (repère de sa table) : libre, le joueur le déplace à sa guise.
export interface Place {
  x: number; y: number; w: number; z: number; // coin haut gauche, largeur affichée, ordre d'empilement
}

export const LARGEUR_MIN = 60; // largeur minimale affichée
export const LARGEUR_MAX = 20000; // largeur maximale affichée

// Place de départ d'un nouvel élément : au centre de la zone visible, décalé en escalier pour ne pas cacher le précédent.
export function placeDepart(rang: number, zone: { x: number; y: number; w: number; h: number }, iw: number, ih: number, z: number): Place {
  const k = Math.min(1, (zone.w * 0.7) / Math.max(1, iw), (zone.h * 0.7) / Math.max(1, ih)); // tient dans 70 % de la zone
  const w = Math.max(LARGEUR_MIN, iw * k); // largeur affichée
  const h = (w * ih) / Math.max(1, iw); // hauteur affichée
  const d = (rang % 6) * 28; // décalage en escalier
  return { x: zone.x + zone.w / 2 - w / 2 + d, y: zone.y + zone.h / 2 - h / 2 + d, w, z }; // place
}

// Nettoie les places mémorisées (par identifiant d'élément).
export function nettoyerDisposition(brut: unknown): Record<string, Place> {
  const res: Record<string, Place> = {}; // résultat
  if (typeof brut !== 'object' || brut === null) return res; // rien
  for (const [id, v] of Object.entries(brut as Record<string, unknown>).slice(0, ELEMENTS_MAX * 2)) {
    if (typeof v !== 'object' || v === null) continue; // pas une place
    const p = v as Record<string, unknown>; // champs
    const [x, y, w, z] = [Number(p.x), Number(p.y), Number(p.w), Number(p.z)]; // nombres
    if (![x, y, w, z].every(Number.isFinite)) continue; // illisible
    res[id] = { x: Math.max(-1e6, Math.min(1e6, x)), y: Math.max(-1e6, Math.min(1e6, y)), w: Math.min(LARGEUR_MAX, Math.max(LARGEUR_MIN, w)), z: Math.max(-1e6, Math.min(1e6, z)) }; // place sûre
  }
  return res; // propre
}

// Redimensionne par le coin bas droit en gardant le coin haut gauche (ratio gardé : on ne donne que la nouvelle largeur).
export function redimensionnerPlace(p: Place, largeur: number): Place {
  return { ...p, w: Math.min(LARGEUR_MAX, Math.max(LARGEUR_MIN, Number.isFinite(largeur) ? largeur : p.w)) }; // largeur bornée
}

// Les PJ que le MJ laisse entrer dans la fenêtre joueur (et qui peuvent parler au chat).
export interface EtatEcranJoueur {
  pj: string[]; // identifiants des PJ autorisés
  chat: boolean; // les joueurs voient le chat de la table
}

export const PJ_AUTORISES_MAX = 20; // plafond

// Réglages de départ : aucun PJ autorisé.
export function etatJoueurDepart(): EtatEcranJoueur {
  return { pj: [], chat: true };
}

// Nettoie les réglages lus du stockage.
export function nettoyerEtatJoueur(brut: unknown): EtatEcranJoueur {
  if (typeof brut !== 'object' || brut === null) return etatJoueurDepart(); // rien
  const l = (brut as Record<string, unknown>).pj; // liste brute
  const pj = (Array.isArray(l) ? l : []).filter((x): x is string => typeof x === 'string' && x !== '').filter((x, i, a) => a.indexOf(x) === i).slice(0, PJ_AUTORISES_MAX); // sans doublon
  return { pj, chat: (brut as Record<string, unknown>).chat !== false }; // propre
}

// Autorise ou retire un PJ.
export function basculerPj(e: EtatEcranJoueur, persoId: string): EtatEcranJoueur {
  if (e.pj.includes(persoId)) return { ...e, pj: e.pj.filter((x) => x !== persoId) }; // retiré
  return e.pj.length >= PJ_AUTORISES_MAX ? e : { ...e, pj: [...e.pj, persoId] }; // ajouté
}

// Ce jeton doit-il apparaître chez les joueurs ? Oui s'il est marqué visible, ou s'il représente un PJ autorisé.
export function jetonVisible(j: ObjetJeton, autorises: readonly string[]): boolean {
  return j.visible === true || persosDe(j).some((p) => autorises.includes(p)); // marqué ou PJ autorisé
}

// Les jetons visibles, rangés par élément envoyé : chaque jeton se pose sur l'élément le plus en avant sous son centre (sinon il n'est pas montré).
export function jetonsParElement(
  cartes: readonly ObjetCarte[], jetons: readonly ObjetJeton[], autorises: readonly string[],
  nomDe: (persoId: string) => string, teinteDe: (persoId: string) => number,
): Map<string, JetonJoueur[]> {
  const res = new Map<string, JetonJoueur[]>(); // résultat
  const envoyees = cartes.filter((c) => c.joueur === true); // éléments sur l'écran joueur
  for (const c of envoyees) res.set(c.id, []); // chacun a sa liste (même vide)
  for (const j of jetons) {
    if (!jetonVisible(j, autorises)) continue; // caché
    const cx = j.x + j.w / 2, cy = j.y + j.w / 2; // centre du jeton
    let cible: ObjetCarte | null = null; // élément sous le centre
    for (const c of envoyees) {
      const h = hauteur(c); // hauteur affichée
      if (cx < c.x || cx > c.x + c.w || cy < c.y || cy > c.y + h) continue; // hors de l'élément
      if (!cible || c.z >= cible.z) cible = c; // le plus en avant
    }
    if (!cible) continue; // posé hors de tout élément
    const liste = res.get(cible.id) ?? []; // sa liste
    if (liste.length >= JETONS_MAX) continue; // plafond
    liste.push({ id: j.id, nom: abrege(nomDe(j.persoId)), teinte: teinteDe(j.persoId), x: (cx - cible.x) / cible.w, y: (cy - cible.y) / hauteur(cible), d: j.w / cible.w, angle: j.angle }); // jeton relatif
    res.set(cible.id, liste); // rangé
  }
  return res; // par élément
}
