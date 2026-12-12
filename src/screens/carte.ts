// Écran « Carte » de GodHorizon : carte hexagonale zoomable, brouillard de guerre, relief réel.
// Un doigt déplace la carte, deux doigts zooment ; toucher des cases à la suite trace un trajet, « Partir » le joue (un jet de dés par étape).
import { assombrissement, connue, voile } from '../carte/brouillard'; // brouillard
import { couleurAltitude } from '../carte/couleur'; // couleur selon l'altitude
import { PERIODE_MS, RAYON_CARTE_MAX, DEPART, attendre, avancer, casesDeCarte, etatNeuf, periode, type CarteManuscrite, type EtatCarte } from '../carte/etat'; // état de la carte
import { versLatLon, versMetres } from '../carte/geo'; // mètres ↔ latitude / longitude
import { ARETE_M, ECART_M, cellDe, centreDe, contourDe, disqueDe, graineDe, morceauDe, sontVoisines, voisinsDe, type Cell } from '../monde/grille'; // grille mondiale
import { JOUR_MS } from '../carte/brouillard'; // un jour
import { altitudeDe } from '../carte/relief'; // relief réel
import { MAX_CASES, NOMS_DIFFICULTE, chanceEtape, difficulteDeDenivele, regrouper, suiteDe, tempsEstime, tempsEtape, type Difficulte } from '../carte/voyage'; // règle de voyage
import { d100, issue, LIBELLES, lignes, reussi } from '../brp/derive'; // jets BRP
import type { BrpChar } from '../brp/model'; // fiche
import { INFOS_SOL, difficulteCase, type SolCase } from '../carte/sol'; // sols
import { chargerMorceau } from '../carte/osm'; // lecture d'OpenStreetMap
import { loadDetails, loadSols, saveDetails, saveSols } from '../state/sols'; // sols gardés
import { lisser, tracerColline, tracerEau, tracerMontagne, tracerRoute, tracerVillage, typeRelief } from '../carte/decor3d'; // rivières, routes, villages, reliefs
import type { Habitat, Riviere, Route } from '../carte/osmLecture'; // détails
import { dessinerParchemin, type CaseParchemin } from '../carte/parchemin'; // carte manuscrite
import { creerMaillage, rendreTerrain, type InfoCase, type Maillage, type RVB } from '../carte/terrain'; // rendu du terrain
import { decorerCase } from '../carte/texture'; // pictogrammes
import { cryptoRng } from '../rules/rng'; // tirage sûr
import { loadBrp } from '../state/brp'; // fiches
import { loadJson } from '../state/storage'; // mémoire locale
import { rollPercentile } from './roller'; // dés 3D du d100
import { loadCarte, saveCarte } from '../state/carte'; // stockage
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation
import { showToast } from '../ui/toast'; // messages

let etat: EtatCarte = loadCarte(); // état de la carte
const altitudes = new Map<string, number | null>(); // altitude de chaque case demandée (null = indisponible)
const enCours = new Set<string>(); // cases dont l'altitude est en cours de chargement
let cx = 0; // centre de la vue, mètres vers l'est
let cy = 0; // centre de la vue, mètres vers le sud
let echelle = 0.09; // pixels par mètre (une case de voyage fait environ 80 pixels de large)
let sols: Record<string, SolCase> = loadSols(); // sol de chaque case déjà lue (par case H3 : valable pour toutes les cartes)
const morceauxEchec = new Set<string>(); // morceaux que le réseau a refusés (réessayés à la prochaine ouverture)
let solsActif = false; // une lecture de sols est en cours
const detailsInit = loadDetails(etat.origine); // rivières et bâtiments gardés
const rivieres = new Map<number, Riviere>(detailsInit.rivieres.map((r) => [r.id, r])); // cours d'eau par identifiant
const routes = new Map<number, Route>(detailsInit.routes.map((r) => [r.id, r])); // routes par identifiant
const habitat = new Map<string, Habitat>(detailsInit.habitat.map((h) => [h[0], h])); // habitat par case
const lisses = new Map<number, number[]>(); // cours d'eau lissés, gardés pour ne pas les recalculer
let parcheminOuvert: CarteManuscrite | null = null; // carte manuscrite affichée (null = la carte normale)
let zoneParchemin: Cell[] = []; // cases de la carte manuscrite affichée (leurs sols et altitudes sont lus même si on n'y est jamais allé)
let reduite: HTMLCanvasElement | null = null; // image réduite du terrain
let trajet: Cell[] = []; // cases tracées, dans l'ordre, à partir du personnage
let enVoyage = false; // un voyage est en cours (les touchers sont ignorés)
let nouvelleSure = false; // « Nouvelle carte » attend une confirmation
const ECHELLE_MIN = 0.012; // zoom minimal (vue d'environ 30 km de large)
const ECHELLE_MAX = 1.2; // zoom maximal
const centresM = new Map<Cell, { x: number; y: number }>(); // centre de chaque case en mètres (repère de l'origine), gardé
const contoursM = new Map<Cell, { x: number; y: number }[]>(); // contour de chaque case en mètres, gardé
let maillageVue: { centre: Cell; k: number; ids: Cell[]; mai: Maillage } | null = null; // cases autour de la vue, gardées tant que la vue reste dans la même case
let cartesCache: { ref: unknown; set: Set<Cell> } | null = null; // cases couvertes par les cartes manuscrites

