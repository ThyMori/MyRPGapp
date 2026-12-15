// Encre de la table (DOM) : dessin des traits en SVG, écriture au stylet, gomme, annulation, barre d'outils de l'encre.
// La logique (traits, lissage, gomme, limites) est dans src/table/encre.ts (pure, testée) ; ici il n'y a que les gestes et le dessin.
// Règle des pointeurs : le STYLET écrit (sur une feuille d'écriture, ou sur une carte quand l'outil d'encre est allumé) ; la SOURIS écrit
// seulement quand l'outil d'encre est allumé ; le DOIGT n'écrit jamais : il déplace et zoome comme partout ailleurs.
import { ENCRES, type CouleurEncre, type ObjetTable, type OutilEncre, type Trait } from '../table/model'; // modèle
import { ECHELLE_CARTE, ajouterTrait, avecTraits, cheminLisse, gommer, largeurDeBase, largeurTrait, nouveauTrait, pressionMoyenne, traitsDe } from '../table/encre'; // logique de l'encre
import { byId } from './dom'; // éléments
import { showToast } from './toast'; // messages

const NS = 'http://www.w3.org/2000/svg'; // espace de noms du SVG
const RAYON_GOMME_ECRAN = 10; // rayon de la gomme, en pixels d'écran
const HISTORIQUE_MAX = 60; // nombre d'actions qu'on peut annuler

// Ce que l'écran de la table prête à l'encre.
export interface ContexteEncre {
  surface: HTMLElement; // la surface de la table
  objets(): ObjetTable[]; // objets de la table ouverte
  remplacer(objets: ObjetTable[]): void; // met à jour les objets
  element(id: string): HTMLElement | undefined; // élément dessiné d'un objet
  choisir(id: string, devant: boolean): void; // sélectionne un objet
  sauver(): void; // enregistre
}

export type OutilActif = OutilEncre | 'gomme'; // les trois outils de la barre

// État de l'encre : outil, couleur, épaisseur (0 à 2), et « l'encre est allumée » (la souris peut écrire, le stylet écrit aussi sur les cartes).
const CLE_STYLET = 'myrpgapp.table.styletCartes'; // réglage : le stylet écrit sur les cartes
const etat: { actif: boolean; outil: OutilActif; couleur: CouleurEncre; epaisseur: number; styletCartes: boolean } = { actif: false, outil: 'stylo', couleur: 'noir', epaisseur: 1, styletCartes: lireStylet() };

// Lit le réglage « le stylet écrit sur les cartes » (oui par défaut).
function lireStylet(): boolean {
  try { return localStorage.getItem(CLE_STYLET) !== '0'; } catch { return true; } // stockage inaccessible : oui
}

// Le stylet écrit-il sur les cartes ?
export function styletSurCartes(): boolean {
  return etat.styletCartes; // réglage actuel
}

// Règle et enregistre « le stylet écrit sur les cartes » (sinon il les déplace comme un doigt).
export function reglerStyletCartes(oui: boolean): void {
  etat.styletCartes = oui; // état
  try { localStorage.setItem(CLE_STYLET, oui ? '1' : '0'); } catch { /* stockage plein : le réglage dure jusqu'à la fermeture */ } // mémorise
  majBarre(); // montre
}
let ctx: ContexteEncre | null = null; // contexte de l'écran
let ecrit = false; // un trait est en cours (les autres doigts sont ignorés : paume posée)
let historique: Array<{ id: string; avant: Trait[] }> = []; // états d'avant, pour annuler

// Crée un élément SVG.
function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag); // élément
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); // attributs
  return e;
}

// Le dessin (viewBox) d'un objet : en pixels de la feuille pour une écriture, en millièmes de largeur pour une carte.
function boite(o: ObjetTable): { w: number; h: number } | null {
  if (o.type === 'ecriture') return { w: o.w, h: o.h }; // feuille
  if (o.type === 'carte') return { w: ECHELLE_CARTE, h: ECHELLE_CARTE / o.ratio }; // carte
  return null; // pas d'encre
}

// Un trait dessiné (chemin SVG).
function cheminTrait(t: Trait): SVGPathElement {
  return svgEl('path', { class: 'tb-trait', 'data-c': t.c, 'data-o': t.o, d: cheminLisse(t.p), 'stroke-width': String(largeurTrait(t)) }); // chemin
}

