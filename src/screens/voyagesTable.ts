// Les fiches Voyage posées sur la table : dessin (la vraie feuille, éditable), menu radial (appui long), puis édition (déplacement, redimensionnement).
// Même règles que les fiches de personnages : la toucher ailleurs que sur un champ déplace la table ; seul l'appui long (menu radial › Placer) la déplace ; trop petite (moins de 75 % de la surface de la table), elle est inactive : double-clic pour la cadrer.
// Elle montre la même donnée que le volet (src/state/voyages.ts) : aucune copie.
import { voyageDe, bibliothequeVoyages, enregistrerVoyage, surChangementVoyages } from '../state/voyages'; // bibliothèque partagée
import { FICHE_L, largeurFicheDepart, deplacerFiche, hauteurFiche, ordreFiche, pincerFiche, redimensionnerFiche, retirerFiche } from '../table/fiches'; // géométrie commune aux feuilles
import { garderVoyagesExistants, poserVoyage, type ObjetVoyage } from '../table/voyages'; // données des voyages posés
import { ajouterVoyage, voyageVierge, type TraceVoyage } from '../pj/voyage'; // création
import type { EtatTable } from '../table/etat'; // état de la table
import { assezGrand, type Rect } from '../table/vueSur'; // rectangle du canevas, seuil de surface
import { versCanevas } from '../table/vue'; // géométrie de la vue
import { brancherDepot, type Glissee } from '../ui/pontCartes'; // glisser depuis le volet
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { creerFeuilleVoyage, ouvrirVoyage, type FeuilleVoyage } from '../ui/feuilleVoyage'; // la feuille et la fiche en grand
import { remplacerVoyages } from '../state/voyages'; // écriture de la bibliothèque
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresVoyages {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  etat: EtatTable; // état (les voyages y sont)
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // plus petit et plus grand z de tous les objets
  centreVisible: () => { x: number; y: number; largeur: number }; // centre de ce qu'on voit (canevas) et largeur visible
  cadrer: (r: Rect) => void; // zoome la vue sur un rectangle
}

// Ce que rend le module.
export interface VoyagesTable {
  voir: (voyageId: string) => void; // cadre la fiche d'un voyage (la pose d'abord si besoin)
  creer: (nom: string, trace?: TraceVoyage, itineraire?: number[], aCoteDe?: Rect) => void; // crée un voyage (avec un tracé de carte, s'il y en a un), le pose au centre de la vue et le cadre
  redessiner: () => void; // la vue a changé : replace les poignées
  deselectionner: () => void; // clic dans le vide
}

// Un objet dessiné.
interface Dessin {
  el: HTMLElement; // conteneur (position et taille)
  feuille: FeuilleVoyage | null; // la feuille vivante
  source: string; // identité pour la bibliothèque (ne pas se redessiner soi-même)
  edition: HTMLElement | null; // calque d'édition (déplacer, redimensionner)
  fin: HTMLElement | null; // bouton « terminer »
  grip: HTMLElement | null; // poignée de redimensionnement
}

const INTERACTIF = 'input, textarea, button, select, .fp-hex-carte'; // ce qui reçoit le doigt sans déplacer la table

