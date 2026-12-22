// La table : un canevas infini (déplacer, zoomer) avec un fond au choix. Seul fichier qui touche au DOM de la table ; l'état est dans src/table/etat.ts.
import { definirPjSurTable } from '../state/pjSurTable'; // PJ posés, proposés aux fiches de voyage
import { vueTout } from '../table/vueTout'; // vue « voir tout »
import { loadJson, saveJson } from '../state/storage'; // stockage local
import { FONDS, couleurSure, fondDe, nettoyerEtat, tailleFond, decalageFond, type EtatTable } from '../table/etat'; // état et fonds
import { deplacer, facteurMolette, pasDeGrille, pincer, zoomerAutour, type Pt, type Vue } from '../table/vue'; // géométrie
import { byId } from '../ui/dom'; // recherche d'élément
import { initVolet } from '../ui/volet'; // volet de gauche
import { initVoletEcranJoueur } from '../ui/voletEcranJoueur'; // choix des PJ autorisés
import { initObjets, type ObjetsTable } from './objetsTable'; // cartes posées
import { initFiches, type FichesTable } from './fichesTable'; // fiches posées
import { initVoyages, type VoyagesTable } from './voyagesTable'; // fiches Voyage posées
import { initAdversaires, type AdversairesTable } from './adversairesTable'; // adversaires / PNJ posés
import { saisirTexte } from '../ui/dialogue'; // demande du nom
import { voyageDe, enregistrerVoyage } from '../state/voyages'; // voyages
import { initFeuilles, type FeuillesTable } from './feuillesTable'; // feuilles de brouillon
import { rectFeuille } from '../table/feuilles'; // rectangle d'une feuille
import { initTraces, type TracesCartes } from './traceCartes'; // tracés de voyage restés sur les cartes
import { initTrajet } from './trajetTable'; // dessin d'un voyage sur une carte
import { initJetons, type JetonsTable } from './jetonsTable'; // jetons de personnages
import { enregistrerFiche, ficheDe } from '../state/pjAnneau'; // bibliothèque des personnages
import { ouvrirFiche } from '../ui/ficheAnneau'; // fiche en grand
import { hauteurFiche } from '../table/fiches'; // hauteur d'une fiche
import { hauteur as hauteurCarte } from '../table/objets'; // hauteur d'une carte
import { vueCadrage, type Rect } from '../table/vueSur'; // cadrage d'un rectangle
import { radialOuvert } from '../ui/menuRadial'; // menu radial ouvert ?
import { initDes } from './desTable'; // dés posés sur la table
import { initChat, type ChatTable } from './chatTable'; // chat de la table
import type { Locuteur } from '../table/chat'; // qui parle
import { initCombat } from './combatTable'; // combat de la table
import { initSessions } from './sessionsTable'; // menu Sessions du volet
import { initVoletOracles } from '../ui/voletOracles'; // menu Oracles du volet
import { initOraclesTable, type OraclesTable } from './oraclesTable'; // feuilles d'oracle posées
import { hauteurOracle } from '../table/oraclesPoses'; // hauteur d'une feuille d'oracle
import { surLancerCompetence } from '../ui/lancerFiche'; // jet d'une compétence depuis une fiche
import { desJetAnneau, evaluerJetAnneau, modeAutomatique, parametresJet, type ParamsJet, type ResultatJet } from '../pj/jetAnneau'; // règles du jet
import { rngSur, tirerUn } from '../table/des'; // hasard sûr, dé du Destin de l'oracle
import { showToast } from '../ui/toast'; // messages
import { initSelection, type SelectionTable } from './selectionTable'; // sélection multiple et alignement
import { initGestesPanneaux } from '../ui/gestesPanneaux'; // balayages des panneaux
import { rectJet } from '../table/jets'; // rectangle d'un jet de dés
import { versCanevas } from '../table/vue'; // point de l'écran → canevas

const CLE = 'table-vierge'; // clé de stockage (les anciennes données de l'app ne sont pas touchées)