// Centre d'une case en mètres (x vers l'est, y vers le sud, autour de l'origine de l'aventure).
function metres(c: Cell): { x: number; y: number } {
  let m = centresM.get(c); // déjà calculé ?
  if (!m) { m = versMetres(etat.origine, centreDe(c)); centresM.set(c, m); }
  return m;
}

// Contour d'une case en mètres.
function contourM(c: Cell): { x: number; y: number }[] {
  let m = contoursM.get(c); // déjà calculé ?
  if (!m) { m = contourDe(c).map((p) => versMetres(etat.origine, p)); contoursM.set(c, m); }
  return m;
}

// Cases dessinées sur les cartes manuscrites possédées.
function casesCouvertes(): Set<Cell> {
  if (!cartesCache || cartesCache.ref !== etat.cartes) cartesCache = { ref: etat.cartes, set: new Set(etat.cartes.flatMap(casesDeCarte)) }; // recalcul seulement si les cartes changent
  return cartesCache.set;
}

// Case qui contient un point en mètres.
function caseDe(x: number, y: number): Cell {
  return cellDe(versLatLon(etat.origine, x, y)); // case H3
}

// Canevas et contexte.
function canevas(): HTMLCanvasElement {
  return byId<HTMLCanvasElement>('carte-canvas'); // le canevas de la carte
}

// Enregistre l'état.
function enregistrer(): void {
  if (!saveCarte(etat)) showToast("Impossible d'enregistrer la carte : le stockage de l'appareil est plein ou bloqué.", 'error'); // dit quoi faire
}

// Texte « jour, heure · moment de la journée » du temps de jeu.
function texteTemps(): string {
  const d = new Date(etat.maintenant); // date de jeu
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · ${periode(etat.maintenant)}`; // ex. « ven. 11 déc. 2026 18:30 · Crépuscule »
}

// Écrit le texte du temps et la ligne d'information.
function majTextes(): void {
  byId('carte-temps').textContent = texteTemps(); // temps de jeu
  const alt = altitudes.get(etat.pion); // altitude de la case du personnage
  const ll = centreDe(etat.pion); // position réelle de la case
  byId('carte-info').textContent = `${ll.lat.toFixed(3)}°, ${ll.lon.toFixed(3)}° · ${alt === undefined ? 'altitude en cours…' : alt === null ? 'relief indisponible' : `altitude ${Math.round(alt)} m`} · ${Object.keys(etat.vus).length} cases vues · cases d'environ ${(ECART_M / 1000).toFixed(1).replace('.', ',')} km`; // ligne d'information
}

// Demande l'altitude des cases connues qui n'en ont pas encore.
function demanderAltitudes(): void {
  for (const k of [...Object.keys(etat.vus), ...trajet, ...zoneParchemin]) {
    if (altitudes.has(k) || enCours.has(k)) continue; // déjà connue ou déjà demandée
    enCours.add(k); // demande en cours (évite les doublons)
    void altitudeDe(centreDe(k)).then((v) => {
      enCours.delete(k); // plus en attente
      altitudes.set(k, v); // altitude (ou null si indisponible)
      dessinerBientot(); // redessine avec la couleur du relief (une seule fois pour plusieurs réponses)
    });
  }
}

// Personnage qui voyage : la dernière fiche ouverte, sinon la première.
function voyageur(): BrpChar | null {
  const liste = loadBrp(); // fiches
  const id = loadJson('brp.open'); // dernière fiche ouverte
  return liste.find((c) => c.id === id) ?? liste[0] ?? null; // fiche choisie ou première
}

// Difficulté de chaque case du trajet (d'après le dénivelé avec la case précédente ; inconnu = facile).
function difficultes(): Difficulte[] {
  let prec = etat.pion; // case précédente
  return trajet.map((h) => {
    const a = altitudes.get(prec); // altitude de départ
    const b = altitudes.get(h); // altitude d'arrivée
    prec = h; // la suivante part d'ici
    return difficulteCase(difficulteDeDenivele(typeof a === 'number' && typeof b === 'number' ? b - a : null), sols[h]); // pente + sol
  });
}

// Texte « 1 h 20 » pour une durée en ms.
function duree(ms: number): string {
  const m = Math.round(ms / 60000); // minutes
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; // heures et minutes
}

// Met à jour le résumé du trajet et les boutons.
function majTrajet(): void {
  const ok = trajet.length > 0 && !enVoyage; // un trajet prêt à jouer
  byId<HTMLButtonElement>('btn-carte-partir').disabled = !ok; // « Partir »
  byId<HTMLButtonElement>('btn-carte-annuler').disabled = trajet.length === 0 || enVoyage; // « Effacer le tracé »
  const r = byId('carte-trajet'); // résumé
  if (trajet.length === 0) { r.textContent = 'Touche les cases une à une à partir de ton personnage pour tracer un trajet, puis « Partir ». Retoucher la dernière case l\'enlève.'; return; } // mode d'emploi
  const et = regrouper(trajet, difficultes()); // étapes
  r.textContent = `Trajet : ${trajet.length} case${trajet.length > 1 ? 's' : ''}, ${et.length} étape${et.length > 1 ? 's' : ''} (${et.map((e) => NOMS_DIFFICULTE[e.diff]).join(', ')}) · environ ${duree(tempsEstime(et))} si tout va bien · un jet par étape.`; // résumé
}