export function initVoyages(f: FournituresVoyages): VoyagesTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  let choisi: string | null = null; // fiche en édition (null = toutes verrouillées)

  const trouver = (id: string | null): ObjetVoyage | undefined => (id === null ? undefined : etat.voyages.find((o) => o.id === id)); // l'objet
  const remplacer = (n: ObjetVoyage): void => { etat.voyages = etat.voyages.map((o) => (o.id === n.id ? n : o)); }; // met à jour un objet
  const zoom = (): number => etat.vue.zoom; // zoom courant

  // Place le conteneur et réduit la feuille à sa taille.
  const placer = (o: ObjetVoyage, d: Dessin): void => {
    const h = hauteurFiche(o); // hauteur affichée
    d.el.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${h}px;z-index:${o.z}`; // place (le repère du monde est déjà zoomé)
    if (d.feuille) { d.feuille.feuille.style.transform = `scale(${o.w / FICHE_L})`; d.feuille.feuille.style.transformOrigin = '0 0'; } // la feuille (1100 unités) remplit la largeur
    const z = zoom(); // les boutons gardent la même taille à l'écran
    const t = table.getBoundingClientRect(); const utile = assezGrand({ w: o.w, h: h }, z, t.width, t.height); // la fiche prend-elle au moins 75 % de la table ?
    d.el.classList.toggle('fiche-inactive', !utile); // trop petite : tout est inactif (infobulles, + et −, états, jets)
    d.el.title = utile ? '' : 'Double-clic : zoomer pour utiliser la fiche';
    if (d.feuille) d.feuille.feuille.inert = !utile; // pas de focus clavier non plus
    d.el.classList.toggle('en-edition', o.id === choisi); // marque
    if (d.edition) {
      d.el.style.outline = o.id === choisi ? `${2 / z}px solid var(--accent)` : ''; // cadre de sélection
      if (d.fin) { d.fin.style.cssText = `width:${44 / z}px;height:${44 / z}px;font-size:${22 / z}px;right:${8 / z}px;top:${8 / z}px;border-width:${2 / z}px`; }
      if (d.grip) { d.grip.style.cssText = `width:${44 / z}px;height:${44 / z}px;font-size:${24 / z}px;right:0;bottom:0`; }
    } else d.el.style.outline = ''; // pas de cadre
  };

  // (Re)construit la feuille d'un voyage posé depuis la bibliothèque.
  const construire = (o: ObjetVoyage, d: Dessin): void => {
    d.feuille?.fermer(false); // ancienne feuille retirée sans réécrire
    d.feuille?.feuille.remove();
    const fiche = voyageDe(o.voyageId); // le voyage
    if (!fiche) { d.feuille = null; return; } // disparu : sera retiré
    const m = creerFeuilleVoyage({ fiche, enregistrer: (x) => { enregistrerVoyage(x, d.source); }, echelle: () => ((trouver(o.id)?.w ?? o.w) / FICHE_L) * zoom() }); // même donnée que le volet ; échelle à l'écran (menus lisibles)
    d.feuille = m; d.el.prepend(m.feuille); // sous le calque d'édition
    placer(o, d); // réduit à la taille
    m.demarrer(); // tailles de police et valeurs calculées
    void document.fonts?.ready.then(() => m.demarrer()); // refait quand la police manuscrite est chargée
  };

  // Entrées du menu radial d'une fiche.
  const entrees = (id: string): EntreeRadial[] => {
    const o = trouver(id); // la fiche
    if (!o) return []; // disparue
    const edition = choisi === id; // déjà en édition ?
    const l: EntreeRadial[] = [];
    if (edition) l.push({ libelle: 'Terminer', signe: '✓', action: () => choisir(null) }); // quitte l'édition
    else l.push({ libelle: 'Placer', signe: '✥', action: () => choisir(id) }); // déplacer, redimensionner
    l.push({ libelle: 'Plein écran', signe: '⤢', action: () => f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) }) }); // zoome sur la fiche
    l.push({ libelle: 'Éditer', signe: '✎', action: () => { const fi = voyageDe(o.voyageId); if (fi) void ouvrirVoyage({ fiche: fi, enregistrer: (x) => { enregistrerVoyage(x, 'dialogue'); } }); } }); // la boîte plein écran
    l.push({ libelle: 'Devant', signe: '▲', action: () => { etat.voyages = ordreFiche(etat.voyages, id, f.zExtremes().max + 1); modifie(); } });
    l.push({ libelle: 'Derrière', signe: '▼', action: () => { etat.voyages = ordreFiche(etat.voyages, id, f.zExtremes().min - 1); modifie(); } });
    l.push({ libelle: 'Retirer', signe: '🗑', danger: true, action: () => { etat.voyages = retirerFiche(etat.voyages, id); if (choisi === id) choisi = null; modifie(); } }); // le voyage reste dans le volet
    return l; // les boutons
  };

  // Calque d'édition : un doigt déplace, deux doigts redimensionnent ; poignée en bas à droite ; ✓ pour terminer.
  const creerEdition = (id: string, d: Dessin): void => {
    const calque = document.createElement('div'); // calque qui recouvre la feuille (elle n'est plus touchable pendant l'édition)
    calque.className = 'fiche-edition';
    const fin = document.createElement('button'); fin.type = 'button'; fin.className = 'fiche-fin'; fin.textContent = '✓'; fin.setAttribute('aria-label', 'Terminer la modification');
    const grip = document.createElement('div'); grip.className = 'fiche-grip'; grip.textContent = '◢'; grip.setAttribute('aria-label', 'Redimensionner');
    calque.append(fin, grip); d.el.append(calque); d.edition = calque; d.fin = fin; d.grip = grip;
    fin.addEventListener('pointerdown', (e) => e.stopPropagation()); fin.addEventListener('click', () => choisir(null));
    const pos = (e: PointerEvent): { x: number; y: number } => { const r = table.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la table
    const doigts = new Map<number, { x: number; y: number }>(); // doigts posés (écran)
    let depart: { o: ObjetVoyage; p: { x: number; y: number }; d: number } | null = null; // état au début du geste
    const commencer = (): void => {
      const o = trouver(id); const [a, b] = [...doigts.values()]; // l'objet, les doigts
      depart = o && a ? { o, p: a, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 } : null; // point de départ
    };
    const maj = (n: ObjetVoyage): void => { remplacer({ ...n, z: trouver(id)?.z ?? n.z }); const o = trouver(id); if (o) placer(o, d); f.sauver(); }; // applique et sauve
    calque.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target === grip) return; // la poignée a son propre geste
      e.stopPropagation(); calque.setPointerCapture(e.pointerId); doigts.set(e.pointerId, pos(e)); commencer(); // un ou deux doigts
    });
    calque.addEventListener('pointermove', (e) => {
      if (!doigts.has(e.pointerId) || !depart) return;
      doigts.set(e.pointerId, pos(e)); // nouvelle position
      if (doigts.size >= 2 && depart.d > 1) { const [a, b] = [...doigts.values()]; maj(pincerFiche(depart.o, Math.hypot(b.x - a.x, b.y - a.y) / depart.d)); } // pincement
      else { const [a] = [...doigts.values()]; maj(deplacerFiche(depart.o, (a.x - depart.p.x) / zoom(), (a.y - depart.p.y) / zoom())); } // glisse
    });
    const lever = (e: PointerEvent): void => { doigts.delete(e.pointerId); commencer(); }; // levé : s'il reste un doigt, il reprend
    calque.addEventListener('pointerup', lever); calque.addEventListener('pointercancel', lever);
    // Poignée : redimensionne en gardant le coin haut gauche.
    let g: { o: ObjetVoyage; x: number; y: number } | null = null;
    grip.addEventListener('pointerdown', (e) => { const o = trouver(id); if (!o || e.button !== 0) return; e.stopPropagation(); grip.setPointerCapture(e.pointerId); g = { o, x: e.clientX, y: e.clientY }; });
    grip.addEventListener('pointermove', (e) => { if (g) maj(redimensionnerFiche(g.o, (e.clientX - g.x) / zoom(), (e.clientY - g.y) / zoom())); });
    const finGrip = (): void => { g = null; }; grip.addEventListener('pointerup', finGrip); grip.addEventListener('pointercancel', finGrip);
  };

  // Crée le dessin d'une fiche posée.
  const creer = (o: ObjetVoyage): Dessin => {
    const el = document.createElement('div'); // conteneur
    el.className = 'objet-fiche objet-voyage'; el.dataset.objetId = o.id; el.dataset.objetType = 'voyage'; // pour le double-clic de la table
    monde.append(el); // sur la table
    const d: Dessin = { el, feuille: null, source: `table:${o.id}`, edition: null, fin: null, grip: null }; // dessin
    el.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest(INTERACTIF)) { e.stopPropagation(); return; } // un champ : on l'édite, la table ne bouge pas
      if (e.button === 0) armerAppuiLong(e, (x, y, pid) => ouvrirRadial(table, x, y, entrees(o.id), pid)); // appui long : menu autour du doigt (la table peut encore se déplacer avant)
    });
    el.addEventListener('contextmenu', (e) => { // clic droit ou appui long natif : menu radial
      if (e.target instanceof Element && e.target.closest('input, textarea')) return; // menu du navigateur dans un champ (copier/coller)
      e.preventDefault(); if (!radialOuvert()) ouvrirRadial(table, e.clientX, e.clientY, entrees(o.id));
    });
    el.addEventListener('focusin', () => { el.classList.add('actif'); }); // la fiche qu'on remplit passe devant (ses menus restent visibles)
    el.addEventListener('focusout', () => { el.classList.remove('actif'); });
    return d;
  };

  // Met tout d'accord avec les données.
  const synchroniser = (): void => {
    const ids = new Set(etat.voyages.map((o) => o.id)); // fiches existantes
    for (const [id, d] of dessins) if (!ids.has(id)) { d.feuille?.fermer(false); d.el.remove(); dessins.delete(id); } // dessins sans objet
    for (const o of etat.voyages) {
      let d = dessins.get(o.id); // dessin existant
      if (!d) { d = creer(o); dessins.set(o.id, d); construire(o, d); } // nouveau
      else placer(o, d); // simple replacement
      if (o.id === choisi && !d.edition) creerEdition(o.id, d); // calque d'édition
      if (o.id !== choisi && d.edition) { d.edition.remove(); d.edition = d.fin = d.grip = null; } // plus d'édition
      placer(o, d); // tailles des boutons
    }
    if (choisi !== null && !ids.has(choisi)) choisi = null; // la sélection a disparu
  };
  const modifie = (): void => { synchroniser(); f.sauver(); }; // après un changement des données
  const choisir = (id: string | null): void => { if (choisi === id) return; choisi = id; synchroniser(); }; // sélection

  // Pose un voyage de la bibliothèque sur la table, au point donné (canevas).
  const poser = (voyageId: string, centre: { x: number; y: number }, largeurVue: number): ObjetVoyage | null => {
    const avant = etat.voyages.length; // nombre avant
    const id = crypto.randomUUID(); // identifiant de l'objet
    etat.voyages = poserVoyage(etat.voyages, id, voyageId, centre, largeurVue, f.zExtremes().max); // pose
    if (etat.voyages.length === avant) { showToast('Trop de fiches sur la table.', 'error'); return null; } // plafond
    modifie(); // dessine et sauve
    return trouver(id) ?? null;
  };

  // Montre la fiche d'un voyage : la cadre si elle est posée, sinon la pose au centre de la vue puis la cadre.
  const voir = (voyageId: string): void => {
    let o = etat.voyages.find((x) => x.voyageId === voyageId);
    if (!o) { const c = f.centreVisible(); o = poser(voyageId, { x: c.x, y: c.y }, c.largeur) ?? undefined; }
    if (o) f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) });
  };

  // Voyage lâché depuis le volet : posé au point de dépôt.
  brancherDepot((c: Glissee, clientX: number, clientY: number) => {
    if (!('voyage' in c)) return; // autre chose : un autre module
    const r = table.getBoundingClientRect(); const v = etat.vue; // table et vue
    poser(c.voyage.voyageId, versCanevas(v, clientX - r.left, clientY - r.top), r.width / v.zoom); // pose
  });

  // Bouton « Nouveau voyage » : crée le voyage (dans la bibliothèque, à la racine), le pose au centre de la vue et le cadre pour qu'on puisse le remplir tout de suite.
  const nouveauVoyage = (nom: string, trace?: TraceVoyage, itineraire?: number[], aCoteDe?: Rect): void => {
    const v = { ...voyageVierge(crypto.randomUUID(), nom, Date.now()), trace: trace ?? null, itineraire: itineraire ?? [] }; // voyage vide, ou avec le tracé dessiné sur la carte
    if (!remplacerVoyages(ajouterVoyage(bibliothequeVoyages(), v), 'table')) showToast("Impossible d'enregistrer le voyage (stockage plein ?).", 'error');
    const c = f.centreVisible(); const w = largeurFicheDepart(c.largeur); // taille de la fiche
    const centre = aCoteDe ? { x: aCoteDe.x + aCoteDe.w + 40 + w / 2, y: aCoteDe.y + hauteurFiche({ w }) / 2 } : { x: c.x, y: c.y }; // à droite de la carte dessinée (pour ne pas la cacher), sinon au centre de ce qu'on voit
    const o = poser(v.id, centre, c.largeur);
    if (o) f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) }); // cadré : la fiche est utilisable
  };

  // Un autre écran a changé un voyage : on redessine les fiches posées (sauf celle qui vient d'écrire) ; un voyage supprimé disparaît.
  surChangementVoyages((source) => {
    const restantes = garderVoyagesExistants(etat.voyages, new Set(bibliothequeVoyages().fiches.map((x) => x.id))); // sans les voyages supprimés
    if (restantes.length !== etat.voyages.length) { etat.voyages = restantes; modifie(); } // retire
    for (const [id, d] of dessins) { const o = trouver(id); if (o && source !== d.source) construire(o, d); } // met à jour les autres copies
  });

  // Clavier : Échap quitte l'édition.
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null; // où on tape
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return; // on écrit : ne pas toucher
    if (document.querySelector('dialog[open]')) return; // une boîte est ouverte
    if (e.key === 'Escape' && choisi) choisir(null); // quitte
  });

  // Les voyages supprimés pendant que le jeu était fermé : on les retire au démarrage.
  etat.voyages = garderVoyagesExistants(etat.voyages, new Set(bibliothequeVoyages().fiches.map((x) => x.id)));
  synchroniser(); // premier dessin
  return { creer: nouveauVoyage, voir, redessiner: () => { for (const o of etat.voyages) { const d = dessins.get(o.id); if (d) placer(o, d); } }, deselectionner: () => choisir(null) };
}
