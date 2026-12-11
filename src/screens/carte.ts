// Écran « Carte » de GodHorizon : carte hexagonale zoomable, brouillard de guerre, relief réel.
// Un doigt déplace la carte, deux doigts zooment ; toucher des cases à la suite trace un trajet, « Partir » le joue (un jet de dés par étape).
import { assombrissement, connue, voile } from '../carte/brouillard'; // brouillard
import { couleurAltitude } from '../carte/couleur'; // couleur selon l'altitude
import { PERIODE_MS, RAYON_CARTE_MAX, couverte, RAYON_HEX_M, DEPART, attendre, avancer, etatNeuf, periode, type EtatCarte } from '../carte/etat'; // état de la carte
import { versLatLon } from '../carte/geo'; // mètres → latitude / longitude
import { JOUR_MS } from '../carte/brouillard'; // un jour
import { type Hex, cle, deCle, depuisPixel, distance, voisins, sommets, versPixel } from '../carte/hex'; // grille
import { altitudeDe } from '../carte/relief'; // relief réel
import { MAX_CASES, NOMS_DIFFICULTE, chanceEtape, difficulteDeDenivele, regrouper, suiteDe, tempsEstime, tempsEtape, type Difficulte } from '../carte/voyage'; // règle de voyage
import { d100, issue, LIBELLES, lignes, reussi } from '../brp/derive'; // jets BRP
import type { BrpChar } from '../brp/model'; // fiche
import { INFOS_SOL, difficulteCase, type SolCase } from '../carte/sol'; // sols
import { chargerMorceau, morceauDe } from '../carte/osm'; // lecture d'OpenStreetMap
import { loadDetails, loadSols, saveDetails, saveSols } from '../state/sols'; // sols gardés
import { lisser, tracerColline, tracerEau, tracerMaison, tracerMontagne, typeRelief } from '../carte/decor3d'; // rivières, maisons, reliefs
import type { Batiment, Riviere } from '../carte/osmLecture'; // détails
import { rendreTerrain, type InfoCase, type RVB } from '../carte/terrain'; // rendu du terrain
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
let echelle = 0.25; // pixels par mètre
let sols: Record<string, SolCase> = loadSols(etat.origine); // sol de chaque case déjà lue
const morceauxEchec = new Set<string>(); // morceaux que le réseau a refusés (réessayés à la prochaine ouverture)
let solsActif = false; // une lecture de sols est en cours
const detailsInit = loadDetails(etat.origine); // rivières et bâtiments gardés
const rivieres = new Map<number, Riviere>(detailsInit.rivieres.map((r) => [r.id, r])); // cours d'eau par identifiant
const batiments = new Map<number, Batiment>(detailsInit.batiments.map((b) => [b[0], b])); // bâtiments par identifiant
const lisses = new Map<number, number[]>(); // cours d'eau lissés, gardés pour ne pas les recalculer
let reduite: HTMLCanvasElement | null = null; // image réduite du terrain
let trajet: Hex[] = []; // cases tracées, dans l'ordre, à partir du personnage
let enVoyage = false; // un voyage est en cours (les touchers sont ignorés)
let nouvelleSure = false; // « Nouvelle carte » attend une confirmation
const ECHELLE_MIN = 0.04; // zoom minimal
const ECHELLE_MAX = 2.5; // zoom maximal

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
  const alt = altitudes.get(cle(etat.pion)); // altitude de la case du personnage
  byId('carte-info').textContent = `Case ${cle(etat.pion)} · ${alt === undefined ? 'altitude en cours…' : alt === null ? 'relief indisponible' : `altitude ${Math.round(alt)} m`} · ${Object.keys(etat.vus).length} cases vues · case de ${RAYON_HEX_M} m de rayon`; // ligne d'information
}

