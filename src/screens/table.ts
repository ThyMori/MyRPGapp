// Écran « Table de jeu » : un canevas infini où l'on pose des notes collantes (phase 1). Glisser le fond déplace la vue, la molette
// ou le pincement zooment. Tout est gardé sur l'appareil ; une table s'exporte et s'importe en fichier JSON.
// La logique (vue, objets, remise en ordre, fichier) est dans src/table/ ; ici il n'y a que le dessin et les gestes.
import { loadCourante, loadTables, saveCourante, saveTables } from '../state/table'; // mémoire locale
import { COULEURS, type CouleurNote, type ObjetTable, type TableJeu } from '../table/model'; // modèle
import { creerNote, deplacer, dupliquerObjet, ecrire, mettreDevant, ordreDeDessin, recolorer, redimensionner, retirer } from '../table/objets'; // objets
import { exporterTable, importerTable, nomDeFichier } from '../table/fichier'; // fichier
import { ajouterTable, dupliquerTable, renommerTable, supprimerTable } from '../table/tables'; // liste des tables
import { borner, centrerSur, deplacer as glisser, facteurMolette, pasDeGrille, pincer, toutVoir, versCanevas, zoomerAutour, type Pt } from '../table/vue'; // vue
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation
import { showToast } from '../ui/toast'; // messages

let tables: TableJeu[] = []; // toutes les tables
let table: TableJeu; // table ouverte
let selection: string | null = null; // identifiant de l'objet sélectionné
let vuesEl = new Map<string, HTMLElement>(); // éléments dessinés, par identifiant d'objet
let minuteurSauvegarde: number | undefined; // sauvegarde différée
let alerteStockage = false; // le message « stockage plein » a déjà été montré
const COULEUR_LIBELLE: Record<CouleurNote, string> = { jaune: 'Jaune', rose: 'Rose', vert: 'Vert', bleu: 'Bleu', orange: 'Orange', blanc: 'Blanc' }; // noms lisibles

// Crée un élément (texte toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (classe) e.className = classe; // classe CSS
  if (texte !== undefined) e.textContent = texte; // texte sûr
  return e;
}

// ───────────── Sauvegarde ─────────────

// Enregistre tout de suite (la table ouverte et la liste).
function sauverMaintenant(): void {
  window.clearTimeout(minuteurSauvegarde); // plus rien en attente
  minuteurSauvegarde = undefined; // libre
  table.modifieLe = Date.now(); // date de modification
  const ok = saveTables(tables) && saveCourante(table.id); // écrit
  if (!ok && !alerteStockage) { alerteStockage = true; showToast("Stockage de l'appareil plein ou bloqué : la table n'est pas enregistrée. Exporte-la.", 'error'); } // prévient une fois
}

// Enregistre dans une demi-seconde (regroupe les frappes et les gestes).
function sauver(): void {
  if (minuteurSauvegarde !== undefined) return; // déjà prévu
  minuteurSauvegarde = window.setTimeout(sauverMaintenant, 500); // différé
}

// ───────────── Dessin ─────────────

// Dimensions de la surface (0 tant que l'écran est caché).
function taille(): { w: number; h: number } {
  const s = byId('tb-surface'); // surface
  return { w: s.clientWidth, h: s.clientHeight }; // largeur et hauteur
}

// Applique la vue : déplacement et échelle du canevas, grille de fond, pourcentage.
function appliquerVue(): void {
  const v = table.vue; // vue courante
  const s = byId('tb-surface'); // surface
  byId('tb-monde').style.transform = `translate(${v.tx}px, ${v.ty}px) scale(${v.zoom})`; // transformation du canevas
  const pas = pasDeGrille(v.zoom); // pas de la grille
  s.style.setProperty('--tb-pas', `${pas}px`); // taille des carreaux
  s.style.setProperty('--tb-x', `${v.tx}px`); // décalage horizontal de la grille
  s.style.setProperty('--tb-y', `${v.ty}px`); // décalage vertical
  byId('tb-zoom').textContent = `${Math.round(v.zoom * 100)} %`; // pourcentage
}

// Place un objet à l'écran d'après son état.
function placer(e: HTMLElement, o: ObjetTable): void {
  e.style.left = `${o.x}px`; // abscisse
  e.style.top = `${o.y}px`; // ordonnée
  e.style.width = `${o.w}px`; // largeur
  e.style.height = `${o.h}px`; // hauteur
  e.style.zIndex = String(Math.round(o.z)); // empilement
}

