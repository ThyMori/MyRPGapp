// Jetons de personnages : la bande discrète de médaillons (un par fiche posée sur la table) et les jetons ronds posés sur la table.
// Glisser un médaillon vers la table pose un jeton. Un jeton est verrouillé par défaut ; appui long ou clic droit : menu radial.
import { bibliotheque, ficheDe, remplacerBibliotheque, surChangement, teinteDePerso as teinteDeFiche } from '../state/pjAnneau'; // bibliothèque partagée
import { adversaireDe, bibliothequePnj, surChangementPnj } from '../state/pnjAnneau'; // copies de PNJ posées
import { basculerVisible, jetonDeplacable, associerJetons, dissocierJeton, jetonSous, persosDe, angleVers, largeurJeton, orienterJeton, abrege, deplacerJeton, garderJetons, ordreJeton, pincerJeton, poserJeton, redimensionnerJeton, retirerJeton, type ObjetJeton } from '../table/jetons'; // données des jetons
import type { EtatTable } from '../table/etat'; // état de la table
import { versCanevas } from '../table/vue'; // géométrie de la vue
import { armerGlisser, brancherDepot, type Glissee } from '../ui/pontCartes'; // glisser depuis un médaillon
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { colorerFiche } from '../pj/anneau'; // changer une couleur
import { COULEURS_PERSO } from '../pj/couleurs'; // couleurs au choix
import { choisirAction, confirmer } from '../ui/dialogue'; // choix dans une liste
import { showToast } from '../ui/toast'; // messages
import { jetonVisible } from '../table/ecranJoueur'; // jeton visible chez les joueurs ?

// Ce que la table fournit.
export interface FournituresJetons {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  bande: HTMLElement; // conteneur des médaillons (hors du canevas)
  etat: EtatTable; // état
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // plus petit et plus grand z de tous les objets
  voirFiche: (persoId: string) => void; // cadre la fiche posée du personnage, ou l'ouvre en grand
}

// Ce que rend le module.
export interface JetonsTable {
  redessiner: () => void; // la vue a changé : replace les boutons
  deselectionner: () => void; // clic dans le vide
  rafraichir: () => void; // les fiches posées ont changé : refait les médaillons
}

interface Dessin { el: HTMLElement; edition: HTMLElement | null; fin: HTMLElement | null; grip: HTMLElement | null } // un jeton dessiné

// Le nom du personnage (ou « ? »).
const nomDe = (persoId: string): string => ficheDe(persoId)?.nom ?? adversaireDe(persoId)?.nom ?? '?'; // PJ ou copie de PNJ
const teinteDePerso = (id: string): number => ficheDe(id) ? teinteDeFiche(id) : (adversaireDe(id)?.teinte ?? teinteDeFiche(id)); // couleur du PJ ou du PNJ
const existe = (id: string): boolean => !!ficheDe(id) || !!adversaireDe(id); // personnage connu