// Joue le trajet : un jet par étape, le temps passe selon le terrain et le résultat.
function partir(): void {
  const c = voyageur(); // qui voyage
  if (!c) { showToast("Crée d'abord un personnage dans la fiche : c'est lui qui fait les jets.", 'error'); return; } // il faut une fiche
  const orientation = lignes(c).find((l) => l.id === 'orientation')?.total ?? 0; // Orientation du personnage
  const etapes = regrouper(trajet, difficultes()); // étapes
  enVoyage = true; // verrouille les touchers
  majTrajet();
  const suite = (k: number): void => {
    const fin = (): void => { trajet = []; enVoyage = false; enregistrer(); majTrajet(); centrer(); }; // fin du voyage
    if (k >= etapes.length) { showToast('Tu arrives au bout du trajet.'); fin(); return; } // trajet terminé
    const e = etapes[k]; // étape à jouer
    const chance = chanceEtape(c.caracs.con, orientation, e.diff, periode(etat.maintenant)); // chance du jet
    const de = d100(cryptoRng); // dé tiré par l'appareil
    const i = issue(de, chance); // issue
    rollPercentile(de, () => {
      const s = suiteDe(i); // conséquence
      const cases = s.egare ? e.cases.slice(0, 1) : e.cases; // égaré : une seule case de faite
      for (const h of cases) etat = avancer(etat, h, tempsEtape(1, e.diff, s.facteur)); // avance case par case
      demanderAltitudes(); void demanderSols(); // relief et sols des cases nouvellement vues
      showToast(`Étape ${k + 1}/${etapes.length} (${NOMS_DIFFICULTE[e.diff]}) : d100 = ${de} pour ${chance} % → ${LIBELLES[i]}${s.egare ? ' : tu t\'égares, le trajet s\'arrête.' : ''}`, reussi(i) ? 'ok' : 'error'); // annonce
      centrer(); // la vue suit
      if (s.egare) { fin(); return; } // égaré : on arrête
      window.setTimeout(() => suite(k + 1), 900); // laisse lire avant l'étape suivante
    });
  };
  suite(0); // première étape
}

// Couleur CSS (« #rrggbb » ou « hsl(...) ») → rouge, vert, bleu, via un petit canevas.
const cacheCouleurs = new Map<string, RVB>(); // couleurs déjà converties
function hexVersRvb(css: string): RVB {
  const c = cacheCouleurs.get(css); // déjà vue ?
  if (c) return c;
  const t = document.createElement('canvas'); t.width = 1; t.height = 1; // canevas jetable
  const x = t.getContext('2d'); // contexte
  if (!x) return [108, 142, 76]; // repli
  x.fillStyle = css; x.fillRect(0, 0, 1, 1); // peint un pixel
  const d = x.getImageData(0, 0, 1, 1).data; // le relit
  const r: RVB = [d[0], d[1], d[2]]; // résultat
  cacheCouleurs.set(css, r);
  return r;
}

// Écart entre l'altitude d'une case et la moyenne de ses voisines connues (mètres) : sert à dessiner collines et montagnes.
function ecartRelief(h: Cell, alt: number): number {
  const vs = voisinsDe(h).map((n) => altitudes.get(n)).filter((a): a is number => typeof a === 'number'); // voisines à altitude connue
  if (!vs.length) return 0; // rien à comparer
  return Math.abs(alt - vs.reduce((a, b) => a + b, 0) / vs.length); // écart à la moyenne
}

// Couleurs naturelles par sol (rouge, vert, bleu).
const COULEURS_SOL: Record<string, RVB> = { eau: [52, 104, 148], marais: [84, 112, 92], foret: [44, 84, 46], champ: [176, 162, 84], prairie: [112, 152, 72], urbain: [140, 132, 118], friche: [146, 128, 86] };

// Ce que le rendu doit savoir d'une case : couleur, texture, voile.
function infoDeCase(h: Cell): InfoCase {
  const k = h; // clé
  const vue = k in etat.vus; // déjà vue ?
  const sc = sols[k]; // sol lu
  const alt = altitudes.get(k); // altitude
  if (!vue) return casesCouvertes().has(h) ? { rvb: [128, 104, 66], alt: null, voile: 0.15, tex: 'parchemin' } : { rvb: [11, 12, 14], alt: null, voile: 0, tex: 'inconnu' }; // parchemin ou inconnu
  const rvb: RVB = typeof alt === 'number' && alt > 900 ? [122, 114, 100] : sc?.sol ? COULEURS_SOL[sc.sol] : typeof alt === 'number' ? hexVersRvb(couleurAltitude(alt)) : [108, 142, 76]; // haute montagne : roche ; sinon sol, relief, herbe
  return { rvb, alt: typeof alt === 'number' ? alt : null, voile: voile(etat.vus, h, etat.maintenant), tex: sc?.sol ?? 'neutre' }; // infos
}

// Une case est-elle déjà vue ?
function k0(h: Cell): boolean {
  return h in etat.vus; // vue au moins une fois
}