// Retrouve l'objet d'un identifiant.
function objet(id: string): ObjetTable | undefined {
  return table.objets.find((o) => o.id === id); // trouvé ou non
}

// Fabrique l'élément d'une note : poignée (en haut), texte, coin pour redimensionner.
function fabriquerNote(o: ObjetTable): HTMLElement {
  const e = el('div', 'tb-objet'); // objet
  e.dataset.id = o.id; // identifiant
  e.append(el('div', 'tb-tete')); // poignée pour déplacer
  if (o.type === 'sticky') {
    e.classList.add('tb-note'); // note
    e.dataset.couleur = o.couleur; // couleur
    const t = el('textarea', 'tb-texte'); // zone de texte
    t.value = o.texte; // contenu
    t.maxLength = 5000; // limite
    t.setAttribute('aria-label', 'Texte de la note'); // accessibilité
    t.placeholder = 'Écris ici…'; // indice
    t.spellcheck = false; // pas de soulignement rouge sur une table de jeu
    t.addEventListener('input', () => { table.objets = ecrire(table.objets, o.id, t.value); sauver(); }); // enregistre la frappe sans tout redessiner
    t.addEventListener('focus', () => choisir(o.id)); // écrire sélectionne
    e.append(t); // zone de texte
    e.append(el('div', 'tb-coin')); // coin de redimensionnement
  } else {
    e.classList.add('tb-inconnu'); // objet d'un type inconnu
    e.append(el('p', 'tb-inconnu-texte', `Objet « ${o.typeOrigine} » : ta version de l'app ne sait pas encore l'afficher. Il est gardé tel quel.`)); // explication
  }
  placer(e, o); // place
  return e;
}

// Redessine tous les objets (changement de table, ajout, suppression…).
function rendre(): void {
  const monde = byId('tb-monde'); // canevas
  monde.replaceChildren(); // vide
  vuesEl = new Map(); // oublie les anciens éléments
  for (const o of ordreDeDessin(table.objets)) {
    const e = fabriquerNote(o); // élément
    vuesEl.set(o.id, e); // mémorise
    monde.append(e); // ajoute
  }
  if (selection && !objet(selection)) selection = null; // la sélection a disparu
  majSelection(); // état de la sélection
  byId('tb-vide').hidden = table.objets.length > 0; // indice de table vide
  appliquerVue(); // vue
}

// Met à jour l'apparence de la sélection et la barre d'outils.
function majSelection(): void {
  for (const [id, e] of vuesEl) e.classList.toggle('selectionne', id === selection); // contour
  const o = selection ? objet(selection) : undefined; // objet sélectionné
  byId('tb-selection').hidden = !o; // barre visible seulement avec une sélection
  for (const b of Array.from(byId('tb-couleurs').children) as HTMLElement[]) {
    b.hidden = o?.type !== 'sticky'; // les couleurs ne concernent que les notes
    b.setAttribute('aria-pressed', String(o?.type === 'sticky' && o.couleur === b.dataset.couleur)); // couleur actuelle
  }
}

// Sélectionne un objet et le met dessus.
function choisir(id: string | null): void {
  if (id && id !== selection) {
    const avant = table.objets; // ordre actuel
    table.objets = mettreDevant(table.objets, id); // dessus
    if (table.objets !== avant) { const o = objet(id); const e = vuesEl.get(id); if (o && e) e.style.zIndex = String(Math.round(o.z)); sauver(); } // met à jour l'empilement sans tout redessiner
  }
  selection = id; // nouvelle sélection
  majSelection(); // montre
}

// ───────────── Actions sur les objets ─────────────

// Ajoute une note au milieu de ce qu'on voit.
function ajouterNote(): void {
  const { w, h } = taille(); // surface visible
  const c = versCanevas(table.vue, (w || 600) / 2, (h || 400) / 2); // centre de la vue, en unités du canevas
  const decalage = (table.objets.length % 6) * 18; // chaque note neuve est un peu décalée : on les distingue
  const n = creerNote(table.objets, c.x + decalage, c.y + decalage, couleurChoisie()); // note neuve
  table.objets = [...table.objets, n]; // ajoutée
  selection = n.id; // sélectionnée
  rendre(); // redessine
  sauver(); // enregistre
  vuesEl.get(n.id)?.querySelector('textarea')?.focus({ preventScroll: true }); // prête à écrire
}