// Fabrique le dessin d'encre d'un objet (null s'il ne porte pas d'encre).
export function fabriquerEncre(o: ObjetTable): SVGSVGElement | null {
  const b = boite(o); // dimensions
  if (!b) return null; // rien à dessiner
  const svg = svgEl('svg', { class: 'tb-encre', viewBox: `0 0 ${b.w} ${b.h}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }); // dessin
  for (const t of traitsDe(o)) svg.append(cheminTrait(t)); // un chemin par trait
  return svg;
}

// Redessine l'encre d'un objet dans son élément.
export function redessinerEncre(e: HTMLElement | undefined, o: ObjetTable): void {
  const svg = e?.querySelector<SVGSVGElement>('svg.tb-encre'); // son dessin
  const b = boite(o); // dimensions
  if (!svg || !b) return; // rien
  svg.setAttribute('viewBox', `0 0 ${b.w} ${b.h}`); // la feuille a pu changer de taille
  svg.replaceChildren(...traitsDe(o).map(cheminTrait)); // traits à jour
}

// L'objet d'un identifiant.
function objetDe(id: string): ObjetTable | undefined {
  return ctx?.objets().find((o) => o.id === id); // trouvé ou non
}

// Remet l'historique à zéro (changement de table).
export function oublierHistorique(): void {
  historique = []; // plus rien à annuler
}

// Annule la dernière action d'encre (trait ou gommage) qui existe encore.
export function annulerEncre(): void {
  if (!ctx) return; // pas prête
  while (historique.length) {
    const h = historique.pop()!; // dernière action
    const o = objetDe(h.id); // son objet
    if (!o || !boite(o)) continue; // l'objet a disparu : on passe à la précédente
    ctx.remplacer(avecTraits(ctx.objets(), h.id, h.avant)); // état d'avant
    redessinerEncre(ctx.element(h.id), objetDe(h.id) ?? o); // dessin
    ctx.sauver(); // enregistre
    return;
  }
  showToast('Rien à annuler.', 'ok'); // historique vide
}

// Efface toute l'encre d'un objet (annulable).
export function toutEffacer(id: string): void {
  const o = objetDe(id); // objet
  if (!ctx || !o || !traitsDe(o).length) return; // rien à effacer
  historique.push({ id, avant: traitsDe(o) }); // pour annuler
  if (historique.length > HISTORIQUE_MAX) historique.shift(); // borne
  ctx.remplacer(avecTraits(ctx.objets(), id, [])); // vidé
  redessinerEncre(ctx.element(id), objetDe(id) ?? o); // dessin
  ctx.sauver(); // enregistre
}

// Met à jour la barre d'outils (boutons enfoncés, visibilité).
function majBarre(): void {
  byId('tb-encre-barre').hidden = !etat.actif; // visible quand l'encre est allumée
  if (!etat.actif) byId('tb-surface').style.setProperty('--tb-bas', '0px'); // plus rien à éviter
  byId('tb-outil-encre').setAttribute('aria-pressed', String(etat.actif)); // bouton de la barre
  byId('tb-surface').classList.toggle('tb-encre-actif', etat.actif); // curseur en croix
  byId<HTMLInputElement>('tb-encre-stylet').checked = etat.styletCartes; // case à jour
  for (const b of Array.from(byId('tb-encre-outils').children) as HTMLElement[]) b.setAttribute('aria-pressed', String(b.dataset.outil === etat.outil)); // outil
  for (const b of Array.from(byId('tb-encre-couleurs').children) as HTMLElement[]) { b.setAttribute('aria-pressed', String(b.dataset.encre === etat.couleur)); b.hidden = etat.outil === 'gomme'; } // couleur
  for (const b of Array.from(byId('tb-encre-epaisseurs').children) as HTMLElement[]) { b.setAttribute('aria-pressed', String(b.dataset.ep === String(etat.epaisseur))); b.hidden = etat.outil === 'gomme'; } // épaisseur
}

// L'encre est-elle allumée (la souris écrit) ?
export function encreAllumee(): boolean {
  return etat.actif; // état
}

// Allume ou éteint l'encre.
export function reglerEncre(actif: boolean): void {
  etat.actif = actif; // état
  majBarre(); // montre
}

// Choisit un outil (et allume l'encre).
export function choisirOutil(o: OutilActif): void {
  etat.outil = o; // outil
  if (o === 'surligneur' && etat.couleur === 'noir') etat.couleur = 'jaune'; // un surligneur noir ne surligne rien
  if (o === 'stylo' && etat.couleur === 'jaune') etat.couleur = 'noir'; // et un stylo jaune se lit mal
  etat.actif = true; // allumée
  majBarre(); // montre
}

// Choisit une couleur (et allume l'encre).
export function choisirCouleur(c: CouleurEncre): void {
  etat.couleur = c; // couleur
  if (etat.outil === 'gomme') etat.outil = 'stylo'; // choisir une couleur, c'est vouloir écrire
  etat.actif = true; // allumée
  majBarre(); // montre
}

// Une couleur est-elle celle de l'encre actuelle ? (pour les pastilles du menu radial)
export function couleurEncre(): CouleurEncre {
  return etat.couleur; // couleur actuelle
}

// ───────────── Écriture ─────────────

// Les éléments qui gardent leurs propres gestes (la barre de sélection, les panneaux, les poignées…) : l'encre ne s'y déclenche pas.
const INTERFACE = '.tb-selection, .tb-pin-panneau, .tb-grille-panneau, .tb-radial, .tb-outils, .tb-encre-barre, .tb-tete, .tb-coin, .tb-pin';

// Branche l'écriture au stylet sur la surface. À appeler AVANT les autres écouteurs de la surface (il passe en phase de capture et les devance).
export function brancherEcriture(): void {
  const surface = ctx!.surface; // surface
  surface.addEventListener('pointerdown', (e) => {
    if (ecrit) { e.stopImmediatePropagation(); e.preventDefault(); return; } // une main écrit : la paume posée ne déplace rien
    const stylet = e.pointerType === 'pen'; // stylet
    const gommeStylet = stylet && (e.button === 5 || (e.buttons & 32) !== 0); // bout gomme du stylet
    const souris = e.pointerType === 'mouse' && e.button === 0 && etat.actif; // souris, encre allumée
    if (!(stylet && (e.button === 0 || gommeStylet)) && !souris) return; // doigt, clic droit… : pas d'encre
    const cible = e.target as HTMLElement; // élément touché
    if (cible.closest(INTERFACE)) return; // une poignée ou un panneau
    const zoneFeuille = cible.closest<HTMLElement>('.tb-encre-zone'); // zone d'une feuille d'écriture
    const zoneCarte = !zoneFeuille && (etat.actif || (stylet && etat.styletCartes)) ? cible.closest<HTMLElement>('.tb-carte-img') : null; // zone d'une carte (encre allumée, ou stylet quand le réglage le permet)
    const zone = zoneFeuille ?? zoneCarte; // zone où écrire
    const id = zone?.closest<HTMLElement>('.tb-objet')?.dataset.id; // son objet
    const o = id ? objetDe(id) : undefined; // l'objet
    if (!zone || !id || !o || !boite(o)) return; // pas un endroit où écrire
    commencerTrait(e, zone, o, gommeStylet || etat.outil === 'gomme' ? 'gomme' : etat.outil); // c'est parti
  }, true);
  // Ctrl+Z annule le dernier trait (hors saisie de texte, écran de la table).
  document.addEventListener('keydown', (e) => {
    if (byId('screen-table').hidden || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return; // pas ce raccourci
    if ((e.target as HTMLElement | null)?.closest('textarea, input, select')) return; // on écrit du texte : Ctrl+Z est celui du texte
    e.preventDefault(); // pas d'annulation du navigateur
    annulerEncre(); // annule
  });
}

// Débute un trait (ou un coup de gomme) sous le stylet, la souris pressée.
function commencerTrait(e: PointerEvent, zone: HTMLElement, o: ObjetTable, outil: OutilActif): void {
  const c = ctx!; // contexte
  const b = boite(o)!; // dimensions du dessin
  e.preventDefault(); // pas de sélection ni de défilement
  e.stopImmediatePropagation(); // ni le fond ni les objets ne bougent
  (document.activeElement as HTMLElement | null)?.blur?.(); // ferme le clavier
  c.choisir(o.id, o.type !== 'carte'); // sélectionne (une carte reste à sa place dans l'empilement)
  const surface = c.surface; // surface
  try { surface.setPointerCapture(e.pointerId); } catch { /* pointeur déjà terminé : on écrit quand même */ } // suit le stylet partout
  ecrit = true; // une main écrit
  const rect = zone.getBoundingClientRect(); // place de la zone à l'écran
  const local = (x: number, y: number): [number, number] => [((x - rect.left) / Math.max(1, rect.width)) * b.w, ((y - rect.top) / Math.max(1, rect.height)) * b.h]; // écran → unités de l'objet
  const unitesParPixel = b.w / Math.max(1, rect.width); // taille d'un pixel d'écran, en unités de l'objet
  const avant = traitsDe(o); // état d'avant (pour annuler)
  const svg = c.element(o.id)?.querySelector<SVGSVGElement>('svg.tb-encre'); // dessin de l'objet
  const echelle = o.type === 'carte' ? ECHELLE_CARTE / Math.max(1, o.w) : 1; // épaisseur proportionnelle à la carte
  const l = outil === 'gomme' ? 0 : largeurDeBase(outil, etat.epaisseur, echelle); // largeur de base
  const points: number[] = []; // points relevés
  const pressions: number[] = []; // pressions relevées
  let courant = avant; // traits (la gomme les retire au fur et à mesure)
  let gomme = false; // la gomme a touché quelque chose
  const direct = outil === 'gomme' || !svg ? null : svgEl('path', { class: 'tb-trait', 'data-c': etat.couleur, 'data-o': outil, 'stroke-width': String(l) }); // trait en cours de dessin
  if (direct) svg!.append(direct); // visible tout de suite

  // Prend un point (la gomme agit, le stylo l'ajoute au trait).
  const prendre = (ev: PointerEvent): void => {
    const [x, y] = local(ev.clientX, ev.clientY); // en unités de l'objet
    if (outil === 'gomme') {
      const suite = gommer(courant, x, y, RAYON_GOMME_ECRAN * unitesParPixel); // traits restants
      if (suite !== courant) { courant = suite; gomme = true; c.remplacer(avecTraits(c.objets(), o.id, courant)); redessinerEncre(c.element(o.id), objetDe(o.id) ?? o); } // retire et redessine
      return;
    }
    const n = points.length; // points déjà pris
    if (n >= 2 && Math.hypot(x - points[n - 2], y - points[n - 1]) < 0.4 * unitesParPixel) return; // trop près du précédent
    points.push(x, y); // point
    pressions.push(ev.pressure); // pression
    if (direct) { direct.setAttribute('d', cheminLisse(points)); direct.setAttribute('stroke-width', String(largeurTrait({ o: outil as OutilEncre, c: etat.couleur, l, k: pressionMoyenne(pressions), p: [] }))); } // aperçu
  };
  prendre(e); // premier point

  const bouge = (ev: PointerEvent): void => {
    if (ev.pointerId !== e.pointerId) return; // pas ce stylet
    const groupe = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : []; // points intermédiaires (tracé plus fin)
    for (const g of groupe.length ? groupe : [ev]) prendre(g); // un par un
  };
  const fin = (ev: PointerEvent): void => {
    if (ev.pointerId !== e.pointerId) return; // pas ce stylet
    surface.removeEventListener('pointermove', bouge); // retire
    surface.removeEventListener('pointerup', fin); // retire
    surface.removeEventListener('pointercancel', fin); // retire
    ecrit = false; // la main a fini
    direct?.remove(); // retire l'aperçu (le vrai trait le remplace)
    const annule = ev.type !== 'pointerup'; // interrompu par le système : rien n'est gardé
    if (outil === 'gomme') {
      if (gomme) { historique.push({ id: o.id, avant }); c.sauver(); } // coup de gomme annulable (même interrompu, ce qui est gommé l'est)
    } else if (!annule) {
      const t = nouveauTrait(outil, etat.couleur, l, pressionMoyenne(pressions), points); // trait final
      const suite = t ? ajouterTrait(avant, t) : null; // ajouté s'il reste de la place
      if (t && !suite) showToast("Cette feuille est pleine d'encre : efface ou annule des traits.", 'error'); // limite
      if (suite) { historique.push({ id: o.id, avant }); c.remplacer(avecTraits(c.objets(), o.id, suite)); c.sauver(); } // gardé
    }
    if (historique.length > HISTORIQUE_MAX) historique.splice(0, historique.length - HISTORIQUE_MAX); // borne
    const maj = objetDe(o.id); // objet à jour
    if (maj) redessinerEncre(c.element(o.id), maj); // dessin définitif
  };
  surface.addEventListener('pointermove', bouge); // suit
  surface.addEventListener('pointerup', fin); // lève
  surface.addEventListener('pointercancel', fin); // interrompu
}

// ───────────── Barre d'outils ─────────────

// Crée un bouton de la barre.
function bouton(texte: string, titre: string, f: () => void): HTMLButtonElement {
  const b = document.createElement('button'); // bouton
  b.type = 'button'; // pas un envoi de formulaire
  b.className = 'btn'; // style
  b.textContent = texte; // texte brut
  b.title = titre; // aide
  b.setAttribute('aria-label', titre); // accessibilité
  b.addEventListener('click', f); // action
  return b;
}

// Branche l'encre sur la table : contexte, barre d'outils, écriture. À appeler avant les autres gestes de la surface.
export function initEncre(contexte: ContexteEncre): void {
  ctx = contexte; // retenu
  const outils = byId('tb-encre-outils'); // zone des outils
  for (const [id, texte, titre] of [['stylo', '✒ Stylo', 'Stylo'], ['surligneur', '🖍 Surligneur', 'Surligneur'], ['gomme', '⌫ Gomme', 'Gomme : touche un trait pour l’effacer']] as const) {
    const b = bouton(texte, titre, () => choisirOutil(id)); // un bouton par outil
    b.dataset.outil = id; // pour l'état enfoncé
    outils.append(b); // ajouté
  }
  const couleurs = byId('tb-encre-couleurs'); // zone des couleurs
  for (const c of ENCRES) {
    const b = document.createElement('button'); // pastille
    b.type = 'button'; // pas un envoi
    b.className = 'tb-pastille'; // style
    b.dataset.encre = c; // couleur
    b.setAttribute('aria-label', `Encre ${c}`); // accessibilité
    b.addEventListener('click', () => choisirCouleur(c)); // applique
    couleurs.append(b); // ajoutée
  }
  const epaisseurs = byId('tb-encre-epaisseurs'); // zone des épaisseurs
  ['Fin', 'Moyen', 'Gros'].forEach((nom, i) => {
    const b = bouton(['·', '•', '●'][i], `Trait ${nom.toLowerCase()}`, () => { etat.epaisseur = i; if (etat.outil === 'gomme') etat.outil = 'stylo'; majBarre(); }); // une épaisseur
    b.dataset.ep = String(i); // pour l'état enfoncé
    epaisseurs.append(b); // ajoutée
  });
  byId('tb-encre-annuler').addEventListener('click', annulerEncre); // annuler
  byId('tb-encre-fermer').addEventListener('click', () => reglerEncre(false)); // éteindre l'encre
  byId('tb-outil-encre').addEventListener('click', () => reglerEncre(!etat.actif)); // allumer / éteindre
  const sc = byId<HTMLInputElement>('tb-encre-stylet'); // case « le stylet écrit sur les cartes »
  sc.checked = etat.styletCartes; // état enregistré
  sc.addEventListener('change', () => reglerStyletCartes(sc.checked)); // règle
  majBarre(); // état de départ
  // La barre de sélection se pose au-dessus de la barre d'encre (jamais dessous) : on lui donne la hauteur de la barre d'encre.
  const barre = byId('tb-encre-barre'); // barre d'encre
  const surf = byId('tb-surface'); // surface
  new ResizeObserver(() => surf.style.setProperty('--tb-bas', barre.hidden ? '0px' : `${barre.offsetHeight + 8}px`)).observe(barre); // suit la taille (retour à la ligne, ouverture, fermeture)
  brancherEcriture(); // le stylet
}