export function initJetons(f: FournituresJetons): JetonsTable {
  const { table, monde, bande, etat } = f; // raccourcis
  const dessins = new Map<string, Dessin>(); // id → dessin
  let choisi: string | null = null; // jeton en redimensionnement (poignées)
  let selection: string | null = null; // jeton sélectionné (surbrillance)
  const zoom = (): number => etat.vue.zoom; // zoom courant
  let dernierTap: { id: string; t: number; x: number; y: number } | null = null; // dernier toucher bref sur un jeton
  const trouver = (id: string | null): ObjetJeton | undefined => (id === null ? undefined : etat.jetons.find((o) => o.id === id)); // l'objet
  const remplacer = (n: ObjetJeton): void => { etat.jetons = etat.jetons.map((o) => (o.id === n.id ? n : o)); }; // met à jour

  // Peint un rond (jeton ou médaillon) : teinte du personnage et nom abrégé.
  const peindre = (el: HTMLElement, persoId: string): void => {
    el.style.setProperty('--jeton-teinte', String(teinteDePerso(persoId))); // couleur propre au personnage
    const t = document.createElement('span'); t.className = 'jeton-texte'; t.textContent = abrege(nomDe(persoId)); el.replaceChildren(t); // texte sûr, gravé
    el.title = nomDe(persoId); // nom entier au survol
  };

  // Place un jeton.
  const placer = (o: ObjetJeton, d: Dessin): void => {
    d.el.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.w}px;z-index:${o.z};font-size:${o.w * 0.36}px`; // place (le repère est déjà zoomé)
    d.el.style.setProperty('--jeton-teinte', String(teinteDePerso(o.persoId))); // couleur
    if (o.liens.length > 0) d.el.style.setProperty('--fond-jeton', camembert(persosDe(o))); else d.el.style.removeProperty('--fond-jeton'); // camembert si plusieurs personnages
    d.el.classList.toggle('jeton-petit', !jetonDeplacable(o.w, zoom())); // trop petit à l'écran : protégé (le glisser déplace la table)
    d.el.classList.toggle('en-edition', o.id === choisi); // marque
    d.el.classList.toggle('selection', o.id === selection); // jeton sélectionné
    d.el.style.setProperty('--lisere', `${1.5 / zoom()}px`); // liseré de sélection : 1,5 px à l'écran quel que soit le zoom
    let fl = d.el.querySelector<HTMLElement>('.jeton-fleche'); // flèche d'orientation
    if (o.angle === null) fl?.remove();
    else { if (!fl) { fl = document.createElement('span'); fl.className = 'jeton-fleche'; fl.setAttribute('aria-hidden', 'true'); d.el.append(fl); } fl.style.transform = `rotate(${o.angle}deg)`; } // petite pointe sur le bord, tournée vers la direction regardée
    const z = zoom(); // les boutons gardent leur taille à l'écran
    if (d.fin) d.fin.style.cssText = `width:${36 / z}px;height:${36 / z}px;font-size:${18 / z}px;right:${-12 / z}px;top:${-12 / z}px;border-width:${2 / z}px`;
    if (d.grip) d.grip.style.cssText = `width:${36 / z}px;height:${36 / z}px;font-size:${18 / z}px;right:${-12 / z}px;bottom:${-12 / z}px`;
    d.el.style.outline = o.id === choisi ? `${2 / z}px solid var(--accent)` : ''; // cadre de sélection
  };
  const etiqueter = (o: ObjetJeton, d: Dessin): void => { // texte, ou parts de camembert (garde les boutons d'édition)
    const ids = persosDe(o); // un ou plusieurs personnages
    d.el.querySelectorAll('.jeton-texte, .jeton-part').forEach((x) => x.remove()); // refait
    d.el.title = ids.map(nomDe).join(' + '); // noms entiers au survol
    if (ids.length === 1) { const t = document.createElement('span'); t.className = 'jeton-texte'; t.textContent = abrege(nomDe(ids[0])); d.el.prepend(t); return; } // texte sûr
    const n = ids.length; ids.forEach((id, i) => { // une part par personnage : initiales au milieu de la part
      const a = ((i + 0.5) / n) * 2 * Math.PI; // direction du milieu de la part (0 = haut, sens horaire)
      const t = document.createElement('span'); t.className = 'jeton-part'; t.textContent = abrege(nomDe(id)).slice(0, 2); // texte sûr
      t.style.left = `${50 + 30 * Math.sin(a)}%`; t.style.top = `${50 - 30 * Math.cos(a)}%`; d.el.prepend(t);
    });
  };
  // Fond « camembert » : une couleur par personnage, séparées d'un trait sombre.
  const camembert = (ids: string[]): string => {
    const n = ids.length; const part = 360 / n;
    return `conic-gradient(${ids.map((id, i) => { const c = `hsl(${teinteDePerso(id)} 55% 42%)`; const a = i * part; const z = (i + 1) * part; return `${c} ${a + 0.8}deg ${z - 0.8}deg, hsl(0 0% 8%) ${z - 0.8}deg ${z + 0.8}deg`; }).join(', ')})`;
  };
  // Choisit un personnage parmi ceux d'un jeton (direct s'il n'y en a qu'un).
  const choisirPerso = async (titre: string, ids: string[]): Promise<string | null> => {
    if (ids.length === 1) return ids[0]; // un seul
    const c = await choisirAction(titre, ids.map(nomDe)); return c === null ? null : ids[c];
  };

  const entrees = (id: string): EntreeRadial[] => {
    const o = trouver(id); if (!o) return []; // disparu
    const l: EntreeRadial[] = [];
    const ids = persosDe(o); // personnages du jeton
    l.push({ libelle: 'La fiche', signe: '▭', action: () => { void choisirPerso('Quelle fiche ?', ids).then((p) => { if (p) f.voirFiche(p); }); } }); // recadre sur la fiche posée ou l'ouvre en grand
    if (choisi === id) l.push({ libelle: 'Terminer', signe: '✓', action: () => choisir(null) });
    else l.push({ libelle: 'Taille', signe: '⤢', action: () => choisir(id) }); // poignées et pincement
    l.push({ libelle: 'Couleur', signe: '●', action: () => { void (async () => { const p = await choisirPerso('Quelle couleur changer ?', ids); if (!p) return; const c = await choisirAction(`Couleur de « ${nomDe(p)} »`, COULEURS_PERSO.map((x) => x.nom)); if (c !== null) remplacerBibliotheque(colorerFiche(bibliotheque(), p, COULEURS_PERSO[c].teinte), 'table:jetons'); })(); } }); // couleur du personnage (partout)
    l.push({ libelle: o.visible ? 'Masquer' : 'Montrer', signe: '👁', action: () => { etat.jetons = basculerVisible(etat.jetons, id); modifie(); const nouveau = etat.jetons.find((j) => j.id === id); if (nouveau?.visible) showToast('Ce jeton est visible sur l’écran joueur (si une carte envoyée est dessous).', 'info'); else if (nouveau && jetonVisible(nouveau, etat.joueur.pj)) showToast('Ce jeton reste visible : il représente un PJ autorisé.', 'info'); } }); // visible ou non sur l'écran joueur
    l.push({ libelle: 'Orientation', signe: '➤', action: () => orienter(id) }); // la flèche suit la souris, un clic valide
    if (o.angle !== null) l.push({ libelle: 'Sans flèche', signe: '○', action: () => { remplacer(orienterJeton(o, null)); modifie(); } });
    l.push({ libelle: 'Ordre', signe: '⇅', sous: [
      { libelle: 'Devant', signe: '▲', action: () => { etat.jetons = ordreJeton(etat.jetons, id, f.zExtremes().max + 1); modifie(); } },
      { libelle: 'Derrière', signe: '▼', action: () => { etat.jetons = ordreJeton(etat.jetons, id, f.zExtremes().min - 1); modifie(); } },
    ] });
    if (ids.length > 1) l.push({ libelle: 'Dissocier', signe: '✂', action: () => { void choisirPerso('Dissocier lequel ?', ids).then((p) => { if (!p) return; etat.jetons = dissocierJeton(etat.jetons, id, p, crypto.randomUUID()); modifie(); showToast(`« ${nomDe(p)} » retrouve son propre jeton.`, 'ok'); }); } }); // le personnage retiré reçoit son jeton à côté
    l.push({ libelle: 'Supprimer', signe: '🗑', danger: true, action: () => { etat.jetons = retirerJeton(etat.jetons, id); if (choisi === id) choisi = null; if (selection === id) selection = null; modifie(); } }); // seulement ce jeton
    return l;
  };

  // Orientation « libre » (depuis le menu) : la flèche suit le pointeur, un clic ou Échap valide.
  const orienter = (id: string): void => {
    const d = dessins.get(id); if (!d) return;
    const suivre = (e: PointerEvent): void => {
      const o = trouver(id); if (!o) return;
      const r = d.el.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2); const dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < 4) return; // trop près du centre
      remplacer(orienterJeton(o, angleVers(dx, dy))); placer(trouver(id) as ObjetJeton, d); // la flèche tourne
    };
    const fini = (e: Event): void => { e.stopPropagation(); window.removeEventListener('pointermove', suivre); window.removeEventListener('pointerdown', fini, true); window.removeEventListener('keydown', fini, true); f.sauver(); };
    window.addEventListener('pointermove', suivre); window.addEventListener('pointerdown', fini, true); window.addEventListener('keydown', fini, true); // se termine au prochain toucher ou à la prochaine touche
    showToast('Bouge la souris ou le doigt pour tourner la flèche, puis touche pour valider.', 'ok');
  };

  // Calque d'édition : un doigt déplace, deux doigts redimensionnent, poignée ◢, ✓ pour finir.
  const creerEdition = (id: string, d: Dessin): void => {
    const calque = document.createElement('div'); calque.className = 'fiche-edition jeton-edition';
    const fin = document.createElement('button'); fin.type = 'button'; fin.className = 'fiche-fin'; fin.textContent = '✓'; fin.setAttribute('aria-label', 'Terminer la modification');
    const grip = document.createElement('div'); grip.className = 'fiche-grip'; grip.textContent = '◢'; grip.setAttribute('aria-label', 'Redimensionner');
    d.el.append(calque, fin, grip); d.edition = calque; d.fin = fin; d.grip = grip;
    fin.addEventListener('pointerdown', (e) => e.stopPropagation()); fin.addEventListener('click', () => choisir(null));
    const pos = (e: PointerEvent): { x: number; y: number } => { const r = table.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const doigts = new Map<number, { x: number; y: number }>();
    let depart: { o: ObjetJeton; p: { x: number; y: number }; d: number } | null = null;
    const commencer = (): void => { const o = trouver(id); const [a, b] = [...doigts.values()]; depart = o && a ? { o, p: a, d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 } : null; };
    const maj = (n: ObjetJeton): void => { remplacer({ ...n, z: trouver(id)?.z ?? n.z }); const o = trouver(id); if (o) placer(o, d); f.sauver(); };
    calque.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.stopPropagation(); calque.setPointerCapture(e.pointerId); doigts.set(e.pointerId, pos(e)); commencer(); });
    calque.addEventListener('pointermove', (e) => {
      if (!doigts.has(e.pointerId) || !depart) return;
      doigts.set(e.pointerId, pos(e));
      if (doigts.size >= 2 && depart.d > 1) { const [a, b] = [...doigts.values()]; maj(pincerJeton(depart.o, Math.hypot(b.x - a.x, b.y - a.y) / depart.d)); }
      else { const [a] = [...doigts.values()]; maj(deplacerJeton(depart.o, (a.x - depart.p.x) / zoom(), (a.y - depart.p.y) / zoom())); }
    });
    const lever = (e: PointerEvent): void => { doigts.delete(e.pointerId); commencer(); };
    calque.addEventListener('pointerup', lever); calque.addEventListener('pointercancel', lever);
    let g: { o: ObjetJeton; x: number; y: number } | null = null;
    grip.addEventListener('pointerdown', (e) => { const o = trouver(id); if (!o || e.button !== 0) return; e.stopPropagation(); grip.setPointerCapture(e.pointerId); g = { o, x: e.clientX, y: e.clientY }; });
    grip.addEventListener('pointermove', (e) => { if (g) maj(redimensionnerJeton(g.o, (e.clientX - g.x) / zoom(), (e.clientY - g.y) / zoom())); });
    const finGrip = (): void => { g = null; }; grip.addEventListener('pointerup', finGrip); grip.addEventListener('pointercancel', finGrip);
  };

  // Crée le dessin d'un jeton.
  const creer = (o: ObjetJeton): Dessin => {
    const el = document.createElement('div'); el.className = 'objet-jeton'; el.dataset.objetId = o.id; el.dataset.objetType = 'jeton'; monde.append(el); // sur la table
    const d: Dessin = { el, edition: null, fin: null, grip: null };
    // Gestes : toucher = sélectionner ; glisser = déplacer ; appui long puis glisser = orienter ; double toucher = menu radial.
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || choisi === o.id) return; // clic droit : menu ; en redimensionnement, le calque s'en occupe
      if (!jetonDeplacable(trouver(o.id)?.w ?? o.w, zoom())) return; // trop petit à l'écran : protégé, le geste va à la table (déplacement de la vue, double-clic pour zoomer)
      e.stopPropagation(); // la table ne bouge pas
      el.setPointerCapture(e.pointerId);
      selection = o.id; for (const [i, x] of dessins) x.el.classList.toggle('selection', i === o.id); // sélectionné tout de suite
      const x0 = e.clientX; const y0 = e.clientY; const t0 = performance.now(); // départ
      let mode: 'attente' | 'deplacer' | 'orienter' = 'attente'; // ce que fait ce geste
      let base = trouver(o.id); let derX = x0; let derY = y0; // jeton au départ, dernière position
      const minuteur = window.setTimeout(() => { if (mode === 'attente') { mode = 'orienter'; el.classList.add('orientation'); } }, 450); // appui long : orientation
      const bouge = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        derX = ev.clientX; derY = ev.clientY;
        const cur = trouver(o.id); if (!cur || !base) return;
        if (mode === 'attente' && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { window.clearTimeout(minuteur); mode = 'deplacer'; } // il a bougé avant l'appui long : on déplace
        if (mode === 'deplacer') { remplacer(deplacerJeton(base, (ev.clientX - x0) / zoom(), (ev.clientY - y0) / zoom())); placer(trouver(o.id) as ObjetJeton, d); }
        else if (mode === 'orienter') {
          const r = el.getBoundingClientRect(); const dx = ev.clientX - (r.left + r.width / 2); const dy = ev.clientY - (r.top + r.height / 2);
          if (Math.hypot(dx, dy) >= 4) { remplacer(orienterJeton(cur, angleVers(dx, dy))); placer(trouver(o.id) as ObjetJeton, d); } // la flèche suit le doigt
        }
      };
      const fin = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        window.clearTimeout(minuteur); el.classList.remove('orientation');
        el.removeEventListener('pointermove', bouge); el.removeEventListener('pointerup', fin); el.removeEventListener('pointercancel', fin);
        if (mode !== 'attente') { // déplacé ou orienté : enregistré
          f.sauver();
          const moi = trouver(o.id); const dessous = mode === 'deplacer' && moi ? jetonSous(etat.jetons, moi) : null; // lâché sur un autre jeton ?
          if (moi && dessous) void confirmer('Associer les jetons ?', `« ${persosDe(moi).map(nomDe).join(' + ')} » et « ${persosDe(dessous).map(nomDe).join(' + ')} » ne feront plus qu'un jeton en camembert aux couleurs de chacun.`, 'Associer').then((ok) => { if (!ok) return; etat.jetons = associerJetons(etat.jetons, dessous.id, moi.id); if (selection === moi.id) selection = dessous.id; modifie(); });
          return;
        }
        if (performance.now() - t0 > 350) return; // appui long sans mouvement : rien
        const maintenant = performance.now(); // un toucher bref
        if (dernierTap && dernierTap.id === o.id && maintenant - dernierTap.t < 350 && Math.hypot(derX - dernierTap.x, derY - dernierTap.y) < 24) { dernierTap = null; ouvrirRadial(table, ev.clientX, ev.clientY, entrees(o.id)); } // double toucher : menu radial
        else dernierTap = { id: o.id, t: maintenant, x: derX, y: derY };
        base = undefined;
      };
      el.addEventListener('pointermove', bouge); el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
    });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!radialOuvert()) { selection = o.id; ouvrirRadial(table, e.clientX, e.clientY, entrees(o.id)); } });
    return d;
  };

  // Met tout d'accord avec les données.
  const synchroniser = (): void => {
    const ids = new Set(etat.jetons.map((o) => o.id));
    for (const [id, d] of dessins) if (!ids.has(id)) { d.el.remove(); dessins.delete(id); } // dessins sans objet
    for (const o of etat.jetons) {
      let d = dessins.get(o.id); if (!d) { d = creer(o); dessins.set(o.id, d); }
      etiqueter(o, d);
      if (o.id === choisi && !d.edition) creerEdition(o.id, d);
      if (o.id !== choisi && d.edition) { d.edition.remove(); d.fin?.remove(); d.grip?.remove(); d.edition = d.fin = d.grip = null; }
      placer(o, d);
    }
    if (choisi !== null && !ids.has(choisi)) choisi = null;
  };
  const modifie = (): void => { synchroniser(); f.sauver(); };
  const choisir = (id: string | null): void => { if (choisi === id) return; choisi = id; synchroniser(); };

  // Bande de médaillons : un par personnage dont la fiche est posée sur la table.
  let signature = ''; // personnages et noms déjà montrés (pour ne pas tout refaire inutilement)
  const medaillons = (): void => {
    const posees = [...etat.fiches.map((x) => x.persoId), ...etat.adversaires.map((x) => x.copieId)]; // PJ et PNJ posés
    const sig = posees.map((id) => `${id}:${nomDe(id)}:${teinteDePerso(id)}`).join('|'); // ce qui compte
    if (sig === signature) return; signature = sig;
    bande.replaceChildren();
    const vus = new Set<string>();
    for (const pid of posees) {
      const fi = { persoId: pid };
      if (vus.has(fi.persoId) || !existe(fi.persoId)) continue; vus.add(fi.persoId); // un seul par personnage
      const b = document.createElement('button'); b.type = 'button'; b.className = 'jeton-medaillon'; peindre(b, fi.persoId);
      b.setAttribute('aria-label', `Jeton de ${nomDe(fi.persoId)} : glisser vers la table`);
      const aGlisse = armerGlisser(b, () => ({ jeton: { persoId: fi.persoId }, nom: nomDe(fi.persoId) }), () => undefined); // glisser = poser un jeton
      b.addEventListener('click', () => { if (!aGlisse()) f.voirFiche(fi.persoId); }); // toucher : va à la fiche
      bande.append(b);
    }
    bande.hidden = vus.size === 0; // rien à montrer sans fiche posée
  };

  // Jeton lâché depuis un médaillon.
  brancherDepot((c: Glissee, clientX: number, clientY: number) => {
    if (!('jeton' in c)) return; // une carte ou une fiche : un autre module
    const r = table.getBoundingClientRect(); const v = etat.vue;
    const centre = versCanevas(v, clientX - r.left, clientY - r.top);
    const avant = etat.jetons.length;
    etat.jetons = poserJeton(etat.jetons, crypto.randomUUID(), c.jeton.persoId, centre, largeurJeton(etat.objets, centre, r.width / v.zoom, etat.jetons[etat.jetons.length - 1]?.w, v.zoom), f.zExtremes().max);
    if (etat.jetons.length === avant) { showToast('Trop de jetons sur la table.', 'error'); return; }
    modifie();
  });

  // Un personnage a changé (nom) ou disparu : on met les jetons et médaillons à jour.
  surChangementPnj(() => { synchroniser(); medaillons(); }); // un PNJ renommé ou recoloré
  surChangement(() => {
    const restants = garderJetons(etat.jetons, new Set([...bibliotheque().fiches.map((x) => x.id), ...bibliothequePnj().fiches.map((x) => x.id)]));
    if (restants.length !== etat.jetons.length) { etat.jetons = restants; f.sauver(); }
    synchroniser(); medaillons();
  });
  document.addEventListener('keydown', (e) => { // Suppr : efface le jeton sélectionné (seulement lui)
    const t = e.target as HTMLElement | null; if ((e.key === 'Delete') && selection && !document.querySelector('dialog[open]') && !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) { etat.jetons = retirerJeton(etat.jetons, selection); selection = null; modifie(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && choisi && !document.querySelector('dialog[open]')) { const t = e.target as HTMLElement | null; if (!t || (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA')) choisir(null); } });

  etat.jetons = garderJetons(etat.jetons, new Set([...bibliotheque().fiches.map((x) => x.id), ...bibliothequePnj().fiches.map((x) => x.id)])); // au démarrage
  synchroniser(); medaillons();
  return {
    redessiner: () => { for (const o of etat.jetons) { const d = dessins.get(o.id); if (d) placer(o, d); } },
    deselectionner: () => { selection = null; for (const d of dessins.values()) d.el.classList.remove('selection'); choisir(null); },
    rafraichir: medaillons,
  };
}