// Lit les sols d'OpenStreetMap des cases connues ou tracées, un morceau à la fois.
async function demanderSols(): Promise<void> {
  if (solsActif) return; // une lecture à la fois (les serveurs publics n'aiment pas les rafales)
  solsActif = true;
  try {
    for (;;) {
      const manque = [...Object.keys(etat.vus), ...trajet, ...zoneParchemin].filter((h) => !(h in sols) && !morceauxEchec.has(morceauDe(h))); // cases sans sol, hors morceaux en échec
      if (!manque.length) break; // tout est lu
      const m = morceauDe(manque[0]); // prochain morceau
      const r = await chargerMorceau(etat.origine, m); // lecture
      if (r === null) { morceauxEchec.add(m); continue; } // réseau refusé : on passe au suivant
      sols = { ...sols, ...r.sols }; // sols ajoutés
      saveSols(sols); // gardés
      for (const rv of r.details.rivieres) rivieres.set(rv.id, rv); // cours d'eau ajoutés
      for (const rt of r.details.routes) routes.set(rt.id, rt); // routes ajoutées
      for (const h of r.details.habitat) habitat.set(h[0], h); // habitat ajouté
      saveDetails(etat.origine, { rivieres: [...rivieres.values()], routes: [...routes.values()], habitat: [...habitat.values()] }); // gardés (si le stockage est plein, ils restent en mémoire)
      majTrajet(); dessinerBientot(); // couleurs et difficultés à jour
    }
  } finally { solsActif = false; }
}