// Couleur de la dernière note utilisée (jaune au départ), pour que les notes neuves se ressemblent si on le veut.
let derniereCouleur: CouleurNote = 'jaune';
function couleurChoisie(): CouleurNote {
  return derniereCouleur; // dernière couleur choisie
}

// Change la couleur de la note sélectionnée.
function colorier(c: CouleurNote): void {
  if (!selection) return; // rien de sélectionné
  derniereCouleur = c; // retenue pour les prochaines
  table.objets = recolorer(table.objets, selection, c); // couleur
  const e = vuesEl.get(selection); // élément
  if (e) e.dataset.couleur = c; // apparence
  majSelection(); // état des pastilles
  sauver(); // enregistre
}

// Supprime l'objet sélectionné (en demandant confirmation s'il contient du texte ou s'il est d'un type inconnu).
function supprimerSelection(): void {
  const o = selection ? objet(selection) : undefined; // objet
  if (!o) return; // rien
  const important = o.type === 'inconnu' || (o.type === 'sticky' && o.texte.trim() !== ''); // il y a quelque chose à perdre
  if (important && !window.confirm(o.type === 'inconnu' ? 'Supprimer cet objet ? Ta version de l\'app ne sait pas le recréer.' : 'Supprimer cette note ?')) return; // refus
  table.objets = retirer(table.objets, o.id); // retirée
  selection = null; // plus de sélection
  rendre(); // redessine
  sauver(); // enregistre
}

// Duplique l'objet sélectionné.
function dupliquerSelection(): void {
  if (!selection) return; // rien
  const copie = dupliquerObjet(table.objets, selection); // copie
  if (!copie) return; // inconnu
  table.objets = [...table.objets, copie]; // ajoutée
  selection = copie.id; // sélectionnée
  rendre(); // redessine
  sauver(); // enregistre
}

// ───────────── Gestes ─────────────

// Gestes sur le fond : un doigt ou une souris déplace la vue, deux doigts déplacent et zooment.
function initGestesFond(): void {
  const surface = byId('tb-surface'); // surface
  const doigts = new Map<number, Pt>(); // pointeurs posés sur le fond
  let depart: { v: typeof table.vue; a: Pt; b: Pt; ida: number; idb: number } | null = null; // état du pincement
  let deplace = 0; // distance parcourue par un seul pointeur (distingue un tap d'un glissement)

  surface.addEventListener('pointerdown', (e) => {
    const surObjet = (e.target as HTMLElement).closest('.tb-objet') !== null; // le doigt est sur une note
    if ((e.target as HTMLElement).closest('.tb-selection')) return; // la barre de sélection gère ses boutons
    if (surObjet && doigts.size === 0) return; // un premier doigt sur une note : c'est la note qui répond ; un second doigt, lui, peut pincer
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return; // clic droit : rien
    surface.setPointerCapture(e.pointerId); // on suit ce pointeur même hors de la surface
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); // note sa place
    if (doigts.size === 1) deplace = 0; // début d'un geste
    if (doigts.size === 2) { // deuxième doigt : pincement
      const [[ida, a], [idb, b]] = [...doigts.entries()]; // les deux doigts
      depart = { v: { ...table.vue }, a: { ...a }, b: { ...b }, ida, idb }; // état de départ
      deplace = 1e9; // ce n'est plus un tap
    }
    surface.classList.add('tb-attrape'); // curseur « main fermée »
    (document.activeElement as HTMLElement | null)?.blur?.(); // sort de la zone de texte
  });

  surface.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId); // ancienne place
    if (!avant) return; // pas un pointeur du fond
    const maintenant = { x: e.clientX, y: e.clientY }; // nouvelle place
    doigts.set(e.pointerId, maintenant); // mémorise
    if (depart && doigts.size >= 2) { // pincement
      const a = doigts.get(depart.ida); // premier doigt
      const b = doigts.get(depart.idb); // second doigt
      if (a && b) { table.vue = pincer(depart.v, depart.a, depart.b, a, b); appliquerVue(); sauver(); } // zoom + déplacement
      return;
    }
    deplace += Math.abs(maintenant.x - avant.x) + Math.abs(maintenant.y - avant.y); // distance
    table.vue = glisser(table.vue, maintenant.x - avant.x, maintenant.y - avant.y); // déplace la vue
    appliquerVue(); // montre
    sauver(); // enregistre
  });

  const fin = (e: PointerEvent) => {
    if (!doigts.has(e.pointerId)) return; // pas à nous
    doigts.delete(e.pointerId); // lève le doigt
    if (doigts.size === 0 && deplace < 6 && e.type === 'pointerup') { choisir(null); } // simple tap sur le fond : désélectionne
    if (depart && doigts.size < 2) depart = null; // fin du pincement ; le doigt restant continue à déplacer
    if (doigts.size === 0) surface.classList.remove('tb-attrape'); // curseur normal
  };
  surface.addEventListener('pointerup', fin); // doigt levé
  surface.addEventListener('pointercancel', fin); // geste interrompu par le système

  // Molette : zoom autour du curseur (Ctrl + molette ou pincement du pavé tactile : plus sensible). Une note qui défile garde sa molette.
  surface.addEventListener('wheel', (e) => {
    const cible = e.target as HTMLElement; // élément sous le curseur
    if (!e.ctrlKey && cible.tagName === 'TEXTAREA' && cible.scrollHeight > cible.clientHeight) return; // la note défile
    e.preventDefault(); // pas de défilement ni de zoom de la page
    const r = surface.getBoundingClientRect(); // position de la surface
    table.vue = zoomerAutour(table.vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), e.clientX - r.left, e.clientY - r.top); // zoom
    appliquerVue(); // montre
    sauver(); // enregistre
  }, { passive: false });
}