// Demande l'altitude des cases connues qui n'en ont pas encore.
function demanderAltitudes(): void {
  for (const k of [...Object.keys(etat.vus), ...trajet.map(cle)]) {
    if (altitudes.has(k) || enCours.has(k)) continue; // déjà connue ou déjà demandée
    const h = deCle(k); // case
    if (!h) continue; // clé abîmée
    enCours.add(k); // demande en cours (évite les doublons)
    const c = versPixel(h, RAYON_HEX_M); // centre en mètres
    void altitudeDe(versLatLon(etat.origine, c.x, c.y)).then((v) => {
      enCours.delete(k); // plus en attente
      altitudes.set(k, v); // altitude (ou null si indisponible)
      dessiner(); // redessine avec la couleur du relief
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
    const a = altitudes.get(cle(prec)); // altitude de départ
    const b = altitudes.get(cle(h)); // altitude d'arrivée
    prec = h; // la suivante part d'ici
    return difficulteCase(difficulteDeDenivele(typeof a === 'number' && typeof b === 'number' ? b - a : null), sols[cle(h)]); // pente + sol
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
function ecartRelief(h: Hex, alt: number): number {
  const vs = voisins(h).map((n) => altitudes.get(cle(n))).filter((a): a is number => typeof a === 'number'); // voisines à altitude connue
  if (!vs.length) return 0; // rien à comparer
  return Math.abs(alt - vs.reduce((a, b) => a + b, 0) / vs.length); // écart à la moyenne
}

// Couleurs naturelles par sol (rouge, vert, bleu).
const COULEURS_SOL: Record<string, RVB> = { eau: [52, 104, 148], marais: [84, 112, 92], foret: [44, 84, 46], champ: [176, 162, 84], prairie: [112, 152, 72], urbain: [140, 132, 118], friche: [146, 128, 86] };

// Ce que le rendu doit savoir d'une case : couleur, texture, voile.
function infoDeCase(h: Hex): InfoCase {
  const k = cle(h); // clé
  const vue = k in etat.vus; // déjà vue ?
  const sc = sols[k]; // sol lu
  const alt = altitudes.get(k); // altitude
  if (!vue) return couverte(etat.cartes, h) ? { rvb: [128, 104, 66], alt: null, voile: 0.15, tex: 'parchemin' } : { rvb: [11, 12, 14], alt: null, voile: 0, tex: 'inconnu' }; // parchemin ou inconnu
  const rvb: RVB = typeof alt === 'number' && alt > 900 ? [122, 114, 100] : sc?.sol ? COULEURS_SOL[sc.sol] : typeof alt === 'number' ? hexVersRvb(couleurAltitude(alt)) : [108, 142, 76]; // haute montagne : roche ; sinon sol, relief, herbe
  return { rvb, alt: typeof alt === 'number' ? alt : null, voile: voile(etat.vus, h, etat.maintenant), tex: sc?.sol ?? 'neutre' }; // infos
}

// Une case est-elle déjà vue ?
function k0(h: Hex): boolean {
  return cle(h) in etat.vus; // vue au moins une fois
}

// Lit les sols d'OpenStreetMap des cases connues ou tracées, un morceau à la fois.
async function demanderSols(): Promise<void> {
  if (solsActif) return; // une lecture à la fois (les serveurs publics n'aiment pas les rafales)
  solsActif = true;
  try {
    for (;;) {
      const manque = [...Object.keys(etat.vus), ...trajet.map(cle)].map(deCle).filter((h): h is Hex => h !== null && !(cle(h) in sols) && !morceauxEchec.has(morceauDe(h))); // cases sans sol, hors morceaux en échec
      if (!manque.length) break; // tout est lu
      const m = morceauDe(manque[0]); // prochain morceau
      const r = await chargerMorceau(etat.origine, m, RAYON_HEX_M); // lecture
      if (r === null) { morceauxEchec.add(m); continue; } // réseau refusé : on passe au suivant
      sols = { ...sols, ...r.sols }; // sols ajoutés
      saveSols(etat.origine, sols); // gardés
      for (const rv of r.details.rivieres) rivieres.set(rv.id, rv); // cours d'eau ajoutés
      for (const b of r.details.batiments) batiments.set(b[0], b); // bâtiments ajoutés
      saveDetails(etat.origine, { rivieres: [...rivieres.values()], batiments: [...batiments.values()] }); // gardés (si le stockage est plein, ils restent en mémoire)
      majTrajet(); dessiner(); // couleurs et difficultés à jour
    }
  } finally { solsActif = false; }
}

// Dessine la carte.
function dessiner(): void {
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
  // 1. Terrain continu, calculé dans une image réduite puis agrandie (les bords restent doux).
  const pas = Math.max(2, Math.round(4 / Math.max(1, dpr))); // taille d'un échantillon en pixels CSS
  const nw = Math.ceil(w / pas); const nh = Math.ceil(h / pas); // taille de l'image réduite
  if (!reduite || reduite.width !== nw || reduite.height !== nh) { reduite = document.createElement('canvas'); reduite.width = nw; reduite.height = nh; } // canevas réduit
  const rctx = reduite.getContext('2d'); // contexte
  if (rctx) {
    const img = rctx.createImageData(nw, nh); // pixels à remplir
    const alts = new Map<number, number>(); // altitudes connues, clé numérique (plus rapide)
    for (const [k, a] of altitudes) { const hh = deCle(k); if (hh && typeof a === 'number') alts.set(hh.q * 100003 + hh.r, a); }
    rendreTerrain(img, { cx, cy, echelle, w, h, rayon: RAYON_HEX_M }, pas, infoDeCase, alts); // calcule le terrain
    rctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; // agrandissement lissé
    ctx.drawImage(reduite, 0, 0, nw * pas, nh * pas);
  }
  // 1 bis. Rivières qui serpentent (par-dessus le terrain, voilées comme lui).
  for (const rv of rivieres.values()) {
    let lis = lisses.get(rv.id); // tracé lissé
    if (!lis) { lis = lisser(rv.pts, 2); lisses.set(rv.id, lis); }
    let run: number[] = []; let alphaRun = -1; // tronçon en cours et son opacité
    const px = RAYON_HEX_M; // (rayon pour retrouver la case)
    const fin = (): void => { if (run.length >= 4) tracerEau(ctx, run, Math.max(2, rv.w * echelle), alphaRun); run = []; }; // trace le tronçon
    for (let i = 0; i < lis.length; i += 2) {
      const sx = (lis[i] - cx) * echelle + w / 2; const sy = (lis[i + 1] - cy) * echelle + h / 2; // à l'écran
      const hx = depuisPixel(lis[i], lis[i + 1], px); // case du point
      const a = k0(hx) ? 1 - voile(etat.vus, hx, etat.maintenant) : 0; // visible seulement sur les cases connues
      const bucket = Math.round(a * 8) / 8; // opacité arrondie (regroupe les points voisins)
      if (bucket !== alphaRun) { const dernier = run.slice(-2); fin(); run = dernier; alphaRun = bucket; } // changement d'opacité : nouveau tronçon qui reprend le dernier point
      run.push(sx, sy);
    }
    fin();
  }
  // 2. Décor par case : arbres, maisons, chemins, quadrillage discret, altitude.
  for (const k of Object.keys(etat.vus)) {
    const hx = deCle(k); // case
    if (!hx) continue; // clé abîmée
    const c = versPixel(hx, RAYON_HEX_M); // centre en mètres
    const e = versEcran(c.x, c.y); // centre à l'écran
    const marge = RAYON_HEX_M * echelle * 1.2; // un peu plus que le rayon
    if (e.x < -marge || e.x > w + marge || e.y < -marge || e.y > h + marge) continue; // hors de l'écran
    const pts = sommets(hx, RAYON_HEX_M).map((p) => versEcran(p.x, p.y)); // sommets à l'écran
    ctx.beginPath(); // contour
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    const alt = altitudes.get(k); // altitude connue ?
    const sc = sols[k]; // sol de la case
    const rp = RAYON_HEX_M * echelle; // rayon de la case en pixels
    const v = voile(etat.vus, hx, etat.maintenant); // assombrissement
    if (v < 0.6) { ctx.save(); ctx.clip(); ctx.globalAlpha = 1 - v; decorerCase(ctx, e.x, e.y, rp, hx.q, hx.r, sc?.sol === 'foret' || (sc?.sol === 'urbain' && batiments.size === 0) ? sc.sol : null, sc?.route === true, 0); ctx.restore(); } // arbres, maisons génériques (sans données de bâtiments) et chemins
    if (v < 0.6 && rp > 14 && typeof alt === 'number' && sc?.sol !== 'eau') {
      const ec = ecartRelief(hx, alt); // écart avec les voisines
      const rel = typeRelief(alt, ec); // plat, colline ou montagne
      ctx.save(); ctx.globalAlpha = 1 - v;
      if (rel === 'montagne') tracerMontagne(ctx, e.x, e.y, rp, hx.q * 7919 + hx.r * 104729, alt, ec); // pics en perspective
      else if (rel === 'colline') tracerColline(ctx, e.x, e.y, rp, hx.q * 7919 + hx.r * 104729); // bosses
      ctx.restore();
    }
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 * (1 - v)})`; // trait fin, discret
    ctx.lineWidth = 1;
    ctx.stroke();
    if (echelle > 0.7 && typeof alt === 'number') { ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - v)})`; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`${Math.round(alt)} m${sc?.sol ? ` · ${INFOS_SOL[sc.sol].nom}` : ''}${sc?.route ? ' · chemin' : ''}`, e.x, e.y + 20 * echelle); } // altitude quand on zoome
    if (!enVoyage && distance(hx, trajet.length ? trajet[trajet.length - 1] : etat.pion) === 1) { ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(160, 200, 240, 0.7)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); } // cases où l'on peut aller
  }
  // 3. Bâtiments dessinés un à un (quand on est assez près pour les distinguer).
  if (echelle >= 0.12) {
    for (const b of batiments.values()) {
      const sx = (b[1] - cx) * echelle + w / 2; const sy = (b[2] - cy) * echelle + h / 2; // centre à l'écran
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue; // hors de l'écran
      const hx = depuisPixel(b[1], b[2], RAYON_HEX_M); // case du bâtiment
      if (!k0(hx)) continue; // jamais vue : on ne sait pas qu'il existe
      tracerMaison(ctx, sx, sy, Math.max(3, b[3] * echelle * 1.4), Math.max(4, b[4] * echelle * 1.4), b[5], 1 - voile(etat.vus, hx, etat.maintenant), b[0]); // maison un peu agrandie pour rester lisible
    }
  }
  if (trajet.length) {
    const COULEURS = ['#6fcf7a', '#e6d04f', '#f09a3e', '#e5534b']; // facile → très difficile
    const ds = difficultes(); // difficultés
    let prec = versPixel(etat.pion, RAYON_HEX_M); // départ du segment
    trajet.forEach((h, n) => {
      const q = versPixel(h, RAYON_HEX_M); // centre de la case
      const a = versEcran(prec.x, prec.y); const b = versEcran(q.x, q.y); // à l'écran
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = COULEURS[ds[n]]; ctx.lineWidth = 4; ctx.stroke(); // segment coloré
      ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.fillStyle = '#16181c'; ctx.fill(); ctx.stroke(); // pastille
      ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(n + 1), b.x, b.y + 4); // numéro
      prec = q;
    });
  }
  const p = versPixel(etat.pion, RAYON_HEX_M); // centre de la case du personnage
  const pe = versEcran(p.x, p.y); // à l'écran
  ctx.beginPath();
  ctx.arc(pe.x, pe.y, Math.max(7, RAYON_HEX_M * echelle * 0.16), 0, Math.PI * 2); // le personnage
  ctx.fillStyle = 'hsl(210 80% 62%)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  majTextes(); // textes autour de la carte
}