// Dessine la carte.
function dessiner(rapide = false): void {
  const cv = canevas(); // canevas
  const dpr = Math.min(window.devicePixelRatio || 1, 2); // netteté sans surcharge
  const w = cv.clientWidth; // largeur affichée
  const h = cv.clientHeight; // hauteur affichée
  if (w === 0 || h === 0) return; // écran caché
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } // taille du canevas
  const ctx = cv.getContext('2d'); // contexte de dessin
  if (!ctx) return; // pas de canevas
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // dessine en pixels CSS
  ctx.fillStyle = '#0b0c0e'; // fond : l'inconnu
  ctx.fillRect(0, 0, w, h);
  const versEcran = (x: number, y: number) => ({ x: (x - cx) * echelle + w / 2, y: (y - cy) * echelle + h / 2 }); // mètres → pixels
  ctx.lineJoin = 'round'; // angles arrondis
  // Cases autour de la vue (gardées tant que la vue reste dans la même case et que le disque couvre l'écran).
  const centreVue = caseDe(cx, cy); // case au centre de l'écran
  const k = Math.min(40, Math.ceil(Math.hypot(w, h) / 2 / echelle / ECART_M) + 2); // nombre de pas pour couvrir l'écran
  if (!maillageVue || maillageVue.centre !== centreVue || maillageVue.k < k) {
    const ids = disqueDe(centreVue, k); // cases du disque
    const pts = ids.map(metres); // leurs centres
    maillageVue = { centre: centreVue, k, ids, mai: creerMaillage(pts.map((p) => p.x), pts.map((p) => p.y), ECART_M) }; // maillage
  }
  const { ids, mai } = maillageVue; // cases et maillage
  const infos: (InfoCase | undefined)[] = new Array(ids.length).fill(undefined); // informations calculées à la demande
  const info = (i: number): InfoCase => (infos[i] ??= infoDeCase(ids[i])); // informations d'une case
  const alts = new Float32Array(ids.length); // altitude de chaque case (NaN = inconnue)
  ids.forEach((c, i) => { const a = altitudes.get(c); alts[i] = typeof a === 'number' ? a : NaN; });
  // 1. Terrain continu, calculé dans une image réduite puis agrandi (les bords restent doux).
  const pas = rapide ? 8 : dpr > 1 ? 3 : 4; // taille d'un échantillon en pixels CSS : gros pendant un geste, fin ensuite
  const nw = Math.ceil(w / pas); const nh = Math.ceil(h / pas); // taille de l'image réduite
  if (!reduite || reduite.width !== nw || reduite.height !== nh) { reduite = document.createElement('canvas'); reduite.width = nw; reduite.height = nh; } // canevas réduit
  const rctx = reduite.getContext('2d'); // contexte
  if (rctx) {
    const img = rctx.createImageData(nw, nh); // pixels à remplir
    rendreTerrain(img, { cx, cy, echelle, w, h, rayon: ARETE_M }, pas, mai, info, alts, rapide); // calcule le terrain
    rctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; // agrandissement lissé
    ctx.drawImage(reduite, 0, 0, nw * pas, nh * pas);
  }
  // 1 bis. Rivières qui serpentent, puis routes (par-dessus le terrain, voilées comme lui).
  const tracerReseau = (id: number, pts: number[], tours: number, trace: (run: number[], alpha: number) => void): void => {
    let lis = lisses.get(id); // tracé lissé
    if (!lis) { lis = lisser(pts, tours); lisses.set(id, lis); }
    let run: number[] = []; let alphaRun = -1; // tronçon en cours et son opacité
    const fin = (): void => { if (run.length >= 4) trace(run, alphaRun); run = []; }; // trace le tronçon
    for (let i = 0; i < lis.length; i += 2) {
      const sx = (lis[i] - cx) * echelle + w / 2; const sy = (lis[i + 1] - cy) * echelle + h / 2; // à l'écran
      if (sx < -w || sx > 2 * w || sy < -h || sy > 2 * h) { fin(); alphaRun = -1; continue; } // très loin de l'écran : on ne trace pas
      const c = caseDe(lis[i], lis[i + 1]); // case du point
      const a = k0(c) ? 1 - voile(etat.vus, c, etat.maintenant) : 0; // visible seulement sur les cases connues
      const bucket = Math.round(a * 8) / 8; // opacité arrondie (regroupe les points voisins)
      if (bucket !== alphaRun) { const dernier = run.slice(-2); fin(); run = dernier; alphaRun = bucket; } // changement d'opacité : nouveau tronçon qui reprend le dernier point
      run.push(sx, sy);
    }
    fin();
  };
  for (const rv of rivieres.values()) tracerReseau(rv.id, rv.pts, 2, (run, a) => tracerEau(ctx, run, Math.max(2, rv.w * echelle), a)); // rivières
  for (const rt of routes.values()) tracerReseau(-rt.id, rt.pts, 1, (run, a) => tracerRoute(ctx, run, Math.max(rt.piste ? 1.5 : 2.5, rt.w * echelle * 1.2), rt.piste, a * 0.95)); // routes
  // 2. Décor par case : arbres, maisons, reliefs, quadrillage discret, altitude.
  const R = ARETE_M * echelle; // rayon d'une case en pixels
  for (const key of Object.keys(etat.vus)) {
    const c = metres(key); // centre en mètres
    const e = versEcran(c.x, c.y); // centre à l'écran
    const marge = R * 1.3; // un peu plus que le rayon
    if (e.x < -marge || e.x > w + marge || e.y < -marge || e.y > h + marge) continue; // hors de l'écran
    const pts = contourM(key).map((p) => versEcran(p.x, p.y)); // sommets à l'écran
    ctx.beginPath(); // contour
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    const alt = altitudes.get(key); // altitude connue ?
    const sc = sols[key]; // sol de la case
    const v = voile(etat.vus, key, etat.maintenant); // assombrissement
    const g = graineDe(key); // graine du décor
    if (!rapide && v < 0.6) { ctx.save(); ctx.clip(); ctx.globalAlpha = 1 - v; decorerCase(ctx, e.x, e.y, R, g, 0, sc?.sol === 'foret' || (sc?.sol === 'urbain' && habitat.size === 0) ? sc.sol : null, 0); ctx.restore(); } // arbres et maisons génériques (tant qu'on ne connaît pas l'habitat réel)
    if (!rapide && v < 0.6 && R > 14 && typeof alt === 'number' && sc?.sol !== 'eau') {
      const ec = ecartRelief(key, alt); // écart avec les voisines
      const rel = typeRelief(alt, ec); // plat, colline ou montagne
      ctx.save(); ctx.globalAlpha = 1 - v;
      if (rel === 'montagne') tracerMontagne(ctx, e.x, e.y, R, g, alt, ec); // pics en perspective
      else if (rel === 'colline') tracerColline(ctx, e.x, e.y, R, g); // bosses
      ctx.restore();
    }
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 * (1 - v)})`; // trait fin, discret
    ctx.lineWidth = 1;
    ctx.stroke();
    if (echelle > 0.35 && typeof alt === 'number') { ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - v)})`; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`${Math.round(alt)} m${sc?.sol ? ` · ${INFOS_SOL[sc.sol].nom}` : ''}${sc?.route ? ' · chemin' : ''}`, e.x, e.y + 20 * echelle * 2); } // altitude quand on zoome
  }
  // Cases où l'on peut aller : les voisines du bout du tracé.
  if (!enVoyage) {
    const fin = trajet.length ? trajet[trajet.length - 1] : etat.pion; // bout du tracé
    ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(160, 200, 240, 0.7)'; ctx.lineWidth = 1.5;
    for (const n of voisinsDe(fin)) {
      const pts = contourM(n).map((p) => versEcran(p.x, p.y)); // sommets
      ctx.beginPath(); pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y))); ctx.closePath(); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  // 3. Hameaux, villages et villes : quelques maisons groupées selon le nombre de bâtiments de la case.
  if (!rapide) {
    for (const hb of habitat.values()) {
      const sx = (hb[2] - cx) * echelle + w / 2; const sy = (hb[3] - cy) * echelle + h / 2; // centre du groupe à l'écran
      if (sx < -R || sx > w + R || sy < -R || sy > h + R) continue; // hors de l'écran
      if (!k0(hb[0])) continue; // jamais vue : on ne sait pas qu'il existe
      tracerVillage(ctx, sx, sy, R, hb[1], graineDe(hb[0]), 1 - voile(etat.vus, hb[0], etat.maintenant)); // le groupe de maisons
    }
  }
  if (trajet.length) {
    const COULEURS = ['#6fcf7a', '#e6d04f', '#f09a3e', '#e5534b']; // facile → très difficile
    const ds = difficultes(); // difficultés
    let prec = metres(etat.pion); // départ du segment
    trajet.forEach((hc, n) => {
      const q = metres(hc); // centre de la case
      const a = versEcran(prec.x, prec.y); const b = versEcran(q.x, q.y); // à l'écran
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = COULEURS[ds[n]]; ctx.lineWidth = 4; ctx.stroke(); // segment coloré
      ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.fillStyle = '#16181c'; ctx.fill(); ctx.stroke(); // pastille
      ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(n + 1), b.x, b.y + 4); // numéro
      prec = q;
    });
  }
  const p = metres(etat.pion); // centre de la case du personnage
  const pe = versEcran(p.x, p.y); // à l'écran
  ctx.beginPath();
  ctx.arc(pe.x, pe.y, Math.max(7, R * 0.16), 0, Math.PI * 2); // le personnage
  ctx.fillStyle = 'hsl(210 80% 62%)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  majTextes(); // textes autour de la carte
}

