// La fenêtre joueur : une table à elle, où arrivent les copies masquées envoyées par le MJ. Les joueurs la déplacent, la zooment et réarrangent les éléments
// sans jamais toucher à la table du MJ (rien ne repart vers lui, sauf « bonjour » à l'ouverture).
import { CANAL, appliquerMsg, nettoyerDisposition, nettoyerMsgMj, placeDepart, redimensionnerPlace, type ElementJoueur, type JetonJoueur, type Place } from '../table/ecranJoueur'; // protocole et places
import { deplacer, facteurMolette, pincer, vueDepart, zoomerAutour, versCanevas, type Pt, type Vue } from '../table/vue'; // géométrie de la vue
import { loadJson, saveJson } from '../state/storage'; // stockage local
import { el } from '../ui/dom'; // création d'éléments
import { creerChatJoueur } from './chatJoueur'; // chat et dés
import { ouvrirFiche } from '../ui/ficheAnneau'; // fiche en grand
import { surLancerCompetence } from '../ui/lancerFiche'; // jet d'une compétence depuis la fiche
import { desJetAnneau, evaluerJetAnneau, modeAutomatique, parametresJet } from '../pj/jetAnneau'; // règles du jet
import { rngSur } from '../table/des'; // hasard sûr
import type { FicheAnneau } from '../pj/anneau'; // fiche
import type { MsgJoueur } from '../table/ecranJoueur'; // messages vers le MJ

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
  const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANAL); // canal entre fenêtres
  const chat = creerChatJoueur((m: MsgJoueur) => canal?.postMessage(m)); // chat et dés
  const zoneFiches = el('div', 'joueur-fiches'); // un bouton par PJ autorisé : sa fiche
  barre.append(zoneFiches, btnTout, btnPlein, chat.bouton); table.append(monde); racine.append(table, etatLigne, barre, chat.panneau, chat.des); document.body.append(racine); // assemble

  let fiches: FicheAnneau[] = []; // les fiches des PJ autorisés
  let ficheOuverte: string | null = null; // fiche ouverte en grand (le MJ ne l'écrase pas pendant qu'on la modifie)
  const boutonsFiches = (): void => {
    zoneFiches.replaceChildren(...fiches.map((fi) => { // un bouton par PJ
      const b = el('button', 'btn', `Fiche · ${fi.nom.trim() || 'Sans nom'}`); b.type = 'button'; // texte sûr
      b.addEventListener('click', () => {
        if (ficheOuverte !== null) return; // déjà une fiche ouverte
        ficheOuverte = fi.id; const copie = structuredClone(fi); // on travaille sur une copie
        void ouvrirFiche({ fiche: copie, enregistrer: (m) => canal?.postMessage({ t: 'fiche', fiche: m } satisfies MsgJoueur) }).then(() => { ficheOuverte = null; }); // chaque changement part chez le MJ
      });
      return b;
    }));
  };
  surLancerCompetence((fiche, id) => { // clic sur une compétence : le jet va dans le chat, dit par ce PJ
    const p = parametresJet(fiche, id); if (!p) return;
    const auto = modeAutomatique(p.favorite, 'normal'); // dé du Destin favorisé si compétence favorite
    const note = [auto.note, ...(p.notes ?? [])].filter((n): n is string => !!n).join(' · ') || null; // explications
    const lances = desJetAnneau(p.rang + (p.desEnPlus ?? 0), auto.mode, rngSur); const r = evaluerJetAnneau(lances, p, auto.mode, 0, note, p.desEnPlus ?? 0); // le jet
    canal?.postMessage({ t: 'jet', persoId: fiche.id, dest: 'chat', lignes: r.lignes, total: r.total, des: r.des, verdict: r.verdict } satisfies MsgJoueur); // le MJ l'écrit dans le chat
  });
  let elements: ElementJoueur[] = []; // ce que le MJ a envoyé
  let places: Record<string, Place> = nettoyerDisposition(loadJson(CLE_PLACES)); // où le joueur a posé chaque élément
  const v0 = loadJson(CLE_VUE) as Partial<Vue> | undefined; // vue mémorisée
  let vue: Vue = v0 && Number.isFinite(v0.zoom) && Number.isFinite(v0.tx) && Number.isFinite(v0.ty) ? { tx: Number(v0.tx), ty: Number(v0.ty), zoom: Number(v0.zoom) } : vueDepart(); // vue de départ
  const dessins = new Map<string, { div: HTMLElement; img: HTMLImageElement; jetons: HTMLElement; cleJetons: string; maj: number }>(); // éléments dessinés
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
        const calqueJetons = el('div', 'joueur-jetons'); // jetons posés dessus
        const poignee = el('div', 'joueur-poignee'); poignee.setAttribute('aria-label', 'Agrandir ou réduire'); // coin pour redimensionner
        div.append(img, calqueJetons, poignee); monde.append(div); d = { div, img, jetons: calqueJetons, cleJetons: '', maj: -1 }; dessins.set(e.id, d); // dessin
      }
      const cle = JSON.stringify(e.jetons); // jetons à montrer
      if (cle !== d.cleJetons) { d.cleJetons = cle; d.jetons.replaceChildren(...e.jetons.map(dessinerJeton)); } // refait les jetons seulement s'ils ont changé
      if (d.maj !== e.maj) { d.img.src = e.image; d.img.alt = e.nom; d.maj = e.maj; } // nouvelle image (brouillard changé…)
      d.div.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${(p.w * e.h) / e.w}px;z-index:${p.z}`; // place
    });
    etatLigne.hidden = elements.length > 0; // le message disparaît dès qu'il y a quelque chose
  };

  // Un jeton : rond coloré avec le nom abrégé, flèche de direction si le MJ en a mis une. Tout est en pourcentages de l'élément qui le porte.
  function dessinerJeton(j: JetonJoueur): HTMLElement {
    const d = el('div', 'joueur-jeton'); // rond
    d.style.cssText = `left:${j.x * 100}%;top:${j.y * 100}%;width:${j.d * 100}%;--d:${j.d};--teinte:${j.teinte}`; // place et couleur
    d.append(el('span', 'joueur-jeton-nom', j.nom)); // nom (texte sûr)
    if (j.angle !== null) { const f = el('span', 'joueur-jeton-fleche'); f.style.transform = `rotate(${j.angle}deg)`; d.append(f); } // direction
    return d; // prêt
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

  // Gestes (tactile et souris) : un doigt sur un élément le déplace (sur sa poignée : le redimensionne) ; un doigt dans le vide déplace la table ;
  // DEUX doigts, où qu'ils soient, déplacent et zooment la table (pincement). La molette zoome.
  const pointeurs = new Map<number, Pt>(); // doigts posés (écran, dans la table)
  type Geste = { type: 'element' | 'taille'; id: string; px: number; py: number; p: Place; devant: boolean } | { type: 'pan' } | { type: 'pince'; v: Vue; a: Pt; b: Pt } | null;
  let geste: Geste = null; // geste en cours
  const dansTable = (e: PointerEvent): Pt => { const r = table.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; // position dans la table
  table.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // clic droit, milieu : rien
    try { table.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ } // on suit ce doigt partout
    pointeurs.set(e.pointerId, dansTable(e)); // retient
    if (pointeurs.size === 1) {
      const cible = e.target instanceof Element ? e.target : null; // ce qu'on touche
      const div = cible?.closest<HTMLElement>('.joueur-el'); const id = div?.dataset.id; // l'élément touché
      if (id && places[id]) { // un élément : déplacer (ou redimensionner par la poignée)
        geste = { type: cible?.closest('.joueur-poignee') ? 'taille' : 'element', id, px: e.clientX, py: e.clientY, p: places[id], devant: false }; // départ (il passe devant au premier mouvement)
      } else geste = { type: 'pan' }; // le vide : la table suit le doigt
    } else if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; geste = { type: 'pince', v: vue, a, b }; } // deux doigts : table
  });
  table.addEventListener('pointermove', (e) => {
    const avant = pointeurs.get(e.pointerId); if (!avant || !geste) return; // pas posé
    const ici = dansTable(e); pointeurs.set(e.pointerId, ici); // nouvelle position
    if (geste.type === 'pince') { if (pointeurs.size >= 2) { const [a, b] = [...pointeurs.values()]; vue = pincer(geste.v, geste.a, geste.b, a, b); appliquerVue(); sauver(); } return; } // pincement
    if (geste.type === 'pan') { vue = deplacer(vue, ici.x - avant.x, ici.y - avant.y); appliquerVue(); sauver(); return; } // glisse la table
    if (geste.type === 'element' && !geste.devant) { geste.devant = true; geste.p = { ...geste.p, z: zMax() }; } // passe devant dès qu'on le déplace (un pincement n'y touche pas)
    const dx = (e.clientX - geste.px) / vue.zoom, dy = (e.clientY - geste.py) / vue.zoom; // déplacement en repère du canevas
    places[geste.id] = geste.type === 'element' ? { ...geste.p, x: geste.p.x + dx, y: geste.p.y + dy } : redimensionnerPlace(geste.p, geste.p.w + dx); // nouvelle place
    dessiner(); sauver(); // redessine et mémorise
  });
  const lever = (e: PointerEvent): void => {
    pointeurs.delete(e.pointerId); // doigt levé
    if (pointeurs.size === 0) geste = null; // plus rien
    else if (geste?.type === 'pince' && pointeurs.size === 1) geste = { type: 'pan' }; // il reste un doigt : il fait glisser la table
    else if (geste && geste.type !== 'pan' && geste.type !== 'pince') geste = null; // le doigt de l'élément est levé
  };
  table.addEventListener('pointerup', lever); table.addEventListener('pointercancel', lever); // levé ou interrompu
  table.addEventListener('wheel', (e) => { e.preventDefault(); const r = table.getBoundingClientRect(); vue = zoomerAutour(vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), e.clientX - r.left, e.clientY - r.top); appliquerVue(); sauver(); }, { passive: false }); // zoom
  table.addEventListener('contextmenu', (e) => e.preventDefault()); // pas de menu du navigateur
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // pas de zoom de page

  // Le canal : on dit bonjour, le MJ renvoie tout ; ensuite il envoie les changements.
  if (!canal) { etatLigne.textContent = "Ce navigateur ne permet pas l'écran joueur."; } else {
    canal?.addEventListener('message', (ev) => {
      const m = nettoyerMsgMj(ev.data); if (!m) return; // message incompris : ignoré
      if (m.t === 'fiches') { fiches = ficheOuverte === null ? m.fiches : m.fiches.map((x) => (x.id === ficheOuverte ? (fiches.find((y) => y.id === x.id) ?? x) : x)); boutonsFiches(); return; } // les fiches de mes PJ
      if (m.t === 'chat') { chat.recevoir(m.messages, m.pj, m.actif); return; } // le chat
      elements = appliquerMsg(elements, m); // met à jour la liste
      dessiner(); sauver(); // redessine
    });
    canal?.postMessage({ t: 'bonjour' }); // « envoie-moi tout »
  }
  appliquerVue(); dessiner(); // premier dessin
}
