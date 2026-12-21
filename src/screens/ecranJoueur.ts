// La fenêtre joueur : une table à elle, où arrivent les copies masquées envoyées par le MJ. Les joueurs la déplacent, la zooment et réarrangent les éléments
// sans jamais toucher à la table du MJ (rien ne repart vers lui, sauf « bonjour » à l'ouverture).
import { CANAL, appliquerMsg, nettoyerDisposition, nettoyerMsgMj, placeDepart, redimensionnerPlace, type ElementJoueur, type Place } from '../table/ecranJoueur'; // protocole et places
import { deplacer, facteurMolette, pincer, vueDepart, zoomerAutour, versCanevas, type Pt, type Vue } from '../table/vue'; // géométrie de la vue
import { loadJson, saveJson } from '../state/storage'; // stockage local
import { el } from '../ui/dom'; // création d'éléments

const CLE_PLACES = 'joueur-places'; // clé de la disposition
const CLE_VUE = 'joueur-vue'; // clé de la vue

// Monte la fenêtre joueur à la place de la table du MJ.
export function initEcranJoueur(): void {
  document.title = 'MyRPGapp — Écran joueur'; // titre de la fenêtre
  document.querySelector<HTMLElement>('#app')?.style.setProperty('display', 'none'); // on cache la table du MJ
  const racine = el('div', 'joueur'); // racine
  const table = el('div', 'joueur-table'); // zone de la table
  const monde = el('div', 'joueur-monde'); // repère du canevas
  const etatLigne = el('div', 'joueur-etat', 'En attente du MJ…'); // message quand rien n'est envoyé
  const barre = el('div', 'joueur-barre'); // petits boutons
  const btnTout = el('button', 'btn', 'Tout voir'); btnTout.type = 'button'; // cadre tous les éléments
  const btnPlein = el('button', 'btn', 'Plein écran'); btnPlein.type = 'button'; // plein écran
  barre.append(btnTout, btnPlein); table.append(monde); racine.append(table, etatLigne, barre); document.body.append(racine); // assemble

  let elements: ElementJoueur[] = []; // ce que le MJ a envoyé
  let places: Record<string, Place> = nettoyerDisposition(loadJson(CLE_PLACES)); // où le joueur a posé chaque élément
  const v0 = loadJson(CLE_VUE) as Partial<Vue> | undefined; // vue mémorisée
  let vue: Vue = v0 && Number.isFinite(v0.zoom) && Number.isFinite(v0.tx) && Number.isFinite(v0.ty) ? { tx: Number(v0.tx), ty: Number(v0.ty), zoom: Number(v0.zoom) } : vueDepart(); // vue de départ
  const dessins = new Map<string, { div: HTMLElement; img: HTMLImageElement; maj: number }>(); // éléments dessinés
  let minuteur: number | undefined; // sauvegarde différée
  const sauver = (): void => { window.clearTimeout(minuteur); minuteur = window.setTimeout(() => { void saveJson(CLE_PLACES, places); void saveJson(CLE_VUE, vue); }, 300); }; // mémorise un peu plus tard
  const zMax = (): number => Object.values(places).reduce((m, p) => Math.max(m, p.z), 0) + 1; // un z devant tout

  const appliquerVue = (): void => { monde.style.transform = `translate(${vue.tx}px, ${vue.ty}px) scale(${vue.zoom})`; }; // la vue
  const zone = (): { x: number; y: number; w: number; h: number } => { const r = table.getBoundingClientRect(); const a = versCanevas(vue, 0, 0); return { x: a.x, y: a.y, w: r.width / vue.zoom, h: r.height / vue.zoom }; }; // partie visible, en repère du canevas

  // Dessine les éléments d'après la liste et les places.
  const dessiner = (): void => {
    const ids = new Set(elements.map((e) => e.id)); // éléments présents
    for (const [id, d] of dessins) if (!ids.has(id)) { d.div.remove(); dessins.delete(id); } // retire les disparus
    elements.forEach((e, rang) => {
      if (!places[e.id]) places[e.id] = placeDepart(rang, zone(), e.w, e.h, zMax()); // nouveau : posé au centre
      const p = places[e.id]; // sa place
      let d = dessins.get(e.id); // son dessin
      if (!d) {
        const div = el('div', 'joueur-el'); div.dataset.id = e.id; // conteneur
        const img = el('img', 'joueur-img'); img.draggable = false; img.alt = e.nom; // image
        const poignee = el('div', 'joueur-poignee'); poignee.setAttribute('aria-label', 'Agrandir ou réduire'); // coin pour redimensionner
        div.append(img, poignee); monde.append(div); d = { div, img, maj: -1 }; dessins.set(e.id, d); brancherElement(e.id, div, poignee); // gestes
      }
      if (d.maj !== e.maj) { d.img.src = e.image; d.img.alt = e.nom; d.maj = e.maj; } // nouvelle image (brouillard changé…)
      d.div.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${(p.w * e.h) / e.w}px;z-index:${p.z}`; // place
    });
    etatLigne.hidden = elements.length > 0; // le message disparaît dès qu'il y a quelque chose
  };

  // Gestes d'un élément : glisser = le déplacer ; poignée = redimensionner ; double-clic = devant.
  function brancherElement(id: string, div: HTMLElement, poignee: HTMLElement): void {
    let depart: { px: number; py: number; p: Place } | null = null; // début du geste
    let mode: 'deplacer' | 'taille' | null = null; // quel geste
    const debut = (m: 'deplacer' | 'taille') => (e: PointerEvent): void => {
      if (e.button !== 0 || !e.isPrimary) return; // un seul doigt : un second doigt pince la table
      e.stopPropagation(); // la table ne bouge pas
      (m === 'taille' ? poignee : div).setPointerCapture(e.pointerId); // on suit le doigt
      mode = m; depart = { px: e.clientX, py: e.clientY, p: places[id] }; // départ
      if (m === 'deplacer') { places[id] = { ...places[id], z: zMax() }; dessiner(); } // passe devant
    };
    div.addEventListener('pointerdown', debut('deplacer')); poignee.addEventListener('pointerdown', (e) => { e.stopPropagation(); debut('taille')(e); });
    const bouge = (e: PointerEvent): void => {
      if (!depart || !mode) return; // pas de geste
      const dx = (e.clientX - depart.px) / vue.zoom, dy = (e.clientY - depart.py) / vue.zoom; // déplacement en repère du canevas
      places[id] = mode === 'deplacer' ? { ...depart.p, x: depart.p.x + dx, y: depart.p.y + dy } : redimensionnerPlace(depart.p, depart.p.w + dx); // nouvelle place
      dessiner(); sauver(); // redessine et mémorise
    };
    for (const cible of [div, poignee]) { cible.addEventListener('pointermove', bouge); cible.addEventListener('pointerup', () => { depart = null; mode = null; }); cible.addEventListener('pointercancel', () => { depart = null; mode = null; }); } // fin
  }

  // Cadre tous les éléments dans la fenêtre.
  const toutVoir = (): void => {
    const ps = elements.map((e) => ({ p: places[e.id], h: places[e.id] ? (places[e.id].w * e.h) / e.w : 0 })).filter((q) => q.p); // rectangles
    if (ps.length === 0) return; // rien à cadrer
    const x0 = Math.min(...ps.map((q) => q.p.x)), y0 = Math.min(...ps.map((q) => q.p.y)); // coin haut gauche
    const x1 = Math.max(...ps.map((q) => q.p.x + q.p.w)), y1 = Math.max(...ps.map((q) => q.p.y + q.h)); // coin bas droit
    const r = table.getBoundingClientRect(); const marge = 40; // fenêtre et marge
    const zoom = Math.min(4, Math.max(0.1, Math.min((r.width - 2 * marge) / Math.max(1, x1 - x0), (r.height - 2 * marge) / Math.max(1, y1 - y0)))); // zoom qui tient
    vue = { zoom, tx: r.width / 2 - ((x0 + x1) / 2) * zoom, ty: r.height / 2 - ((y0 + y1) / 2) * zoom }; // centré
    appliquerVue(); sauver(); // applique
  };
  btnTout.addEventListener('click', toutVoir); // bouton « Tout voir »
  btnPlein.addEventListener('click', () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); }); // plein écran

  // La table : glisser = déplacer la vue ; molette = zoom ; deux doigts = pincer.
  const pointeurs = new Map<number, Pt>(); // doigts posés
  let pince: { v: Vue; a: Pt; b: Pt } | null = null; // pincement en cours
  table.addEventListener('pointerdown', (e) => {
    table.setPointerCapture(e.pointerId); pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY }); // retient
    if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; pince = { v: vue, a, b }; } // début de pincement
  });
  table.addEventListener('pointermove', (e) => {
    const avant = pointeurs.get(e.pointerId); if (!avant) return; // pas posé
    const ici = { x: e.clientX, y: e.clientY }; pointeurs.set(e.pointerId, ici); // nouvelle position
    if (pointeurs.size >= 2 && pince) { const [a, b] = [...pointeurs.values()]; vue = pincer(pince.v, pince.a, pince.b, a, b); } // pincement
    else if (pointeurs.size === 1) vue = deplacer(vue, ici.x - avant.x, ici.y - avant.y); // glisse
    appliquerVue(); sauver(); // applique
  });
  const lever = (e: PointerEvent): void => { pointeurs.delete(e.pointerId); pince = null; }; // doigt levé
  table.addEventListener('pointerup', lever); table.addEventListener('pointercancel', lever); // levé ou interrompu
  table.addEventListener('wheel', (e) => { e.preventDefault(); const r = table.getBoundingClientRect(); vue = zoomerAutour(vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), e.clientX - r.left, e.clientY - r.top); appliquerVue(); sauver(); }, { passive: false }); // zoom
  table.addEventListener('contextmenu', (e) => e.preventDefault()); // pas de menu du navigateur
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // pas de zoom de page

  // Le canal : on dit bonjour, le MJ renvoie tout ; ensuite il envoie les changements.
  if (typeof BroadcastChannel === 'undefined') { etatLigne.textContent = "Ce navigateur ne permet pas l'écran joueur."; } else {
    const canal = new BroadcastChannel(CANAL); // canal entre fenêtres
    canal.addEventListener('message', (ev) => {
      const m = nettoyerMsgMj(ev.data); if (!m) return; // message incompris : ignoré
      elements = appliquerMsg(elements, m); // met à jour la liste
      dessiner(); sauver(); // redessine
    });
    canal.postMessage({ t: 'bonjour' }); // « envoie-moi tout »
  }
  appliquerVue(); dessiner(); // premier dessin
}