// Redessine une seule fois au prochain rafraîchissement, même si plusieurs réponses (altitudes, sols) arrivent d'un coup.
let netEnAttente = false; // une image nette est déjà demandée
function dessinerBientot(): void {
  if (netEnAttente) return; // déjà demandée
  netEnAttente = true;
  requestAnimationFrame(() => { netEnAttente = false; if (parcheminOuvert) afficherParchemin(); else dessiner(false); }); // la carte manuscrite ouverte se redessine à la place
}

// Données de la carte manuscrite ouverte : ce qu'on sait des cases de la zone (lu à la demande, même sans y être allé).
function donneesParchemin(cm: CarteManuscrite): { nom: string; cases: CaseParchemin[]; rivieres: number[][]; routes: { pts: number[]; piste: boolean }[]; habitat: { x: number; y: number; n: number }[]; dansZone: (x: number, y: number) => boolean } {
  const zone = new Set(casesDeCarte(cm)); // cases de la zone
  const cases: CaseParchemin[] = [...zone].map((c) => {
    const m = metres(c); const alt = altitudes.get(c); // centre et altitude
    return { id: c, x: m.x, y: m.y, contour: contourM(c), sol: sols[c]?.sol ?? null, relief: typeof alt === 'number' ? typeRelief(alt, ecartRelief(c, alt)) : 'plat', graine: graineDe(c) }; // case
  });
  return {
    nom: cm.nom, cases,
    rivieres: [...rivieres.values()].map((r) => r.pts), // cours d'eau
    routes: [...routes.values()].map((r) => ({ pts: r.pts, piste: r.piste })), // routes
    habitat: [...habitat.values()].filter((h) => zone.has(h[0]) && h[1] >= 4).map((h) => ({ x: h[2], y: h[3], n: h[1] })), // lieux habités
    dansZone: (x, y) => zone.has(caseDe(x, y)), // un point est-il dans la zone ?
  };
}

// Dessine la carte manuscrite ouverte (une fois la police du titre chargée).
function afficherParchemin(): void {
  if (!parcheminOuvert) return; // rien d'ouvert
  const cm = parcheminOuvert; // carte à dessiner
  void Promise.race([document.fonts.load('700 26px "Almendra SC"'), new Promise((r) => setTimeout(r, 800))]).then(() => {
    if (parcheminOuvert === cm) dessinerParchemin(byId<HTMLCanvasElement>('parchemin-canvas'), donneesParchemin(cm)); // dessine si elle est toujours ouverte
  });
}

// Ouvre une carte manuscrite.
function ouvrirParchemin(cm: CarteManuscrite): void {
  parcheminOuvert = cm; // carte affichée
  zoneParchemin = casesDeCarte(cm); // cases à lire
  byId('carte-lieu').hidden = true; // le panneau du lieu se replie : la carte prend toute la place
  byId('carte-parchemin').hidden = false; // montre le calque
  byId<HTMLButtonElement>('btn-parchemin-suiv').hidden = etat.cartes.length < 2; // « Autre carte » seulement s'il y en a plusieurs
  demanderAltitudes(); void demanderSols(); // lit le relief et les sols de la zone
  afficherParchemin();
}

// Ferme la carte manuscrite (retour à la carte).
export function closeParchemin(): void {
  parcheminOuvert = null; // plus de carte manuscrite
  zoneParchemin = []; // plus de zone à lire
  byId('carte-parchemin').hidden = true; // cache le calque
}

// Une carte manuscrite est-elle ouverte ? (pour le bouton Retour)
export function isParcheminOpen(): boolean {
  return parcheminOuvert !== null; // état courant
}

// Montre ou cache le bouton des cartes manuscrites selon qu'on en possède.
function majBoutonParchemin(): void {
  byId('btn-carte-parchemin').hidden = etat.cartes.length === 0; // visible seulement avec au moins une carte
}

// Dessin pendant un geste : au plus une image par rafraîchissement d'écran, en version légère, puis une image nette après une courte pause.
let rafEnCours = false; // une image légère est déjà demandée
let minuterie = 0; // minuterie de l'image nette
function retoucher(): void {
  if (!rafEnCours) { rafEnCours = true; requestAnimationFrame(() => { rafEnCours = false; dessiner(true); }); } // une seule image légère par rafraîchissement
  window.clearTimeout(minuterie); // on repousse l'image nette tant que le geste continue
  minuterie = window.setTimeout(() => dessiner(false), 180); // image nette après la pause
}

// Centre la vue sur le personnage.
function centrer(): void {
  const p = metres(etat.pion); // sa position
  cx = p.x; cy = p.y; // centre la vue
  dessiner();
}