// Gestes sur les objets (délégués au canevas) : déplacer par la poignée, redimensionner par le coin, sélectionner au toucher.
function initGestesObjets(): void {
  const monde = byId('tb-monde'); // canevas
  let geste: { mode: 'deplacer' | 'taille'; id: string; x: number; y: number; pointeur: number } | null = null; // geste en cours

  monde.addEventListener('pointerdown', (e) => {
    const cible = e.target as HTMLElement; // élément touché
    const e0 = cible.closest<HTMLElement>('.tb-objet'); // objet touché
    if (!e0?.dataset.id) return; // pas un objet
    const id = e0.dataset.id; // identifiant
    choisir(id); // sélectionne et met dessus
    const mode = cible.closest('.tb-coin') ? 'taille' : cible.closest('.tb-tete, .tb-inconnu-texte') ? 'deplacer' : null; // poignée touchée
    if (!mode) return; // le texte : la zone de texte gère (curseur, sélection)
    e.preventDefault(); // pas de sélection de texte pendant le geste
    e.stopPropagation(); // le fond ne doit pas bouger
    (document.activeElement as HTMLElement | null)?.blur?.(); // ferme le clavier
    cible.setPointerCapture(e.pointerId); // suit le pointeur
    geste = { mode, id, x: e.clientX, y: e.clientY, pointeur: e.pointerId }; // départ
  });

  monde.addEventListener('pointermove', (e) => {
    if (!geste || e.pointerId !== geste.pointeur) return; // pas notre geste
    const dx = (e.clientX - geste.x) / table.vue.zoom; // déplacement en unités du canevas
    const dy = (e.clientY - geste.y) / table.vue.zoom; // idem
    geste.x = e.clientX; // nouvelle référence
    geste.y = e.clientY; // idem
    table.objets = geste.mode === 'deplacer' ? deplacer(table.objets, geste.id, dx, dy) : redimensionner(table.objets, geste.id, dx, dy); // applique
    const o = objet(geste.id); // objet modifié
    const el0 = vuesEl.get(geste.id); // élément
    if (o && el0) placer(el0, o); // met à jour sans tout redessiner
    sauver(); // enregistre
  });

  const fin = (e: PointerEvent) => {
    if (geste && e.pointerId === geste.pointeur) geste = null; // geste terminé
  };
  monde.addEventListener('pointerup', fin); // fin
  monde.addEventListener('pointercancel', fin); // interrompu
}

// ───────────── Tables ─────────────

// Remplit la liste déroulante des tables.
function remplirListe(): void {
  const s = byId<HTMLSelectElement>('tb-liste'); // liste
  s.replaceChildren(...tables.map((t) => { const o = el('option', undefined, t.nom || 'Sans nom'); o.value = t.id; return o; })); // une option par table
  s.value = table.id; // table ouverte
}

