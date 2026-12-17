// Dés sur la table : l'outil sous les jetons (toucher = choisir les dés, appui long = menu radial des réglages), les dés qui roulent et restent posés, l'infobulle du jet, l'effacement.
// Les données (jets) sont dans l'état de la table (src/table/jets.ts) ; ce fichier ne fait que le dessin et les gestes.
import { COULEURS, MATIERES, TAILLES, desPhysiques, faceAuHasard, resumer, rngSur, tailleDe, tirer, type DePhysique } from '../table/des'; // dés
import { creerJet, poserJet, retirerJet, type ObjetJet } from '../table/jets'; // jets
import type { EtatTable } from '../table/etat'; // état de la table
import { jouerLancer } from '../audio/sonDes'; // sons
import { creerFigureDe, installerDefsDes } from '../ui/figureDe'; // dessin des dés
import { demanderDes } from '../ui/dialogueDes'; // boîte de choix
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { ouvrirRadial, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { showToast } from '../ui/toast'; // messages
import type { SceneDes } from '../dice3d/scene'; // scène 3D (type seulement : le code se charge à la demande)
import { couleursDe, grainePourId } from '../dice3d/couleurs'; // couleurs du dé

// Ce que la table fournit.
export interface FournituresDes {
  table: HTMLElement; // zone de la table
  monde: HTMLElement; // repère du canevas
  bouton: HTMLElement; // l'outil dé (sous les jetons)
  resultat: HTMLElement; // zone du résultat, en bas
  etat: EtatTable; // état
  sauver: () => void; // sauvegarde différée
  zExtremes: () => { min: number; max: number }; // z des objets
  zoom: () => number; // zoom de la table (netteté de la 3D)
  centreVisible: () => { x: number; y: number; largeur: number }; // centre de la partie visible (canevas) et sa largeur
}

const MS_ROULE = [850, 1350]; // durée du roulement d'un dé (ms)

export function initDes(f: FournituresDes): void {
  const { table, monde, etat } = f;
  installerDefsDes(); // dégradés partagés
  const dessins = new Map<string, HTMLElement>(); // id du jet → son dessin
  const enfonce = new Set<string>(); // jets en train de s'enfoncer
  let bulle: HTMLElement | null = null; // infobulle
  let montre: string | null = null; // jet dont le résultat est affiché en bas
  let minuteurResultat: number | undefined;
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
    const r = resumer(j.des);
    zone.replaceChildren();
    for (const l of r.lignes) { const p = document.createElement('div'); p.className = 'des-detail'; p.textContent = l; zone.append(p); } // textContent : jamais de HTML
    const t = document.createElement('div'); t.className = 'des-total'; t.textContent = `Total : ${r.total}`; zone.append(t);
  };
  const montrerResultat = (j: ObjetJet): void => {
    montre = j.id;
    remplir(f.resultat, j); f.resultat.hidden = false;
    window.clearTimeout(minuteurResultat);
    minuteurResultat = window.setTimeout(() => { f.resultat.hidden = true; montre = null; }, 20000); // disparaît seul après 20 s
  };
  f.resultat.addEventListener('click', () => { f.resultat.hidden = true; montre = null; }); // toucher le résultat le ferme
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
  const params3D = (j: ObjetJet, racine: HTMLElement): import('../dice3d/scene').ParamsJet => {
    const c = couleursDe(racine);
    return { des: desPhysiques(j.des), poses: j.poses, taille: j.taille, matiere: j.matiere, couleur: c.corps, encre: c.encre, zoom: f.zoom(), graine: grainePourId(j.id) };
  };
  const construire = (j: ObjetJet, aLancer = false): { racine: HTMLElement; anim: Anim } => {
    const racine = document.createElement('div'); racine.className = 'jet-des'; racine.dataset.objetType = 'jet'; racine.dataset.jetId = j.id;
    racine.dataset.deMatiere = j.matiere; racine.dataset.deCouleur = j.couleur;
    racine.style.cssText = `left:${j.x}px;top:${j.y}px;z-index:${j.z}`;
    const phys = desPhysiques(j.des); const anim: Anim = { figures: [] };
    monde.append(racine); // dans la page tout de suite : les variables CSS des couleurs se lisent sur l'élément
    const trois = scene3 ?? null;
    if (trois) { // dés 3D : une image dessinée par la scène, et des zones rondes invisibles pour toucher les dés
      const toile = document.createElement('canvas'); toile.className = 'jet-3d'; racine.append(toile); anim.toile = toile;
      phys.forEach((_, i) => {
        const pose = j.poses[i] ?? { dx: 0, dy: 0, rot: 0 };
        const pos = document.createElement('div'); pos.className = 'de-pos de-zone';
        pos.style.cssText = `left:${pose.dx - j.taille / 2}px;top:${pose.dy - j.taille / 2}px;width:${j.taille}px;height:${j.taille}px`;
        racine.append(pos);
      });
      try {
        anim.poser3D = (): void => trois.poser(toile, params3D(j, racine));
        anim.tourne3D = (): number => trois.lancer(toile, params3D(j, racine), () => undefined);
        if (!aLancer) anim.poser3D(); // un jet qui va rouler n'est pas d'abord dessiné posé
        return { racine, anim };
      }
      catch (e) { console.warn('Dessin 3D impossible, retour aux dés 2D :', e); scene3 = null; racine.replaceChildren(); anim.toile = undefined; } // repli 2D
    }
    phys.forEach((p, i) => {
      const pose = j.poses[i] ?? { dx: 0, dy: 0, rot: 0 };
      const pos = document.createElement('div'); pos.className = 'de-pos';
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
    const racine = dessins.get(j.id); if (montre === j.id) { f.resultat.hidden = true; montre = null; }
    const finir = (): void => { enfonce.delete(j.id); racine?.remove(); dessins.delete(j.id); etat.jets = retirerJet(etat.jets, j.id); f.sauver(); };
    if (!racine || matchMedia('(prefers-reduced-motion: reduce)').matches) { finir(); return; }
    const pos = [...racine.querySelectorAll<HTMLElement>('.de-pos, .jet-3d')];
    pos.forEach((p, i) => p.animate([{ transform: 'scale(1)', opacity: 1, filter: 'blur(0) brightness(1)' }, { transform: 'scale(0.45) translateY(8%)', opacity: 0, filter: 'blur(2px) brightness(0.4)' }], { duration: 700, delay: i * 40, easing: 'ease-in', fill: 'forwards' }));
    window.setTimeout(finir, 700 + pos.length * 40 + 30);
  };

  // Gestes d'un dé : survol (infobulle), toucher = effacer le jet (au toucher : un premier toucher montre le résultat).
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
      const x0 = e.clientX, y0 = e.clientY, t0 = performance.now(), tactile = e.pointerType !== 'mouse';
      const fin = (ev: PointerEvent): void => {
        window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', annule, true);
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8 || performance.now() - t0 > 600) return; // glissé ou appui long : rien
        if (tactile && montre !== j.id) { montrerResultat(j); return; } // doigt : un premier toucher montre le détail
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

  // ---------- Lancer ----------
  const lancer = async (): Promise<void> => {
    void assurer3D(); // la 3D se charge pendant que tu choisis les dés
    const choix = await demanderDes(etat.des.dernier, etat.des.reglages);
    if (!choix) return;
    await assurer3D(); // (déjà prête, en général)
    etat.des.dernier = choix;
    const reg = etat.des.reglages;
    const des = tirer(choix, reg, rngSur);
    if (des.length === 0) return;
    const c = f.centreVisible();
    const hasard = c.largeur * 0.08;
    const centre = { x: c.x + (Math.random() - 0.5) * hasard * 2, y: c.y + (Math.random() - 0.5) * hasard * 2 };
    const avant = etat.jets.length;
    const jet = creerJet(crypto.randomUUID(), centre, tailleDe(reg.taille, c.largeur), reg.matiere, reg.couleur, des, f.zExtremes().max + 1, Date.now(), rng);
    etat.jets = poserJet(etat.jets, jet);
    if (etat.jets.length === avant) { showToast('Trop de jets sur la table : clique sur des dés pour en effacer.', 'error'); return; }
    const { racine, anim } = construire(jet, true); dessins.set(jet.id, racine); brancher(racine, jet);
    const ms = rouler(jet, anim);
    jouerLancer(jet.matiere, desPhysiques(jet.des).length, ms / 1000);
    f.sauver();
    window.setTimeout(() => { if (dessins.has(jet.id)) montrerResultat(jet); }, ms + 80); // le résultat arrive quand les dés sont posés
  };

  // ---------- Menu radial des réglages ----------
  const reglage = (): typeof etat.des.reglages => etat.des.reglages;
  const noter = (): void => { f.sauver(); const r = reglage(); showToast(`Dés : ${MATIERES.find((m) => m.id === r.matiere)?.nom}, ${TAILLES.find((t) => t.id === r.taille)?.nom.toLowerCase()}, ${COULEURS.find((c) => c.id === r.couleur)?.nom.toLowerCase()}${r.anneau ? ', D12 Anneau' : ''}${r.runes ? ', D6 runes' : ''}.`, 'ok'); };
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

  // ---------- Le bouton ----------
  let appuiLongFait = false; // le menu radial vient de s'ouvrir : le clic qui suit ne lance pas la boîte
  f.bouton.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    appuiLongFait = false;
    armerAppuiLong(e, (x, y, pid) => { appuiLongFait = true; ouvrirRadial(table, x, y, entrees(), pid); });
  });
  f.bouton.addEventListener('click', () => { if (appuiLongFait) { appuiLongFait = false; return; } void lancer(); });
  f.bouton.addEventListener('contextmenu', (e) => { e.preventDefault(); appuiLongFait = true; ouvrirRadial(table, e.clientX, e.clientY, entrees()); }); // clic droit : même menu

  // ---------- Au démarrage : les jets restés sur la table ----------
  const reposer = (): void => { for (const j of etat.jets) { if (dessins.has(j.id)) continue; const { racine, anim } = construire(j); dessins.set(j.id, racine); brancher(racine, j); for (const x of anim.figures) x.fig.face(x.p); } };
  if (etat.jets.length > 0) void assurer3D().then(reposer); // la 3D (ou le repli 2D) se prépare, puis les dés réapparaissent

}