// Case touchée → ajoutée au trajet si elle prolonge le tracé ; la dernière case retouchée est retirée.
function toucher(px: number, py: number): void {
  if (enVoyage) return; // pendant le voyage, on ne trace rien
  const cv = canevas(); // canevas
  const x = (px - cv.clientWidth / 2) / echelle + cx; // pixel → mètres vers l'est
  const y = (py - cv.clientHeight / 2) / echelle + cy; // pixel → mètres vers le sud
  const hc = caseDe(x, y); // case touchée
  const fin = trajet.length ? trajet[trajet.length - 1] : etat.pion; // bout du tracé
  if (trajet.length && hc === fin) { trajet.pop(); majTrajet(); dessiner(); return; } // retouche la dernière : on l'enlève
  if (hc === etat.pion) return; // sa propre case
  if (!sontVoisines(hc, fin)) { showToast('Touche une case voisine du bout du tracé (en pointillés).'); return; } // le tracé se prolonge case par case
  if (trajet.includes(hc)) { showToast('Cette case est déjà dans le tracé.'); return; } // pas de boucle
  if (trajet.length >= MAX_CASES) { showToast(`Un trajet fait ${MAX_CASES} cases au plus. Joue-le, puis trace la suite.`); return; } // longueur limitée
  if (trajet.length && !connue(etat.vus, fin) && !casesCouvertes().has(fin)) { showToast("Tu ne peux pas planifier plus loin que l'inconnu : joue ce trajet, ou procure-toi une carte manuscrite de la région."); return; } // une seule case noire, et c'est la dernière
  trajet.push(hc); // prolonge
  demanderAltitudes(); void demanderSols(); // relief et sols (pour la difficulté)
  majTrajet();
  dessiner();
}

// Branche les doigts : déplacer, zoomer, toucher.
function brancherDoigts(): void {
  const cv = canevas(); // canevas
  const doigts = new Map<number, { x: number; y: number }>(); // doigts posés
  let depart: { x: number; y: number } | null = null; // où un doigt s'est posé (pour distinguer toucher et glisser)
  let bouge = false; // le doigt a-t-il glissé ?
  let ecart0 = 0; // écart des deux doigts au début du pincement
  let echelle0 = echelle; // zoom au début du pincement
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); // on suit ce doigt même hors du canevas
    doigts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (doigts.size === 1) { depart = { x: e.offsetX, y: e.offsetY }; bouge = false; } // un seul doigt : peut être un toucher
    if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecart0 = Math.hypot(a.x - b.x, a.y - b.y); echelle0 = echelle; bouge = true; } // deux doigts : pincement
  });
  cv.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId); // position précédente
    if (!avant) return; // doigt inconnu
    const apres = { x: e.offsetX, y: e.offsetY }; // position actuelle
    doigts.set(e.pointerId, apres);
    if (doigts.size === 1) {
      if (depart && Math.hypot(apres.x - depart.x, apres.y - depart.y) > 6) bouge = true; // c'est un glissement, pas un toucher
      if (bouge) { cx -= (apres.x - avant.x) / echelle; cy -= (apres.y - avant.y) / echelle; retoucher(); } // la carte suit le doigt
    } else if (doigts.size === 2 && ecart0 > 0) {
      const [a, b] = [...doigts.values()]; // les deux doigts
      echelle = Math.min(ECHELLE_MAX, Math.max(ECHELLE_MIN, echelle0 * (Math.hypot(a.x - b.x, a.y - b.y) / ecart0))); // zoom proportionnel à l'écartement
      retoucher();
    }
  });
  const fin = (e: PointerEvent) => {
    const etaitUn = doigts.size === 1; // un seul doigt posé
    doigts.delete(e.pointerId);
    if (etaitUn && !bouge && depart && e.type === 'pointerup') toucher(depart.x, depart.y); // toucher simple : on tente le déplacement
    if (doigts.size === 0) depart = null;
    ecart0 = 0;
  };
  cv.addEventListener('pointerup', fin);
  cv.addEventListener('pointercancel', fin);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault(); // la page ne défile pas
    echelle = Math.min(ECHELLE_MAX, Math.max(ECHELLE_MIN, echelle * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); // zoom à la molette
    retoucher();
  }, { passive: false });
}