// Ouvre une table.
function ouvrir(id: string): void {
  const t = tables.find((x) => x.id === id); // table demandée
  if (!t) return; // inconnue
  if (table) sauverMaintenant(); // enregistre l'ancienne
  table = t; // nouvelle table
  selection = null; // plus de sélection
  saveCourante(t.id); // mémorise
  remplirListe(); // liste
  placerSiNeuve(); // vue centrée si la table est neuve
  rendre(); // dessine
}

// Une table encore vierge (aucun objet, vue d'origine) est centrée sur l'origine plutôt que collée en haut à gauche.
function placerSiNeuve(): void {
  const { w, h } = taille(); // taille visible
  const v = table.vue; // vue
  if (w > 0 && !table.objets.length && v.tx === 0 && v.ty === 0 && v.zoom === 1) table.vue = centrerSur(0, 0, 1, w, h); // centre
}

// Nouvelle table.
function nouvelleTable(): void {
  const nom = window.prompt('Nom de la nouvelle table :', 'Table'); // demande le nom
  if (nom === null) return; // annulé
  const r = ajouterTable(tables, nom, Date.now()); // ajoute
  if (!r) { showToast('Trop de tables (50 au plus).', 'error'); return; } // limite
  tables = r.tables; // liste à jour
  ouvrir(r.table.id); // l'ouvre
  sauverMaintenant(); // enregistre
}

// Renomme la table ouverte.
function renommer(): void {
  const nom = window.prompt('Nouveau nom de la table :', table.nom); // demande le nom
  if (nom === null) return; // annulé
  tables = renommerTable(tables, table.id, nom, Date.now()); // renommée
  table = tables.find((t) => t.id === table.id) ?? table; // table à jour
  remplirListe(); // liste
  sauverMaintenant(); // enregistre
}

// Duplique la table ouverte.
function dupliquer(): void {
  const r = dupliquerTable(tables, table.id, Date.now()); // copie
  if (!r) { showToast('Trop de tables (50 au plus).', 'error'); return; } // limite
  tables = r.tables; // liste à jour
  ouvrir(r.table.id); // l'ouvre
  sauverMaintenant(); // enregistre
  showToast(`Copie créée : ${r.table.nom}.`, 'ok'); // prévient
}

// Supprime la table ouverte (après confirmation).
function supprimer(): void {
  if (!window.confirm(`Supprimer la table « ${table.nom} » et ses ${table.objets.length} objet(s) ? C'est définitif (pense à l'exporter avant).`)) return; // refus
  const id = table.id; // table à supprimer
  tables = supprimerTable(tables, id, Date.now()); // liste sans elle
  ouvrir(tables[0].id); // ouvre la première
  sauverMaintenant(); // enregistre
}

// Télécharge la table ouverte en fichier JSON.
function exporter(): void {
  sauverMaintenant(); // le fichier reflète l'état actuel
  const blob = new Blob([exporterTable(table, Date.now())], { type: 'application/json;charset=utf-8' }); // contenu
  const url = URL.createObjectURL(blob); // adresse temporaire
  const a = el('a'); // lien de téléchargement
  a.href = url; // adresse
  a.download = nomDeFichier(table); // nom
  document.body.append(a); // dans la page (certains navigateurs l'exigent)
  a.click(); // lance
  a.remove(); // nettoie
  window.setTimeout(() => URL.revokeObjectURL(url), 2000); // libère l'adresse
}

// Importe un fichier de table : une nouvelle table s'ajoute, rien n'est écrasé.
async function importer(fichier: File): Promise<void> {
  const lu = importerTable(await fichier.text(), Date.now()); // lecture
  if (!lu.ok) { showToast(lu.erreur, 'error'); return; } // refusé
  const r = ajouterTable(tables, lu.table.nom, Date.now(), lu.table.id); // fait de la place avec un nom libre
  if (!r) { showToast('Trop de tables (50 au plus).', 'error'); return; } // limite
  const importee = { ...lu.table, nom: r.table.nom }; // table lue, sous le nom libre
  tables = r.tables.map((t) => (t.id === importee.id ? importee : t)); // met la table lue à la place de la table vide
  ouvrir(importee.id); // l'ouvre
  sauverMaintenant(); // enregistre
  showToast(`Table « ${importee.nom} » importée (${importee.objets.length} objet(s)).`, 'ok'); // prévient
}