// Centre la vue sur le personnage.
function centrer(): void {
  const p = versPixel(etat.pion, RAYON_HEX_M); // sa position
  cx = p.x; cy = p.y; // centre la vue
  dessiner();
}

// Case touchée → ajoutée au trajet si elle prolonge le tracé ; la dernière case retouchée est retirée.
function toucher(px: number, py: number): void {
  if (enVoyage) return; // pendant le voyage, on ne trace rien
  const cv = canevas(); // canevas
  const x = (px - cv.clientWidth / 2) / echelle + cx; // pixel → mètres vers l'est
  const y = (py - cv.clientHeight / 2) / echelle + cy; // pixel → mètres vers le sud
  const h = depuisPixel(x, y, RAYON_HEX_M); // case touchée
  const fin = trajet.length ? trajet[trajet.length - 1] : etat.pion; // bout du tracé
  if (trajet.length && cle(h) === cle(fin)) { trajet.pop(); majTrajet(); dessiner(); return; } // retouche la dernière : on l'enlève
  if (cle(h) === cle(etat.pion)) return; // sa propre case
  if (distance(h, fin) !== 1) { showToast('Touche une case voisine du bout du tracé (en pointillés).'); return; } // le tracé se prolonge case par case
  if (trajet.length && !connue(etat.vus, fin) && !couverte(etat.cartes, fin)) { showToast("Tu ne peux pas planifier plus loin que l'inconnu : joue ce trajet, ou procure-toi une carte manuscrite de la région."); return; } // une seule case noire, et c'est la dernière
  if (trajet.some((t) => cle(t) === cle(h))) { showToast('Cette case est déjà dans le tracé.'); return; } // pas de boucle
  if (trajet.length >= MAX_CASES) { showToast(`Un trajet fait ${MAX_CASES} cases au plus. Joue-le, puis trace la suite.`); return; } // longueur limitée
  trajet.push(h); // prolonge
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
      if (bouge) { cx -= (apres.x - avant.x) / echelle; cy -= (apres.y - avant.y) / echelle; dessiner(); } // la carte suit le doigt
    } else if (doigts.size === 2 && ecart0 > 0) {
      const [a, b] = [...doigts.values()]; // les deux doigts
      echelle = Math.min(ECHELLE_MAX, Math.max(ECHELLE_MIN, echelle0 * (Math.hypot(a.x - b.x, a.y - b.y) / ecart0))); // zoom proportionnel à l'écartement
      dessiner();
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
    dessiner();
  }, { passive: false });
}