// Démarre l'écran.
export function initCarte(): void {
  brancherDoigts(); // gestes
  new ResizeObserver(() => dessiner()).observe(byId('carte-zone')); // redessine quand la taille change
  byId('btn-carte-6h').addEventListener('click', () => { etat = attendre(etat, PERIODE_MS); enregistrer(); dessiner(); }); // +6 h
  byId('btn-carte-1j').addEventListener('click', () => { etat = attendre(etat, JOUR_MS); enregistrer(); dessiner(); showToast(`Un jour passe : les lieux déjà vus s'assombrissent (${Math.round(assombrissement(JOUR_MS) * 100)} % de voile pour ce qu'on a quitté).`); }); // +1 jour
  byId('btn-carte-partir').addEventListener('click', partir); // joue le trajet
  byId('btn-carte-parchemin').addEventListener('click', () => { if (etat.cartes[0]) ouvrirParchemin(etat.cartes[0]); }); // ouvre la première carte manuscrite
  byId('btn-parchemin-fermer').addEventListener('click', closeParchemin); // ferme
  byId('btn-parchemin-suiv').addEventListener('click', () => { // passe à la carte suivante
    if (!parcheminOuvert || etat.cartes.length < 2) return;
    const i = etat.cartes.findIndex((c) => c.id === parcheminOuvert?.id); // position de la carte ouverte
    ouvrirParchemin(etat.cartes[(i + 1) % etat.cartes.length]);
  });
  window.addEventListener('resize', () => { if (parcheminOuvert) afficherParchemin(); }); // redessine si la taille change
  majBoutonParchemin();
  byId('btn-carte-annuler').addEventListener('click', () => { trajet = []; majTrajet(); dessiner(); }); // efface le tracé
  byId('btn-carte-centre').addEventListener('click', centrer); // recentrer
  byId('btn-carte-lieu').addEventListener('click', () => {
    const p = byId('carte-lieu'); // panneau du lieu
    p.hidden = !p.hidden; // ouvre ou ferme
    byId('btn-carte-lieu').setAttribute('aria-expanded', String(!p.hidden));
    byId<HTMLInputElement>('carte-lat').value = String(etat.origine.lat); // lieu actuel
    byId<HTMLInputElement>('carte-lon').value = String(etat.origine.lon);
  });
  byId('btn-carte-pos').addEventListener('click', () => {
    if (!navigator.geolocation) { showToast("Ton appareil ne donne pas sa position.", 'error'); return; } // pas de GPS
    navigator.geolocation.getCurrentPosition(
      (p) => { byId<HTMLInputElement>('carte-lat').value = p.coords.latitude.toFixed(5); byId<HTMLInputElement>('carte-lon').value = p.coords.longitude.toFixed(5); showToast('Position remplie. Touche « Nouvelle carte ici » pour partir de là.'); }, // remplit les champs
      () => showToast("Position refusée ou indisponible : saisis la latitude et la longitude à la main.", 'error'),
    );
  });
  byId('btn-carte-manuscrite').addEventListener('click', () => {
    const n = Math.round(Number(byId<HTMLInputElement>('carte-rayon').value)); // rayon saisi (en cases de voyage)
    if (!Number.isFinite(n) || n < 1 || n > RAYON_CARTE_MAX) { showToast(`Rayon de 1 à ${RAYON_CARTE_MAX} cases.`, 'error'); return; } // refuse l'absurde
    etat = { ...etat, cartes: [...etat.cartes, { id: `cm${Date.now()}`, nom: byId<HTMLInputElement>('carte-nom-manuscrite').value.trim().slice(0, 60) || `Carte manuscrite ${etat.cartes.length + 1}`, centre: etat.pion, rayon: n }] }; // la carte devient un objet possédé
    enregistrer(); demanderAltitudes(); majTrajet(); dessiner(); majBoutonParchemin();
    byId<HTMLInputElement>('carte-nom-manuscrite').value = ''; // le nom est utilisé
    showToast(`Tu possèdes une carte manuscrite de ${n} cases de rayon autour d'ici.`);
  }); // acquiert une carte
  byId('btn-carte-effacer-cartes').addEventListener('click', () => { etat = { ...etat, cartes: [] }; closeParchemin(); majBoutonParchemin(); enregistrer(); trajet = []; majTrajet(); dessiner(); showToast('Tu ne possèdes plus de carte manuscrite.'); }); // les perd
  const bn = byId('btn-carte-nouvelle'); // nouvelle carte
  bn.addEventListener('click', () => {
    const lat = Number(byId<HTMLInputElement>('carte-lat').value.replace(',', '.')); // latitude saisie
    const lon = Number(byId<HTMLInputElement>('carte-lon').value.replace(',', '.')); // longitude saisie
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) { showToast('Latitude (−85 à 85) et longitude (−180 à 180) invalides.', 'error'); return; } // refuse l'absurde
    if (!nouvelleSure) { nouvelleSure = true; bn.textContent = 'Confirmer : tout effacer'; showToast('Une nouvelle carte efface les cases vues. Touche encore pour confirmer.'); return; } // deux appuis
    nouvelleSure = false; bn.textContent = 'Nouvelle carte ici';
    closeParchemin(); // plus de carte manuscrite ouverte
    etat = etatNeuf({ lat, lon }, Date.now()); // carte neuve, temps de jeu = maintenant
    majBoutonParchemin(); // plus de cartes
    trajet = []; // plus de tracé
    altitudes.clear(); // relief oublié
    morceauxEchec.clear(); // nouvel essai pour tous les morceaux
    rivieres.clear(); routes.clear(); habitat.clear(); lisses.clear(); // rivières, routes et habitat oubliés (ils sont repérés par rapport à l'origine)
    centresM.clear(); contoursM.clear(); maillageVue = null; // repère changé : positions recalculées
    enCours.clear(); // demandes oubliées
    enregistrer();
    byId('carte-lieu').hidden = true;
    demanderAltitudes(); void demanderSols();
    centrer();
  });
  onScreenShown('carte', () => { majBoutonParchemin(); morceauxEchec.clear(); void demanderSols(); majTrajet(); nouvelleSure = false; bn.textContent = 'Nouvelle carte ici'; centrer(); demanderAltitudes(); }); // à chaque ouverture
  if (!etat.origine) etat = etatNeuf(DEPART, Date.now()); // garde-fou
  centrer();
  demanderAltitudes();
  majTrajet();
  void demanderSols();
}