// ───────────── Démarrage ─────────────

// Branche l'écran « Table de jeu ».
export function initTable(): void {
  tables = loadTables(); // tables enregistrées
  if (!tables.length) tables = ajouterTable([], 'Table', Date.now())!.tables; // première table
  const voulue = loadCourante(); // dernière table ouverte
  table = tables.find((t) => t.id === voulue) ?? tables[0]; // sinon la première
  remplirListe(); // liste

  // Pastilles de couleur de la barre de sélection.
  const couleurs = byId('tb-couleurs'); // zone des pastilles
  for (const c of COULEURS) {
    const b = el('button', 'tb-pastille'); // pastille
    b.type = 'button'; // pas un bouton de formulaire
    b.dataset.couleur = c; // couleur
    b.setAttribute('aria-label', `Couleur ${COULEUR_LIBELLE[c]}`); // accessibilité
    b.addEventListener('click', () => colorier(c)); // applique
    couleurs.append(b); // ajoute
  }

  byId('tb-ajouter').addEventListener('click', ajouterNote); // + Note
  byId('tb-supprimer').addEventListener('click', supprimerSelection); // supprimer la note
  byId('tb-dupliquer').addEventListener('click', dupliquerSelection); // dupliquer la note
  byId('tb-tout').addEventListener('click', () => { const { w, h } = taille(); table.vue = toutVoir(table.objets, w, h); appliquerVue(); sauver(); }); // tout voir
  byId('tb-zoom').addEventListener('click', () => { const { w, h } = taille(); const c = versCanevas(table.vue, w / 2, h / 2); table.vue = centrerSur(c.x, c.y, 1, w, h); appliquerVue(); sauver(); }); // retour à 100 %
  byId<HTMLSelectElement>('tb-liste').addEventListener('change', (e) => ouvrir((e.target as HTMLSelectElement).value)); // change de table
  byId('tb-nouvelle').addEventListener('click', nouvelleTable); // nouvelle table
  byId('tb-renommer').addEventListener('click', renommer); // renommer
  byId('tb-dupliquer-table').addEventListener('click', dupliquer); // dupliquer la table
  byId('tb-supprimer-table').addEventListener('click', supprimer); // supprimer la table
  byId('tb-exporter').addEventListener('click', exporter); // exporter
  const fichier = byId<HTMLInputElement>('tb-fichier'); // choix de fichier caché
  byId('tb-importer').addEventListener('click', () => fichier.click()); // ouvre le sélecteur
  fichier.addEventListener('change', () => { const f = fichier.files?.[0]; fichier.value = ''; if (f) void importer(f); }); // importe

  const menuTables = document.querySelector<HTMLDetailsElement>('.tb-tables'); // menu Tables
  menuTables?.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.tb-tables-menu button')) menuTables.open = false; }); // se referme après un choix
  byId('tb-surface').addEventListener('pointerdown', () => { if (menuTables) menuTables.open = false; }); // et quand on touche la table

  initGestesFond(); // gestes sur le fond
  initGestesObjets(); // gestes sur les objets

  // Clavier : Suppr efface la note sélectionnée (hors zone de texte), Échap désélectionne.
  document.addEventListener('keydown', (e) => {
    if (byId('screen-table').hidden) return; // écran caché
    const dansTexte = (e.target as HTMLElement | null)?.closest('textarea, input, select') !== null; // on écrit
    if (e.key === 'Escape' && dansTexte && (e.target as HTMLElement).tagName === 'TEXTAREA') { (e.target as HTMLElement).blur(); return; } // Échap quitte la saisie
    if (dansTexte) return; // pas de raccourci pendant la saisie
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); supprimerSelection(); } // supprime
    else if (e.key === 'Escape') choisir(null); // désélectionne
  });

  // Une fenêtre redimensionnée ou un écran qui s'affiche : on remet la vue au propre.
  new ResizeObserver(() => { if (!byId('screen-table').hidden) appliquerVue(); }).observe(byId('tb-surface')); // suit la taille
  window.addEventListener('pagehide', sauverMaintenant); // enregistre en quittant
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sauverMaintenant(); }); // et en passant en arrière-plan

  onScreenShown('table', () => { placerSiNeuve(); table.vue = borner(table.vue); rendre(); }); // à l'affichage : centre une table neuve et dessine
}
