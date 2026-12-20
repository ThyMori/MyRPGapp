// Dés sur la table : l'outil sous les jetons (toucher = choisir les dés, appui long = menu radial des réglages), les dés qui roulent et restent posés, l'infobulle du jet, l'effacement.
// Les données (jets) sont dans l'état de la table (src/table/jets.ts) ; ce fichier ne fait que le dessin et les gestes.
import { BARRE_DES, COULEURS, MATIERES, MULTIPLICATEURS, NOM_DE, TAILLES, choixMultiple, texteModifDes, desPhysiques, faceAuHasard, resumer, rngSur, tailleDe, typeLance, type Choix, type DePhysique, type DeTire, type ModeJet, type Forme, type TypeChoix } from '../table/des'; // dés
import { resumerTable } from '../table/totalTable'; // total de tous les jets
import { ajusterModifDes, appliquerModifDes, basculerMode, tirerAvecMode } from '../table/modif'; // modificateur, avantage
import { creerJet, poserJet, retirerJet, type ObjetJet } from '../table/jets'; // jets
import type { EtatTable } from '../table/etat'; // état de la table
import { jouerLancer } from '../audio/sonDes'; // sons
import { creerFigureDe, installerDefsDes } from '../ui/figureDe'; // dessin des dés
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { ouvrirRadial, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { showToast } from '../ui/toast'; // messages
import type { SceneDes } from '../dice3d/scene'; // scène 3D (type seulement : le code se charge à la demande)
import { couleursDe, grainePourId } from '../dice3d/couleurs'; // couleurs du dé

// Ce que la table fournit.
export interface FournituresDes {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  barre: HTMLElement; // la barre de dés, en bas
  resultat: HTMLElement; // zone du résultat, en bas
  bac?: HTMLElement; // le bac à dés du chat (dés jetés dans la fenêtre de chat)
  panneauChat?: HTMLElement; // la fenêtre de chat (lâcher un dé dessus = le jeter dans le bac)
  chatOuvert?: () => boolean; // la fenêtre de chat est-elle dépliée ? (alors un simple toucher jette dans le bac)
  surJetBac?: (jet: ObjetJet) => void; // appelé quand un jet du bac est posé (le chat l'écrit en étiquette)
  surJet?: (jet: ObjetJet) => void; // appelé quand un jet est posé (le chat l'écrit dans l'historique)
  etat: EtatTable; // état
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // z des objets
  pointCanevas: (clientX: number, clientY: number) => { x: number; y: number }; // point de l'écran → canevas
  zoom: () => number; // zoom de la table (netteté de la 3D)
  centreVisible: () => { x: number; y: number; largeur: number }; // centre de la partie visible (canevas) et sa largeur
}

const MS_ROULE = [850, 1350]; // durée du roulement d'un dé (ms)

// Ce que les dés rendent à la table.
export interface DesTable {
  // Jette dans le bac du chat des dés choisis par `fabrique` (qui reçoit l'avantage et le modificateur en attente) ; `fin` est appelé quand les dés sont posés.
  lancerDansBac: (fabrique: (mode: ModeJet, modif: number, modifDes: number) => { des: DeTire[]; fin: () => void }, options?: { garder?: boolean }) => Promise<void>; // garder : l'avantage et le modificateur en attente ne sont pas consommés (jet sans rapport avec eux, comme un oracle)
}

export function initDes(f: FournituresDes): DesTable {
  const { table, monde, etat } = f;
  installerDefsDes(); // dégradés partagés
  const dessins = new Map<string, HTMLElement>(); // id du jet → son dessin
  const enfonce = new Set<string>(); // jets en train de s'enfoncer
  let bulle: HTMLElement | null = null; // infobulle
  const rng = (): number => Math.random();

  // ---------- 3D à la demande ----------
  // La scène 3D (Three.js, ~500 Ko) ne se charge qu'au premier besoin. undefined = pas encore essayé ; null = indisponible (pas de WebGL…) : on garde les dés 2D.
  let scene3: SceneDes | null | undefined;
  let chargement: Promise<SceneDes | null> | null = null;
  const assurer3D = (): Promise<SceneDes | null> => {
    if (scene3 !== undefined) return Promise.resolve(scene3);
    chargement ??= import('../dice3d/scene').then((m) => { scene3 = m.SceneDes.creer(); return scene3; }).catch((e: unknown) => { console.warn('3D indisponible :', e); scene3 = null; return null; });
    return chargement;
  };
  const lancerMs = (): number => MS_ROULE[0] + Math.random() * (MS_ROULE[1] - MS_ROULE[0]);

  // ---------- Résultat en bas et infobulle ----------
  const remplir = (zone: HTMLElement, j: ObjetJet): void => {
    const r = resumer(j.des, j.modif, j.mode);
    zone.replaceChildren();
    for (const l of r.lignes) { const p = document.createElement('div'); p.className = 'des-detail'; p.textContent = l; zone.append(p); } // textContent : jamais de HTML
    const t = document.createElement('div'); t.className = 'des-total'; t.textContent = `Total : ${r.total}`; zone.append(t);
  };
  // Fenêtre du bas : le détail de chaque jet encore posé et leur total. Elle se met à jour à chaque lancer et à chaque effacement.
  const enVol = new Set<string>(); // jets qui roulent encore (pas comptés avant l'arrêt des dés)
  const MAX_LIGNES = 6; // lignes de jets montrées (le total compte tous les jets)
  const rafraichirTotal = (): void => {
    const exclus = new Set([...enVol, ...enfonce]), t = resumerTable(etat.jets, exclus);
    if (t.jets.length === 0) { f.resultat.hidden = true; f.resultat.replaceChildren(); return; }
    f.resultat.replaceChildren();
    const reste = t.jets.length - MAX_LIGNES;
    if (reste > 0) { const p = document.createElement('div'); p.className = 'des-detail'; p.textContent = `… et ${reste} jet${reste > 1 ? 's' : ''} de plus`; f.resultat.append(p); }
    for (const l of t.jets.slice(-MAX_LIGNES)) {
      const ligne = document.createElement('div'); ligne.className = 'des-jet';
      const a = document.createElement('span'); a.className = 'des-detail'; a.textContent = l.texte; // textContent : jamais de HTML
      const b = document.createElement('span'); b.className = 'des-jet-total'; b.textContent = `= ${l.total}`;
      ligne.append(a, b); f.resultat.append(ligne);
    }
    const tot = document.createElement('div'); tot.className = 'des-total'; tot.textContent = t.jets.length > 1 ? `Total de la table : ${t.total}` : `Total : ${t.total}`; f.resultat.append(tot);
    f.resultat.hidden = false;
  };
  f.resultat.addEventListener('click', () => { f.resultat.hidden = true; }); // toucher la fenêtre la masque jusqu'au prochain lancer
  const cacherBulle = (): void => { bulle?.remove(); bulle = null; };
  const placerBulle = (e: PointerEvent): void => {
    if (!bulle) return;
    const r = table.getBoundingClientRect();
    const x = Math.min(e.clientX - r.left + 14, r.width - bulle.offsetWidth - 6), y = Math.min(e.clientY - r.top + 14, r.height - bulle.offsetHeight - 6);
    bulle.style.left = `${Math.max(4, x)}px`; bulle.style.top = `${Math.max(4, y)}px`;
  };

  // ---------- Dessin d'un jet ----------
  type Anim = { figures: { fig: ReturnType<typeof creerFigureDe>; p: DePhysique; pos: HTMLElement }[]; toile?: HTMLCanvasElement; tourne3D?: () => number; poser3D?: () => void };
  // Paramètres d'un jet pour la scène 3D.
  const params3D = (j: ObjetJet, racine: HTMLElement, zoom = f.zoom()): import('../dice3d/scene').ParamsJet => {
    const c = couleursDe(racine);
    return { des: desPhysiques(j.des), poses: j.poses, taille: j.taille, matiere: j.matiere, couleur: c.corps, encre: c.encre, zoom, graine: grainePourId(j.id) };
  };
  const construire = (j: ObjetJet, aLancer = false, hote: HTMLElement = monde, zoom = f.zoom()): { racine: HTMLElement; anim: Anim } => {
    const racine = document.createElement('div'); racine.className = 'jet-des'; racine.dataset.objetType = 'jet'; racine.dataset.jetId = j.id;
    racine.dataset.deMatiere = j.matiere; racine.dataset.deCouleur = j.couleur;
    racine.style.cssText = `left:${j.x}px;top:${j.y}px;z-index:${j.z}`;
    const phys = desPhysiques(j.des); const anim: Anim = { figures: [] };
    hote.append(racine); // dans la page tout de suite : les variables CSS des couleurs se lisent sur l'élément
    const trois = scene3 ?? null;
    if (trois) { // dés 3D : une image dessinée par la scène, et des zones rondes invisibles pour toucher les dés
      const toile = document.createElement('canvas'); toile.className = 'jet-3d'; racine.append(toile); anim.toile = toile;
      phys.forEach((_, i) => {
        const pose = j.poses[i] ?? { dx: 0, dy: 0, rot: 0 };
        const pos = document.createElement('div'); pos.className = 'de-pos de-zone';
        pos.style.cssText = `left:${pose.dx - j.taille / 2}px;top:${pose.dy - j.taille / 2}px;width:${j.taille}px;height:${j.taille}px`;
        pos.classList.toggle('ecarte', phys[i].ecarte === true); racine.append(pos);
      });
      try {
        anim.poser3D = (): void => trois.poser(toile, params3D(j, racine, zoom));
        anim.tourne3D = (): number => trois.lancer(toile, params3D(j, racine, zoom), () => undefined);
        if (!aLancer) anim.poser3D(); // un jet qui va rouler n'est pas d'abord dessiné posé
        return { racine, anim };
      }
      catch (e) { console.warn('Dessin 3D impossible, retour aux dés 2D :', e); scene3 = null; racine.replaceChildren(); anim.toile = undefined; } // repli 2D
    }
    phys.forEach((p, i) => {
      const pose = j.poses[i] ?? { dx: 0, dy: 0, rot: 0 };
      const pos = document.createElement('div'); pos.className = phys[i].ecarte ? 'de-pos ecarte' : 'de-pos';
      pos.style.cssText = `left:${pose.dx - j.taille / 2}px;top:${pose.dy - j.taille / 2}px;width:${j.taille}px;height:${j.taille}px`;
      const fig = creerFigureDe(p); fig.el.style.transform = `rotate(${pose.rot}deg)`;
      pos.append(fig.el); racine.append(pos); anim.figures.push({ fig, p, pos });
    });
    return { racine, anim };
  };

  // Effacer : les dés s'enfoncent dans la table, puis disparaissent.
  const effacer = (j: ObjetJet): void => {
    if (enfonce.has(j.id)) return;
    enfonce.add(j.id); cacherBulle();
    const racine = dessins.get(j.id); rafraichirTotal();
    const finir = (): void => { enfonce.delete(j.id); racine?.remove(); dessins.delete(j.id); etat.jets = retirerJet(etat.jets, j.id); enfonce.delete(j.id); rafraichirTotal(); f.sauver(); };
    if (!racine || matchMedia('(prefers-reduced-motion: reduce)').matches) { finir(); return; }
    const pos = [...racine.querySelectorAll<HTMLElement>('.de-pos, .jet-3d')];
    pos.forEach((p, i) => p.animate([{ transform: 'scale(1)', opacity: 1, filter: 'blur(0) brightness(1)' }, { transform: 'scale(0.45) translateY(8%)', opacity: 0, filter: 'blur(2px) brightness(0.4)' }], { duration: 700, delay: i * 40, easing: 'ease-in', fill: 'forwards' }));
    window.setTimeout(finir, 700 + pos.length * 40 + 30);
  };

  // Gestes d'un dé : survol (infobulle), un clic ou un seul toucher efface tout le jet.
  const brancher = (racine: HTMLElement, j: ObjetJet): void => {
    racine.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || enfonce.has(j.id)) return;
      cacherBulle(); bulle = document.createElement('div'); bulle.className = 'des-bulle'; remplir(bulle, j); table.append(bulle); placerBulle(e);
    });
    racine.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') placerBulle(e); });
    racine.addEventListener('pointerleave', cacherBulle);
    racine.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation(); // la table ne bouge pas
      const x0 = e.clientX, y0 = e.clientY, t0 = performance.now(), tolerance = e.pointerType === 'mouse' ? 8 : 20; // un doigt bouge toujours un peu
      const fin = (ev: PointerEvent): void => {
        window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', annule, true);
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > tolerance || performance.now() - t0 > 700) return; // glissé ou appui long : rien
        effacer(j);
      };
      const annule = (): void => { window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', annule, true); };
      window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', annule, true);
    });
  };

  // Le roulement : chaque dé arrive en tournant, les faces défilent, puis il se pose.
  const rouler = (j: ObjetJet, anim: Anim): number => {
    const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (anim.tourne3D) { if (reduit) { anim.poser3D?.(); return 0; } return anim.tourne3D(); } // dés 3D : la scène les fait rouler jusqu'à leur place
    let maxi = 0;
    anim.figures.forEach(({ fig, p, pos }, i) => {
      const pose = j.poses[i] ?? { dx: 0, dy: 0, rot: 0 };
      if (reduit) return;
      const duree = lancerMs(); maxi = Math.max(maxi, duree);
      const a = Math.random() * Math.PI * 2, d = j.taille * (4 + Math.random() * 3); // d'où il arrive
      const sx = Math.cos(a) * d, sy = Math.sin(a) * d;
      const tours = (Math.random() < 0.5 ? -1 : 1) * (540 + Math.random() * 540);
      pos.animate([
        { transform: `translate(${sx}px,${sy}px) scale(1.35)`, offset: 0 },
        { transform: `translate(${sx * 0.2}px,${sy * 0.2}px) scale(1.12)`, offset: 0.62, easing: 'ease-in' },
        { transform: 'translate(0,0) scale(1)', offset: 0.78 },
        { transform: 'translate(0,0) scale(1.08)', offset: 0.88 },
        { transform: 'translate(0,0) scale(1)', offset: 1 },
      ], { duration: duree, easing: 'cubic-bezier(.2,.7,.35,1)' });
      fig.el.animate([{ transform: `rotate(${pose.rot + tours}deg)` }, { transform: `rotate(${pose.rot}deg)` }], { duration: duree, easing: 'cubic-bezier(.15,.6,.3,1)' });
      // Les faces défilent de plus en plus lentement, puis la vraie face s'arrête.
      const debut = performance.now();
      const defile = (): void => {
        const t = performance.now() - debut;
        if (t >= duree * 0.8) { fig.face(p); return; }
        fig.face({ forme: p.forme, face: faceAuHasard(p.forme, rng) });
        window.setTimeout(defile, 45 + (t / duree) * 160);
      };
      defile();
    });
    return maxi;
  };

  // ---------- Bac à dés du chat ----------
  // Les dés jetés dans la fenêtre de chat roulent dans le bac, n'entrent pas dans l'état de la table ; le chat écrit le résultat en étiquette. Le jet précédent est retiré au lancer suivant (ou en touchant le bac).
  let racineBac: HTMLElement | null = null;
  let minuteurBac: number | undefined;
  const viderBac = (): void => { window.clearTimeout(minuteurBac); racineBac?.remove(); racineBac = null; f.bac?.classList.remove('actif'); }; // le bac disparaît : il ne prend de place que pendant un lancer
  f.bac?.addEventListener('click', viderBac);
  const lancerBac = (des: DeTire[], reduit: boolean, reg: typeof etat.des.reglages, modif: number, mode: ModeJet, fin: (jet: ObjetJet) => void = (j) => f.surJetBac?.(j)): void => {
    const bac = f.bac as HTMLElement; viderBac(); bac.classList.add('actif'); // visible avant la mesure
    const r = bac.getBoundingClientRect(), n = Math.max(1, desPhysiques(des).length);
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.3))), lignes = Math.ceil(n / cols);
    const taille = Math.max(14, Math.min(44, r.width / (cols * 1.3 + 0.4), r.height / (lignes * 1.3 + 0.4))); // les dés tiennent dans le bac
    const jet = creerJet(crypto.randomUUID(), { x: r.width / 2, y: r.height / 2 }, taille, reg.matiere, reg.couleur, des, 1, Date.now(), rng, modif, mode);
    etat.des.modif = 0; etat.des.modifDes = 0; etat.des.mode = 'normal'; majBoite(); // le modificateur et l'avantage ne servent qu'une fois
    if (reduit) showToast('Avantage / désavantage : 10 dés demandés au plus (20 dés jetés).', 'ok');
    const { racine, anim } = construire(jet, true, bac, 1); racineBac = racine;
    const ms = rouler(jet, anim);
    jouerLancer(jet.matiere, desPhysiques(jet.des).length, ms / 1000);
    f.sauver();
    window.setTimeout(() => { fin(jet); minuteurBac = window.setTimeout(viderBac, 2500); }, ms + 80); // l'étiquette arrive, puis le bac se retire arrive dans la conversation quand les dés sont posés
  };

  // ---------- Lancer ----------
  // Lance ces dés ; `ou` = où ils tombent (point du canevas), sinon au centre de ce qu'on voit.
  const lancer = async (choix: Choix, ou?: { x: number; y: number }, versBac = false): Promise<void> => {
    await assurer3D(); // (déjà prête, en général)
    const reg = etat.des.reglages;
    const mode = etat.des.mode, modif = etat.des.modif;
    const { des, reduit } = tirerAvecMode(appliquerModifDes(choix, etat.des.modifDes), reg, mode, rngSur); // les dés de la boîte « Modifier » s'ajoutent ici
    if (des.length === 0) return;
    if (versBac && f.bac) { lancerBac(des, reduit, reg, modif, mode); return; } // dés jetés dans la fenêtre de chat
    const c = f.centreVisible();
    const hasard = c.largeur * 0.08;
    const base = ou ?? c;
    const centre = { x: base.x + (Math.random() - 0.5) * hasard * 2, y: base.y + (Math.random() - 0.5) * hasard * 2 };
    const avant = etat.jets.length;
    const jet = creerJet(crypto.randomUUID(), centre, tailleDe(reg.taille, c.largeur), reg.matiere, reg.couleur, des, f.zExtremes().max + 1, Date.now(), rng, modif, mode);
    etat.jets = poserJet(etat.jets, jet);
    if (etat.jets.length === avant) { showToast('Trop de jets sur la table : clique sur des dés pour en effacer.', 'error'); return; }
    etat.des.modif = 0; etat.des.modifDes = 0; etat.des.mode = 'normal'; majBoite(); // le modificateur et l'avantage ne servent qu'une fois
    if (reduit) showToast('Avantage / désavantage : 10 dés demandés au plus (20 dés jetés).', 'ok');
    const { racine, anim } = construire(jet, true); dessins.set(jet.id, racine); brancher(racine, jet);
    const ms = rouler(jet, anim);
    jouerLancer(jet.matiere, desPhysiques(jet.des).length, ms / 1000);
    f.sauver();
    enVol.add(jet.id);
    window.setTimeout(() => { enVol.delete(jet.id); rafraichirTotal(); f.surJet?.(jet); }, ms + 80); // le total se met à jour quand les dés sont posés
  };

  // ---------- Menu radial des réglages ----------
  const reglage = (): typeof etat.des.reglages => etat.des.reglages;
  const noter = (): void => { f.sauver(); dessinerBarre(); const r = reglage(); showToast(`Dés : ${MATIERES.find((m) => m.id === r.matiere)?.nom}, ${TAILLES.find((t) => t.id === r.taille)?.nom.toLowerCase()}, ${COULEURS.find((c) => c.id === r.couleur)?.nom.toLowerCase()}${r.anneau ? ', D12 Anneau' : ''}${r.runes ? ', D6 runes' : ''}.`, 'ok'); };
  const entrees = (): EntreeRadial[] => {
    const r = reglage();
    return [
      { libelle: 'Réglages', signe: '⚙', sous: [
        { libelle: 'Matière', signe: '◈', sous: MATIERES.map((m) => ({ libelle: m.nom, signe: r.matiere === m.id ? '●' : '○', action: () => { r.matiere = m.id; noter(); } })) },
        { libelle: 'Taille', signe: '⤢', sous: TAILLES.map((t) => ({ libelle: t.nom, signe: r.taille === t.id ? '●' : '○', action: () => { r.taille = t.id; noter(); } })) },
        { libelle: 'Couleur', signe: '◐', sous: COULEURS.map((c) => ({ libelle: c.nom, signe: r.couleur === c.id ? '●' : '○', action: () => { r.couleur = c.id; noter(); } })) },
      ] },
      { libelle: r.anneau ? 'D12 Anneau' : 'D12', signe: r.anneau ? '◎' : '⬠', action: () => { r.anneau = !r.anneau; noter(); } },
      { libelle: r.runes ? 'D6 runes' : 'D6', signe: r.runes ? 'ᚱ' : '⚀', action: () => { r.runes = !r.runes; noter(); } },
    ];
  };

  // ---------- La barre de dés ----------
  const liste = f.barre.querySelector<HTMLElement>('#barre-des-liste') as HTMLElement;
  const plier = f.barre.querySelector<HTMLElement>('#barre-des-plier') as HTMLElement;
  const reglagesBtn = f.barre.querySelector<HTMLElement>('#barre-des-reglages') as HTMLElement;
  // Ce qu'on écrit sur l'icône de chaque dé.
  const ETIQUETTE: Record<TypeChoix, string> = { d2: '2', d4: '4', d6: '6', d8: '8', d10: '10', d12: '12', d20: '20', d100: '00' };
  // Icône d'un dé de la barre en mini-rendu 3D (remplace le dessin 2D quand la scène est prête).
  const icones3D = (): void => {
    const trois = scene3; if (!trois) return;
    for (const bouton of liste.querySelectorAll<HTMLElement>('.de-bouton')) {
      const t = bouton.dataset.de as TypeChoix, reel = typeLance(t, etat.des.reglages);
      try {
        const c = couleursDe(bouton), toile = document.createElement('canvas');
        const des: DePhysique[] = t === 'd100' ? [{ forme: 'dizaines', face: 0 }, { forme: 'unites', face: 0 }] : [{ forme: reel as Forme, face: reel === 'd12a' ? 12 : reel === 'd6s' ? 6 : t === 'd10' ? 10 : Number(t.slice(1)) }];
        const taille = t === 'd100' ? 30 : 40, poses = t === 'd100' ? [{ dx: -17, dy: 0, rot: 0 }, { dx: 17, dy: 0, rot: 0 }] : [{ dx: 0, dy: 0, rot: 0 }];
        trois.icone(toile, { des, poses, taille, matiere: etat.des.reglages.matiere, couleur: c.corps, encre: c.encre, zoom: 1, graine: 1.7 }, t === 'd100' ? 52 : 46);
        bouton.replaceChildren(toile);
      } catch (e) { console.warn('Icône 3D impossible :', e); return; }
    }
  };
  const dessinerBarre = (): void => {
    const r = etat.des.reglages;
    liste.replaceChildren();
    for (const t of BARRE_DES) {
      const reel = typeLance(t, r); // d6 ↔ d6 runes, d12 ↔ d12 Anneau
      const forme: Forme = t === 'd100' ? 'dizaines' : (reel as Forme);
      const bouton = document.createElement('button'); bouton.type = 'button'; bouton.className = 'de-bouton jet-des';
      bouton.dataset.deMatiere = r.matiere; bouton.dataset.deCouleur = r.couleur; bouton.dataset.de = t;
      bouton.setAttribute('aria-label', `Lancer un ${NOM_DE[reel]} (clic droit : plusieurs)`); bouton.title = `${NOM_DE[reel]} : toucher ou glisser sur la table. Clic droit : plusieurs.`;
      const face = reel === 'd12a' ? 12 : reel === 'd6s' ? 6 : t === 'd100' ? 0 : t === 'd10' ? 10 : Number(t.slice(1));
      const fig = creerFigureDe({ forme, face });
      if (t === 'd10') { const tx = fig.el.querySelector('.de-chiffre'); if (tx) tx.textContent = ETIQUETTE.d10; } // le D10 écrit « 10 » sur son icône
      bouton.append(fig.el); liste.append(bouton); brancherDe(bouton, t);
    }
    void assurer3D().then((sc) => { if (sc) icones3D(); }); // puis les mini-rendus 3D
  };
  const replier = (oui: boolean): void => { f.barre.classList.toggle('repliee', oui); plier.setAttribute('aria-expanded', String(!oui)); plier.setAttribute('aria-label', oui ? 'Déplier la barre de dés' : 'Replier la barre de dés'); };
  plier.addEventListener('click', () => { etat.des.barreRepliee = !etat.des.barreRepliee; replier(etat.des.barreRepliee); f.sauver(); });

  // Une copie de l'icône d'un dé (canevas 3D ou dessin 2D).
  const copieIcone = (bouton: HTMLElement): HTMLElement | null => {
    const src = bouton.querySelector('canvas, svg'); if (!src) return null;
    if (src instanceof HTMLCanvasElement) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.style.cssText = src.style.cssText; c.getContext('2d')?.drawImage(src, 0, 0); return c; }
    return src.cloneNode(true) as unknown as HTMLElement;
  };

  // Plusieurs dés choisis : ils suivent la souris, un clic (ou un toucher) sur la table les lance là ; Échap annule.
  let annulerMultiple: (() => void) | null = null;
  const poserPlusieurs = (t: TypeChoix, n: number, x0: number, y0: number): void => {
    annulerMultiple?.();
    const bouton = liste.querySelector<HTMLElement>(`[data-de="${t}"]`);
    const fantome = document.createElement('div'); fantome.className = 'de-fantome-multi jet-des'; fantome.dataset.deMatiere = etat.des.reglages.matiere; fantome.dataset.deCouleur = etat.des.reglages.couleur;
    for (let i = 0; i < Math.min(3, n); i++) { const c = bouton ? copieIcone(bouton) : null; if (c) { const w = document.createElement('div'); w.className = 'de-copie'; w.append(c); fantome.append(w); } }
    const nb = document.createElement('div'); nb.className = 'de-nombre'; nb.textContent = `×${n}`; fantome.append(nb);
    document.body.append(fantome); table.classList.add('pose-des');
    const place = (x: number, y: number): void => { fantome.style.left = `${x}px`; fantome.style.top = `${y}px`; };
    place(x0, y0);
    const fin = (): void => { window.removeEventListener('pointermove', bouge, true); window.removeEventListener('pointerdown', bas, true); window.removeEventListener('pointerup', haut, true); window.removeEventListener('keydown', clavier, true); fantome.remove(); table.classList.remove('pose-des'); annulerMultiple = null; };
    const bouge = (e: PointerEvent): void => place(e.clientX, e.clientY);
    const surTable = (e: PointerEvent): boolean => { const sur = document.elementFromPoint(e.clientX, e.clientY); return !!sur && table.contains(sur) && !f.barre.contains(sur); };
    const surChat = (e: PointerEvent): boolean => { const sur = document.elementFromPoint(e.clientX, e.clientY); return !!sur && !!f.panneauChat?.contains(sur); };
    let pris = false; // un appui sur la table est en cours
    const bas = (e: PointerEvent): void => {
      if (e.button !== 0) { fin(); return; } // clic droit ou autre : on annule
      if (!surTable(e) && !surChat(e)) { fin(); return; } // appui hors de la table et du chat (barre, volet…) : on annule
      pris = true; e.stopPropagation(); e.preventDefault(); place(e.clientX, e.clientY); // la table ne bouge pas
    };
    const haut = (e: PointerEvent): void => { if (!pris) return; e.stopPropagation(); fin(); if (surChat(e)) void lancer(choixMultiple(t, n), undefined, true); else if (surTable(e)) void lancer(choixMultiple(t, n), f.pointCanevas(e.clientX, e.clientY)); };
    const clavier = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fin(); } };
    annulerMultiple = fin;
    window.setTimeout(() => { window.addEventListener('pointermove', bouge, true); window.addEventListener('pointerdown', bas, true); window.addEventListener('pointerup', haut, true); window.addEventListener('keydown', clavier, true); }, 0);
    showToast(`${n} dés : clique sur la table pour les lancer (Échap : annuler).`, 'ok');
  };

  // Radial des multiplicateurs : ×2 à ×20 (comme Fantasy Grounds).
  let rayonMenu = { x: 0, y: 0 }; // où le menu s'est ouvert (le dé apparaît là, puis suit la souris)
  const radialMultiples = (t: TypeChoix, x: number, y: number, pid?: number): void => {
    rayonMenu = { x, y };
    ouvrirRadial(table, x, y, MULTIPLICATEURS.map((n) => ({ libelle: `×${n}`, signe: '⚄', action: () => { const m = rayonMenu; poserPlusieurs(t, n, m.x, m.y); } })), pid);
  };

  // Gestes d'un dé de la barre : toucher = lancer au centre ; glisser sur la table = lancer là où on lâche ; clic droit ou appui long = ×2…×20.
  function brancherDe(bouton: HTMLElement, t: TypeChoix): void {
    let radialFait = false; // le radial vient de s'ouvrir : le geste ne lance rien
    bouton.addEventListener('contextmenu', (e) => { e.preventDefault(); radialFait = true; radialMultiples(t, e.clientX, e.clientY); });
    bouton.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      radialFait = false; void assurer3D(); // la 3D se charge pendant qu'on prend le dé
      armerAppuiLong(e, (x, y, pid) => { radialFait = true; radialMultiples(t, x, y, pid); });
      const x0 = e.clientX, y0 = e.clientY; let fantome: HTMLElement | null = null;
      const bouge = (ev: PointerEvent): void => {
        if (radialFait || ev.pointerId !== e.pointerId) return;
        if (!fantome && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) { // il glisse : un dé suit le doigt
          fantome = document.createElement('div'); fantome.className = 'de-fantome jet-des'; fantome.dataset.deMatiere = etat.des.reglages.matiere; fantome.dataset.deCouleur = etat.des.reglages.couleur;
          const modele = copieIcone(bouton); if (modele) fantome.append(modele); document.body.append(fantome);
        }
        if (fantome) { fantome.style.left = `${ev.clientX}px`; fantome.style.top = `${ev.clientY}px`; }
      };
      const fin = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', fin, true);
        const glisse = fantome !== null; fantome?.remove(); fantome = null;
        if (radialFait || ev.type === 'pointercancel') return;
        if (!glisse) { void lancer({ [t]: 1 }, undefined, f.chatOuvert?.() === true); return; } // simple toucher : dans le bac si le chat est ouvert
        const sur = document.elementFromPoint(ev.clientX, ev.clientY);
        if (sur && f.panneauChat?.contains(sur)) void lancer({ [t]: 1 }, undefined, true); // lâché sur le chat : dans le bac
        else if (sur && table.contains(sur) && !f.barre.contains(sur)) void lancer({ [t]: 1 }, f.pointCanevas(ev.clientX, ev.clientY)); // lâché sur la table
      };
      window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', fin, true);
    });
  }

  // Boîte « Modifier ».
  const nombre = f.barre.querySelector<HTMLElement>('#modif-nombre') as HTMLElement;
  const majBoite = (): void => {
    nombre.textContent = texteModifDes(etat.des.modifDes);
    for (const b of f.barre.querySelectorAll<HTMLElement>('[data-mode]')) b.setAttribute('aria-pressed', String(etat.des.mode === b.dataset.mode));
  };
  for (const b of f.barre.querySelectorAll<HTMLElement>('[data-pas]')) b.addEventListener('click', () => { etat.des.modifDes = ajusterModifDes(etat.des.modifDes, Number(b.dataset.pas)); majBoite(); f.sauver(); });
  for (const b of f.barre.querySelectorAll<HTMLElement>('[data-mode]')) b.addEventListener('click', () => { etat.des.mode = basculerMode(etat.des.mode, b.dataset.mode === 'dis' ? 'dis' : 'adv'); majBoite(); f.sauver(); });
  (f.barre.querySelector('#modif-valeur') as HTMLElement).addEventListener('click', () => { etat.des.modif = 0; etat.des.modifDes = 0; etat.des.mode = 'normal'; majBoite(); f.sauver(); }); // toucher la valeur : tout remettre à zéro
  majBoite();
  reglagesBtn.addEventListener('click', () => { const r = reglagesBtn.getBoundingClientRect(); ouvrirRadial(table, r.left + r.width / 2, r.top + r.height / 2, entrees()); });
  replier(etat.des.barreRepliee); dessinerBarre();

  // ---------- Au démarrage : les jets restés sur la table ----------
  const reposer = (): void => { for (const j of etat.jets) { if (dessins.has(j.id)) continue; const { racine, anim } = construire(j); dessins.set(j.id, racine); brancher(racine, j); for (const x of anim.figures) x.fig.face(x.p); } };
  const lancerDansBac: DesTable['lancerDansBac'] = async (fabrique, options) => {
    if (!f.bac) return;
    await assurer3D(); // (déjà prête, en général)
    const { des, fin } = fabrique(etat.des.mode, etat.des.modif, etat.des.modifDes);
    if (options?.garder !== true) { etat.des.modif = 0; etat.des.modifDes = 0; etat.des.mode = 'normal'; majBoite(); } // le modificateur et l'avantage ne servent qu'une fois
    lancerBac(des, false, etat.des.reglages, 0, 'normal', () => fin());
  };

  if (etat.jets.length > 0) void assurer3D().then(() => { reposer(); rafraichirTotal(); }); // la 3D (ou le repli 2D) se prépare, puis les dés réapparaissent
  return { lancerDansBac };
}