// Branche la table, le volet et le choix de texture.
export function initTable(): void {
  const table = byId('table'); // zone de la table
  const monde = byId('table-monde'); // repère du canevas
  const etat: EtatTable = nettoyerEtat(loadJson(CLE)); // état sauvegardé, nettoyé
  let minuteur: number | undefined; // sauvegarde différée
  let objets: ObjetsTable | undefined; // cartes posées (créées plus bas)
  let fiches: FichesTable | undefined; // fiches posées (créées plus bas)
  let traces: TracesCartes | undefined; // tracés au crayon sur les cartes (créés plus bas)
  let trajetRef: { redessiner: () => void } | undefined; // dessin d'un voyage sur une carte (créé plus bas)
  let oraclesPoses: OraclesTable | undefined; // feuilles d'oracle posées (créées plus bas)
  let voyages: VoyagesTable | undefined; // fiches Voyage posées (créées plus bas)
  let adversaires: AdversairesTable | undefined; // adversaires / PNJ posés (créés plus bas)
  let feuilles: FeuillesTable | undefined; // feuilles de brouillon (créées plus bas)
  let jetons: JetonsTable | undefined; // jetons de personnages (créés plus bas)
  let zoomeSur: string | null = null; // objet sur lequel un double-clic a zoomé
  let vueAvant: Vue | null = null; // vue avant ce zoom (pour y revenir)
  let chat: ChatTable | undefined; // chat (créé plus bas)
  let selection: SelectionTable | undefined; // sélection multiple (créée plus bas)
  let rafraichirPjJoueur: (() => void) | undefined; // liste des PJ autorisés (créée plus bas)
  let cadrage = false; // vrai pendant qu'on cadre : ce n'est pas un réglage manuel

  // Sauvegarde un peu plus tard (évite d'écrire à chaque mouvement).
  const sauver = (): void => {
    window.clearTimeout(minuteur); // annule la précédente
    minuteur = window.setTimeout(() => void saveJson(CLE, etat), 300); // écrit dans 0,3 s
    traces?.rafraichir(); // les tracés de voyage suivent les cartes déplacées
    objets?.ecranJoueur.republierJetons(); // les jetons visibles suivent chez les joueurs
    objets?.ecranJoueur.republierChat(); objets?.ecranJoueur.republierFiches(); // et le chat, les fiches
    rafraichirPjJoueur?.(); // la liste des PJ autorisés suit les PJ posés
    chat?.rafraichirQui(); // des personnages ont pu être posés ou retirés
  };

  // Dessine le fond et le repère selon l'état.
  const afficher = (): void => {
    const { tx, ty, zoom } = etat.vue; // vue courante
    monde.style.transform = `translate(${tx}px, ${ty}px) scale(${zoom})`; // les objets suivent la vue
    monde.style.setProperty('--zi', String(1 / zoom)); // les traits des tracés gardent la même épaisseur à l'écran
    objets?.redessiner(); // les poignées suivent aussi
    fiches?.redessiner(); // et celles des fiches
    voyages?.redessiner(); // et des voyages
    oraclesPoses?.redessiner(); // et des feuilles d'oracle
    adversaires?.redessiner(); // et des adversaires
    feuilles?.redessiner(); // et des feuilles de brouillon
    trajetRef?.redessiner(); // et le tracé d'un voyage en cours de dessin
    jetons?.redessiner(); // et des jetons
    selection?.redessiner(); // et les contours de la sélection
    const fond = fondDe(etat.fond); // fond choisi
    if (fond.fichier) {
      const t = tailleFond(zoom); // taille d'une tuile à l'écran
      table.style.backgroundColor = ''; // pas de couleur pleine
      table.style.backgroundImage = `url(/table/${fond.fichier})`; // texture
      table.style.backgroundSize = `${t}px ${t}px`; // suit le zoom exactement
      table.style.backgroundPosition = `${decalageFond(tx, t)}px ${decalageFond(ty, t)}px`; // collée au canevas
    } else {
      const pas = pasDeGrille(zoom); // pas du quadrillage
      table.style.backgroundColor = etat.couleur; // couleur pleine
      const fin = 'rgb(255 255 255 / 0.055)', gros = 'rgb(255 255 255 / 0.13)'; // traits fins et traits tous les 5 carreaux
      const trait = (c: string, angle: string): string => `linear-gradient(${angle}, ${c} 1px, transparent 1px)`; // un trait de 1 px
      table.style.backgroundImage = [trait(gros, '180deg'), trait(gros, '90deg'), trait(fin, '180deg'), trait(fin, '90deg')].join(', '); // gros d'abord (dessus)
      const g = pas * 5; // pas des gros traits
      table.style.backgroundSize = `${g}px ${g}px, ${g}px ${g}px, ${pas}px ${pas}px, ${pas}px ${pas}px`; // 2 échelles
      const [gx, gy, fx, fy] = [decalageFond(tx, g), decalageFond(ty, g), decalageFond(tx, pas), decalageFond(ty, pas)]; // décalages petits et précis
      table.style.backgroundPosition = `${gx}px ${gy}px, ${gx}px ${gy}px, ${fx}px ${fy}px, ${fx}px ${fy}px`; // collés au canevas
    }
  };

  // Change la vue puis redessine.
  const regler = (v: Vue): void => {
    etat.vue = v; // nouvelle vue
    if (!cadrage) zoomeSur = null; // un réglage à la main : le double-clic ne ramène plus en arrière
    afficher(); // redessine
    sauver(); // mémorise
  };

  // Volet de gauche (ouvert ou fermé : mémorisé).
  const regleVolet = initVolet(etat.volet, (ouvert) => {
    etat.volet = ouvert; // mémorise
    sauver(); // sauvegarde
  });

  // Choix de la texture : une pastille par fond.
  const zoneFonds = byId('fonds'); // conteneur des pastilles
  const ligneCouleur = byId('couleur-ligne'); // réglage de la couleur unie
  const champCouleur = byId<HTMLInputElement>('couleur'); // sélecteur de couleur
  const pastilles = new Map<string, HTMLButtonElement>(); // id → bouton
  for (const f of FONDS) {
    const b = document.createElement('button'); // pastille
    b.type = 'button'; // pas un envoi de formulaire
    b.className = 'fond'; // style
    b.setAttribute('role', 'radio'); // un seul choix possible
    b.textContent = f.nom; // texte, jamais de HTML
    if (f.fichier) b.style.setProperty('--apercu', `url(/table/${f.fichier})`); // aperçu de la texture
    else b.style.setProperty('--apercu', 'none'); // uni : couleur de la table
    b.addEventListener('click', () => {
      etat.fond = f.id; // nouveau fond
      marquer(); // met l'interface à jour
      afficher(); // redessine
      sauver(); // mémorise
    });
    zoneFonds.append(b); // ajoute
    pastilles.set(f.id, b); // retient
  }
  // Coche la pastille du fond courant et montre le réglage de couleur seulement pour l'uni.
  const marquer = (): void => {
    for (const [id, b] of pastilles) b.setAttribute('aria-checked', String(id === etat.fond)); // coche
    ligneCouleur.hidden = fondDe(etat.fond).fichier !== ''; // couleur : uniquement pour l'uni
  };
  champCouleur.value = couleurSure(etat.couleur); // valeur affichée
  champCouleur.addEventListener('input', () => {
    etat.couleur = couleurSure(champCouleur.value); // couleur sûre
    afficher(); // redessine
    sauver(); // mémorise
  });
  // « Voir tout » : une seule logique pour le bouton du volet et le glyphe de la table.
  const voirTout = (): void => { const r = table.getBoundingClientRect(); regler(vueTout(etat.objets, r.width, r.height, 0.08, [...etat.fiches.map((o) => ({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) })), ...etat.voyages.map((o) => ({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) })), ...etat.adversaires.map((o) => ({ x: o.x, y: o.y, w: o.w, h: hauteurFiche(o) })), ...etat.feuilles.map(rectFeuille), ...etat.jetons.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.w })), ...etat.jets.map(rectJet), ...etat.oracles.map((o) => ({ x: o.x, y: o.y, w: o.w, h: hauteurOracle(o) }))])); };
  byId('btn-recentrer').addEventListener('click', voirTout);
  rafraichirPjJoueur = initVoletEcranJoueur({ etat, sauver, surChangement: () => { objets?.ecranJoueur.republierJetons(); objets?.ecranJoueur.republierChat(); objets?.ecranJoueur.republierFiches(); } }); // PJ autorisés (parmi ceux posés sur la table)
  byId('btn-ecran-joueur').addEventListener('click', () => objets?.ecranJoueur.ouvrir()); // ouvre la seconde fenêtre pour les joueurs
  byId('btn-voir-tout').addEventListener('click', voirTout);
  marquer(); // état initial
  // Sélection multiple : créée AVANT les gestes de la table, pour que ses écouteurs (en capture) passent les premiers.
  selection = initSelection({ table, monde, hote: table.parentElement ?? table, bouton: byId('btn-selection'), etat, appliquer: () => { afficher(); sauver(); }, position: (e) => position(e), reprendre: (id, p) => reprendre(id, p) });

  // Gestes : un doigt ou la souris déplace, deux doigts pincent, la molette zoome.
  const pointeurs = new Map<number, Pt>(); // pointeurs enfoncés (position à l'écran)
  let depart: { v: Vue; a: Pt; b: Pt } | null = null; // début d'un pincement
  const position = (e: PointerEvent): Pt => {
    const r = table.getBoundingClientRect(); // la table peut être décalée par le volet
    return { x: e.clientX - r.left, y: e.clientY - r.top }; // position dans la table
  };
  objets = initObjets({ table, monde, etat, sauver }); // cartes posées sur la table
  // Rectangles de tous les objets de la table, par identifiant (pour le double-clic).
  const rectDe = (id: string): Rect | null => {
    const c = etat.objets.find((o) => o.id === id); if (c) return { x: c.x, y: c.y, w: c.w, h: hauteurCarte(c) }; // une carte
    const vo = etat.voyages.find((o) => o.id === id); if (vo) return { x: vo.x, y: vo.y, w: vo.w, h: hauteurFiche(vo) }; // un voyage
    const or = etat.oracles.find((o) => o.id === id); if (or) return { x: or.x, y: or.y, w: or.w, h: hauteurOracle(or) }; // une feuille d'oracle
    const ad = etat.adversaires.find((o) => o.id === id); if (ad) return { x: ad.x, y: ad.y, w: ad.w, h: hauteurFiche(ad) }; // un adversaire
    const ja = etat.jetons.find((o) => o.id === id); const adj = ja ? etat.adversaires.find((o) => o.copieId === ja.persoId) : undefined; if (adj) return { x: adj.x, y: adj.y, w: adj.w, h: hauteurFiche(adj) }; // jeton d'un PNJ : on cadre sa carte
    const j = etat.jetons.find((o) => o.id === id); // un jeton : on cadre la fiche de son personnage
    const f = j ? etat.fiches.find((o) => o.persoId === j.persoId) : etat.fiches.find((o) => o.id === id); return f ? { x: f.x, y: f.y, w: f.w, h: hauteurFiche(f) } : null; // une fiche
  };
  // Cadre la vue sur un rectangle (sans compter comme un réglage manuel).
  const cadrer = (r: Rect): void => { const t = table.getBoundingClientRect(); // la table
    const volet = byId('volet').getBoundingClientRect(); // le volet vient sur la table : on cadre dans la partie libre
    const cache = etat.volet ? Math.max(0, Math.min(t.width * 0.7, volet.right - t.left)) : 0; // largeur cachée à gauche
    const v = vueCadrage(r, t.width, t.height, cache); // paysage : l'élément remplit l'écran sans déborder ; portrait (téléphone) : il couvre la table, quitte à déborder
    cadrage = true; regler(v); cadrage = false; }; // (vueCadrage tient déjà compte de la partie cachée par le volet)
  const zExtremes = (): { min: number; max: number } => { const zs = [...etat.objets.map((o) => o.z), ...etat.fiches.map((o) => o.z), ...etat.voyages.map((o) => o.z), ...etat.adversaires.map((o) => o.z), ...etat.feuilles.map((o) => o.z), ...etat.jetons.map((o) => o.z), ...etat.jets.map((o) => o.z), ...etat.oracles.map((o) => o.z), 0]; return { min: Math.min(...zs), max: Math.max(...zs) }; };
  // Montre la fiche d'un personnage : cadre celle qui est posée sur la table, sinon l'ouvre en grand.
  const voirFiche = (persoId: string): void => {
    if (adversaires?.voir(persoId)) return; // un PNJ posé : on cadre sa carte
    const p = etat.fiches.find((o) => o.persoId === persoId);
    if (p) { cadrer({ x: p.x, y: p.y, w: p.w, h: hauteurFiche(p) }); return; }
    const fi = ficheDe(persoId); if (fi) void ouvrirFiche({ fiche: fi, enregistrer: (x) => { enregistrerFiche(x, 'dialogue'); } });
  };
  fiches = initFiches({ table, monde, etat, sauver: () => { sauver(); jetons?.rafraichir(); }, cadrer, zExtremes }); // fiches posées sur la table
  // Centre de ce qu'on voit (le volet vient sur la table : on prend la partie libre) et largeur visible, en unités du canevas.
  const centreVisible = (): { x: number; y: number; largeur: number } => {
    const t = table.getBoundingClientRect(); const volet = byId('volet').getBoundingClientRect();
    const cache = etat.volet ? Math.max(0, Math.min(t.width * 0.7, volet.right - t.left)) : 0;
    const c = versCanevas(etat.vue, cache + (t.width - cache) / 2, t.height / 2);
    return { x: c.x, y: c.y, largeur: (t.width - cache) / etat.vue.zoom };
  };
  adversaires = initAdversaires({ table, monde, etat, sauver: () => { sauver(); jetons?.rafraichir(); }, cadrer, zExtremes }); // adversaires posés (photocopies)
  voyages = initVoyages({ table, monde, etat, sauver, cadrer, zExtremes, centreVisible }); // fiches Voyage posées sur la table
  // Outil « Nouveau voyage » (à côté de « Tout voir ») : demande le nom, crée la fiche et la pose sur la table.
  // Toucher l'outil = nouvelle fiche ; le glisser sur une carte à grille = dessiner le voyage sur la carte (la fiche s'ouvre ensuite avec l'itinéraire tracé).
  const trajet = initTrajet({ table, etat, terminer: (nom, trace, itineraire, carte) => voyages?.creer(nom, trace, itineraire, carte),
    majTrace: (id, trace, itineraire) => { const v = voyageDe(id); if (v) enregistrerVoyage({ ...v, trace, itineraire, evenements: v.evenements.map((e) => (e.hex !== null && !itineraire.includes(e.hex) ? { ...e, hex: null } : e)), modifie: Date.now() }, 'table:trace'); } }); // (un événement dont l'hexagone n'est plus sur l'itinéraire perd son lieu)
  trajet.brancherOutil(byId('btn-nouveau-voyage'), () => {
    void (async () => {
      const nom = await saisirTexte('Nom du voyage (ex. : Vers Bree, De Bree à Fondcombe, À la recherche de…)', '', 'Créer'); // le nom est demandé à la création
      if (nom === null || nom.trim() === '') return; // annulé
      voyages?.creer(nom); // crée, pose, cadre
    })();
  });
  feuilles = initFeuilles({ table, monde, etat, sauver, cadrer, zExtremes, centreVisible, hauteurVisible: () => table.getBoundingClientRect().height / etat.vue.zoom }); // feuilles de brouillon
  feuilles.brancherOutil(byId('btn-nouvelle-feuille')); // outil « Feuille de brouillon » : toucher ou glisser sur la table
  traces = initTraces({ table, monde, etat, voir: (id) => voyages?.voir(id), editer: (id, objet) => trajet.editer(id, objet) }); // les tracés restent sur les cartes
  trajetRef = trajet; // la vue qui bouge redessine le tracé
  jetons = initJetons({ table, monde, bande: byId('jetons-bande'), etat, sauver, zExtremes, voirFiche }); // jetons et médaillons
  // Dés : l'outil sous les jetons ; les jets restent posés sur la table.
  const sessions = initSessions({ etat, sauver }); // menu « Sessions » : les sessions archivées du chat
  chat = initChat({ etat, sauver, surSessions: sessions.rafraichir, lancerDes: (lances, fin) => { chat?.ouvrir(); void des.lancerDansBac(() => ({ des: lances, fin }), { garder: true }); } }); // chat : historique et menu « qui parle »
  objets?.ecranJoueur.brancherChat(chat); // les joueurs écrivent et jettent des dés dans ce chat
  initCombat({ hote: byId('table').parentElement ?? table, bouton: byId('btn-combat'), etat, sauver, ecrireLignes: (l) => chat?.ecrireLignes(l), voirFiche, lancer: (p, qui, apres) => lancerJet(p, qui, apres) }); // combat : outil rapide et panneau de suivi
  const des = initDes({ table, monde, barre: byId('barre-des'), resultat: byId('des-resultat'), surJetBac: (j) => chat?.ecrireJet(j), bac: byId('chat-bac'), panneauChat: byId('chat-fenetre'), chatOuvert: () => etat.chat.ouvert, etat, sauver, zExtremes, zoom: () => etat.vue.zoom, pointCanevas: (cx, cy) => { const t = table.getBoundingClientRect(); return versCanevas(etat.vue, cx - t.left, cy - t.top); }, centreVisible: () => {
    const t = table.getBoundingClientRect(); const volet = byId('volet').getBoundingClientRect(); // partie libre : le volet vient sur la table
    const cache = etat.volet ? Math.max(0, Math.min(t.width * 0.7, volet.right - t.left)) : 0;
    const c = versCanevas(etat.vue, cache + (t.width - cache) / 2, t.height / 2);
    return { x: c.x, y: c.y, largeur: (t.width - cache) / etat.vue.zoom };
  } });
  // Double-clic ou double-toucher sur un objet : la vue le cadre en grand ; un second sur le même objet ramène la vue d'avant.
  let dernier: { t: number; x: number; y: number } | null = null; // dernier toucher bref
  let debutToucher: { t: number; x: number; y: number } | null = null; // toucher en cours
  table.addEventListener('pointerdown', (e) => { debutToucher = e.isPrimary ? { t: performance.now(), x: e.clientX, y: e.clientY } : null; }, true);
  table.addEventListener('pointerup', (e) => {
    const d = debutToucher; debutToucher = null; // toucher fini
    if (!d || !e.isPrimary || performance.now() - d.t > 350 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) { dernier = null; return; } // trop long ou déplacé : pas un tap
    const cible = document.elementFromPoint(e.clientX, e.clientY); // où on a touché (la table capture le pointeur : e.target serait elle)
    if (cible?.closest('input, textarea, button, select, [contenteditable], .fp-hex-carte, .fp-aide, .fp-menu, .fp-bulle, .fp-option, .tb-radial, .fiche-edition, .poignee')) { dernier = null; return; } // un champ : le double-clic garde l'édition
    if (cible?.closest('[data-objet-type="jeton"]:not(.jeton-petit)')) { dernier = null; return; } // un jeton gère lui-même son double toucher (menu radial)
    const maintenant = performance.now();
    if (!dernier || maintenant - dernier.t > 350 || Math.hypot(e.clientX - dernier.x, e.clientY - dernier.y) > 24) { dernier = { t: maintenant, x: e.clientX, y: e.clientY }; return; } // premier tap
    dernier = null; // deuxième tap
    const id = cible?.closest<HTMLElement>('[data-objet-id]')?.dataset.objetId; // objet touché
    if (!id) return; // le vide
    const r = rectDe(id); // zone à cadrer
    if (!r) { const j = etat.jetons.find((o) => o.id === id); if (j) voirFiche(j.persoId); return; } // jeton sans fiche posée : la fiche s'ouvre en grand
    if (zoomeSur === id && vueAvant) { const v = vueAvant; zoomeSur = null; vueAvant = null; cadrage = true; regler(v); cadrage = false; return; } // retour à la vue d'avant
    const avant = etat.vue; cadrer(r); vueAvant = zoomeSur === null ? avant : vueAvant; zoomeSur = id; // cadre (on garde la toute première vue)
  }, true);
  // Un doigt (ou la souris) posé sur un champ ou un hexagone d'une fiche : on le laisse agir, mais s'il glisse ou qu'un 2e doigt arrive, la table reprend la main (déplacement, pincement).
  definirPjSurTable(() => etat.fiches.map((o) => o.persoId)); // les fiches de voyage proposent ces PJ
  const SUR_CHAMP = 'input, textarea, select, button, .fp-hex-carte, .fp-menu, .fp-aide'; // ce qui reçoit d'abord le doigt
  const SAUF_REPRISE = '.fp-evt-poignee, .fp-pas, .fp-fleche, .fp-menu, .fp-option'; // gestes propres : la table ne les reprend pas
  let candidat: { id: number; x: number; y: number; x0: number; y0: number; tactile: boolean } | null = null; // doigt posé sur un champ
  const reprendre = (id: number, p: { x: number; y: number }): void => {
    try { table.setPointerCapture(id); } catch { /* pointeur déjà levé */ }
    pointeurs.set(id, p); table.classList.add('saisie'); // la table suit ce doigt
    if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; depart = { v: etat.vue, a, b }; } // début de pincement
  };
  table.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !(e.target instanceof Element) || !e.target.closest('.objet-fiche, .objet-voyage')) return; // seulement sur une fiche
    if (candidat && candidat.id !== e.pointerId) { // 2e doigt pendant qu'un premier est sur un champ : pincement
      const c = candidat; candidat = null; reprendre(c.id, { x: c.x, y: c.y }); reprendre(e.pointerId, position(e)); e.stopPropagation(); return;
    }
    if (pointeurs.size >= 1 && e.target.closest(SUR_CHAMP)) { reprendre(e.pointerId, position(e)); e.stopPropagation(); return; } // la table pince déjà : ce doigt s'y joint
    if (e.target.closest(SUR_CHAMP) && !e.target.closest(SAUF_REPRISE)) { const p = position(e); candidat = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, tactile: e.pointerType !== 'mouse' && e.pointerType !== 'pen' }; }
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!candidat || candidat.id !== e.pointerId) return;
    const p = position(e); candidat.x = p.x; candidat.y = p.y;
    const texte = e.target instanceof Element && e.target.closest('input, textarea'); // en souris, glisser dans un champ sélectionne le texte
    if (Math.hypot(p.x - candidat.x0, p.y - candidat.y0) > 10 && (candidat.tactile || !texte)) { const c = candidat; candidat = null; reprendre(c.id, { x: c.x0, y: c.y0 }); }
  }, true);
  const finCandidat = (e: PointerEvent): void => { if (candidat && candidat.id === e.pointerId) candidat = null; }; // doigt levé
  document.addEventListener('pointerup', finCandidat, true); document.addEventListener('pointercancel', finCandidat, true);
  table.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; // clic droit : pas de déplacement (il ouvre le menu radial des objets)
    fiches?.deselectionner(); // idem pour les fiches
    voyages?.deselectionner(); // et les voyages
    adversaires?.deselectionner(); // et les adversaires
    if (!(e.target instanceof Element && e.target.closest('.objet-feuille'))) feuilles?.deselectionner(); // et les feuilles (sauf toucher sur une feuille : elle gère son choix)
    jetons?.deselectionner(); // et les jetons
    objets?.deselectionner(); // un clic dans le vide désélectionne (les cartes arrêtent l'événement avant)
    table.setPointerCapture(e.pointerId); // on suit le doigt même hors de la table
    pointeurs.set(e.pointerId, position(e)); // retient
    table.classList.add('saisie'); // curseur « main fermée »
    if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts
      depart = { v: etat.vue, a, b }; // début du pincement
    }
  });
  table.addEventListener('pointermove', (e) => {
    if (radialOuvert()) { pointeurs.delete(e.pointerId); depart = null; return; } // menu radial ouvert : le mouvement sert à viser, la table ne bouge pas
    const avant = pointeurs.get(e.pointerId); // dernière position de ce pointeur
    if (!avant) return; // pas enfoncé
    const p = position(e); // nouvelle position
    pointeurs.set(e.pointerId, p); // met à jour
    if (pointeurs.size === 1) regler(deplacer(etat.vue, p.x - avant.x, p.y - avant.y)); // un doigt : glisse
    else if (pointeurs.size === 2 && depart) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts maintenant
      regler(pincer(depart.v, depart.a, depart.b, a, b)); // déplace et zoome
    }
  });
  const lacher = (e: PointerEvent): void => {
    pointeurs.delete(e.pointerId); // ce pointeur est levé
    depart = null; // fin du pincement
    if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; depart = { v: etat.vue, a, b }; } // il en reste deux (trois doigts posés) : nouveau départ
    if (pointeurs.size === 0) table.classList.remove('saisie'); // curseur normal
  };
  table.addEventListener('pointerup', lacher); // doigt levé
  table.addEventListener('pointercancel', lacher); // geste interrompu
  table.addEventListener('wheel', (e) => {
    e.preventDefault(); // la page ne défile pas
    const p = { x: e.clientX - table.getBoundingClientRect().left, y: e.clientY - table.getBoundingClientRect().top }; // curseur
    regler(zoomerAutour(etat.vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), p.x, p.y)); // zoom autour du curseur
  }, { passive: false });

  // Tactile : balayer depuis le bord ouvre le volet (gauche) ou le chat (droite) ; les balayer vers leur bord les replie.
  initGestesPanneaux({ voletOuvert: () => etat.volet, regleVolet, chatOuvert: () => etat.chat.ouvert, regleChat: (o) => { if (o) chat?.ouvrir(); else chat?.fermer(); } });
  // Toucher une compétence sur une fiche : le personnage lance ses dés dans le bac du chat, l'étiquette est dite par lui.
  // Lance les dés d'un jet de L'Anneau Unique dans le bac du chat, le résultat étant dit par `qui` (un personnage ou un PNJ).
  const lancerJet = (p: ParamsJet, qui: Locuteur, apres?: (r: ResultatJet) => void): void => {
    chat?.ouvrir(); // le bac doit être visible pour que les dés y roulent
    void des.lancerDansBac((mode, modif, modifDes) => {
      const auto = modeAutomatique(p.favorite, mode); // favorite : dé du Destin favorisé
      const md = modifDes + (p.desEnPlus ?? 0); const note = [auto.note, ...(p.notes ?? [])].filter((n): n is string => !!n).join(' · ') || null; // dés du contexte (positions) en plus de la boîte « Modifier »
      const lances = desJetAnneau(p.rang + md, auto.mode, rngSur); const r = evaluerJetAnneau(lances, p, auto.mode, modif, note, md);
      return { des: lances, fin: () => { chat?.ecrireResultat(qui, r.lignes, r.total, r.des, r.verdict); apres?.(r); } };
    });
    if (document.querySelector('dialog[open]')) showToast(`${p.nom} : dés lancés dans le chat de la table.`, 'ok'); // fiche ouverte en grand : le chat est derrière
  };
  surLancerCompetence((fiche, id) => {
    const p = parametresJet(fiche, id); if (!p) return;
    lancerJet(p, { type: 'perso', persoId: fiche.id, nom: fiche.nom.trim() || 'Sans nom' });
  });
  // Menu Oracles : le résultat s'écrit en lignes Lonelog dans le chat ; le Oui/Non d'Arpenteur jette un dé du Destin dans le bac.
  const pilote = initVoletOracles({
    ecrire: (lignes) => chat?.ecrireLignes(lignes),
    lancerDestin: (fin) => { chat?.ouvrir(); void des.lancerDansBac(() => { const d = tirerUn('d12a', rngSur); return { des: [d], fin: () => fin(d.face) }; }, { garder: true }); },
    questionSaisie: () => chat?.questionSaisie() ?? '',
  });
  oraclesPoses = initOraclesTable({ table, monde, etat, sauver, zExtremes, cadrer, pilote }); // feuilles d'oracle posées sur la table
  window.addEventListener('pagehide', () => void saveJson(CLE, etat)); // dernière sauvegarde à la fermeture
  document.addEventListener('myrpgapp:enregistrer', () => { window.clearTimeout(minuteur); void saveJson(CLE, etat); }); // un export ou un changement de table demande l'état à jour tout de suite
  afficher(); // premier dessin
}