// Démarre l'écran.
export function initCarte(): void {
  brancherDoigts(); // gestes
  new ResizeObserver(() => dessiner()).observe(byId('carte-zone')); // redessine quand la taille change
  byId('btn-carte-6h').addEventListener('click', () => { etat = attendre(etat, PERIODE_MS); enregistrer(); dessiner(); }); // +6 h
  byId('btn-carte-1j').addEventListener('click', () => { etat = attendre(etat, JOUR_MS); enregistrer(); dessiner(); showToast(`Un jour passe : les lieux déjà vus s'assombrissent (${Math.round(assombrissement(JOUR_MS) * 100)} % de voile pour ce qu'on a quitté).`); }); // +1 jour
  byId('btn-carte-partir').addEventListener('click', partir); // joue le trajet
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
    const n = Math.round(Number(byId<HTMLInputElement>('carte-rayon').value)); // rayon saisi
    if (!Number.isFinite(n) || n < 1 || n > RAYON_CARTE_MAX) { showToast(`Rayon de 1 à ${RAYON_CARTE_MAX} cases.`, 'error'); return; } // refuse l'absurde
    etat = { ...etat, cartes: [...etat.cartes, { id: `cm${Date.now()}`, nom: `Carte manuscrite ${etat.cartes.length + 1}`, centre: etat.pion, rayon: n }] }; // la carte devient un objet possédé
    enregistrer(); demanderAltitudes(); majTrajet(); dessiner();
    showToast(`Tu possèdes une carte manuscrite de ${n} cases de rayon autour d'ici.`);
  }); // acquiert une carte
  byId('btn-carte-effacer-cartes').addEventListener('click', () => { etat = { ...etat, cartes: [] }; enregistrer(); trajet = []; majTrajet(); dessiner(); showToast('Tu ne possèdes plus de carte manuscrite.'); }); // les perd
  const bn = byId('btn-carte-nouvelle'); // nouvelle carte
  bn.addEventListener('click', () => {
    const lat = Number(byId<HTMLInputElement>('carte-lat').value.replace(',', '.')); // latitude saisie
    const lon = Number(byId<HTMLInputElement>('carte-lon').value.replace(',', '.')); // longitude saisie
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) { showToast('Latitude (−85 à 85) et longitude (−180 à 180) invalides.', 'error'); return; } // refuse l'absurde
    if (!nouvelleSure) { nouvelleSure = true; bn.textContent = 'Confirmer : tout effacer'; showToast('Une nouvelle carte efface les cases vues. Touche encore pour confirmer.'); return; } // deux appuis
    nouvelleSure = false; bn.textContent = 'Nouvelle carte ici';
    etat = etatNeuf({ lat, lon }, Date.now()); // carte neuve, temps de jeu = maintenant
    trajet = []; // plus de tracé
    altitudes.clear(); // relief oublié
    sols = {}; morceauxEchec.clear(); // sols oubliés
    rivieres.clear(); batiments.clear(); lisses.clear(); // rivières et bâtiments oubliés
    enCours.clear(); // demandes oubliées
    enregistrer();
    byId('carte-lieu').hidden = true;
    demanderAltitudes(); void demanderSols();
    centrer();
  });
  onScreenShown('carte', () => { morceauxEchec.clear(); void demanderSols(); majTrajet(); nouvelleSure = false; bn.textContent = 'Nouvelle carte ici'; centrer(); demanderAltitudes(); }); // à chaque ouverture
  if (!etat.origine) etat = etatNeuf(DEPART, Date.now()); // garde-fou
  centrer();
  demanderAltitudes();
  majTrajet();
  void demanderSols();
}
