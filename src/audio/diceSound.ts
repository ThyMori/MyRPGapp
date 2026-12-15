import { themeDe } from '../dice3d/themes'; // thème courant : sa sonorité
import { audioContext, fadeOutAndDisconnect, noiseBuffer } from './core'; // contexte audio et bruit partagés
import { CHOC, PROFILS, TOUS_LES_SONS, chocsRetenus, choisirRoulement, entre, niveauLancer, type ProfilSon } from './profilsSon'; // sonorités des thèmes

// Sons des dés. Principe : de petits enregistrements libres (public/sons/des/, CC0, voir LICENCE.txt) joués avec le timbre du thème
// (hauteur, filtres, résonances, écho : src/audio/profilsSon.ts). Tant que les enregistrements ne sont pas chargés (ou s'ils manquent),
// on retombe sur un son fabriqué par l'appareil : un léger roulement + un « toc » à chaque rebond et à chaque choc contre un bord.

// Volume réglé par la personne (0 à 1), posé par src/ui/prefs.ts.
let volume = 0.8;
export function reglerVolumeDes(v: number): void {
  volume = Math.max(0, Math.min(1, v)); // borné
}

const tampons = new Map<string, AudioBuffer>(); // enregistrements décodés
let chargement: Promise<void> | null = null; // chargement en cours ou fait
const echos = new Map<number, AudioBuffer>(); // réponses d'écho fabriquées, par durée

// Charge et décode les enregistrements (une seule fois ; une erreur est ignorée : le son fabriqué prend le relais).
export function prechargerSonsDes(): void {
  const c = audioContext(); // contexte
  if (!c || chargement) return; // pas de son, ou déjà lancé
  chargement = Promise.all(TOUS_LES_SONS.map(async (nom) => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}sons/des/${nom}.ogg`); // le fichier
      if (!r.ok) return; // absent
      tampons.set(nom, await c.decodeAudioData(await r.arrayBuffer())); // décodé
    } catch { /* facultatif */ }
  })).then(() => undefined);
}

// Réponse d'écho : du bruit qui s'éteint en `duree` secondes (fabriquée une fois par durée).
function reponseEcho(c: AudioContext, duree: number): AudioBuffer {
  const cle = Math.round(duree * 100); // clé de cache
  let b = echos.get(cle);
  if (!b) {
    const n = Math.floor(c.sampleRate * duree); // nombre d'échantillons
    b = c.createBuffer(2, n, c.sampleRate); // stéréo
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); } // décroissance
    echos.set(cle, b);
  }
  return b;
}

// Chaîne de timbre d'un thème : filtres, résonances, écho. Rend le point d'entrée ; la sortie va vers `sortie`.
function chaineTimbre(c: AudioContext, p: ProfilSon, sortie: AudioNode): AudioNode {
  let fin: AudioNode = c.createGain(); // entrée
  const entree = fin; // point d'entrée
  const enchainer = (n: AudioNode) => { fin.connect(n); fin = n; }; // ajoute un maillon
  if (p.passeHaut > 0) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = p.passeHaut; enchainer(f); } // coupe les graves
  if (p.passeBas > 0) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.passeBas; enchainer(f); } // coupe les aigus
  for (const r of p.resonances) { const f = c.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = r.f; f.Q.value = r.q; f.gain.value = r.gain; enchainer(f); } // pics
  const sec = c.createGain(); sec.gain.value = 1 - p.melange * 0.5; fin.connect(sec).connect(sortie); // son direct
  if (p.echo > 0 && p.melange > 0) { const conv = c.createConvolver(); conv.buffer = reponseEcho(c, p.echo); const mouille = c.createGain(); mouille.gain.value = p.melange * 1.6; fin.connect(conv).connect(mouille).connect(sortie); } // écho
  return entree;
}

// Joue un enregistrement à l'instant `quand`, à la vitesse `vitesse` et au niveau `niveau`.
function jouerTampon(c: AudioContext, nom: string, entree: AudioNode, quand: number, vitesse: number, niveau: number): void {
  const b = tampons.get(nom); // enregistrement
  if (!b) return; // absent
  const src = c.createBufferSource(); // lecteur
  src.buffer = b; src.playbackRate.value = vitesse; // vitesse = hauteur
  const g = c.createGain(); g.gain.value = niveau; // niveau
  src.connect(g).connect(entree); // vers la chaîne du thème
  src.start(quand); // joue
}

// Joue un lancer avec les enregistrements. Rend false si on n'a pas pu (enregistrements pas chargés).
function lancerEchantillons(c: AudioContext, sortie: AudioNode, t0: number, events: SoundEvent[], nbDes: number, duree: number): boolean {
  if (!tampons.has(CHOC)) return false; // pas chargés
  const p = PROFILS[themeDe(document.documentElement.dataset.dice).son]; // sonorité du thème
  const entree = chaineTimbre(c, p, sortie); // timbre
  const nb = Math.min(3, Math.max(1, nbDes)); // nombre de roulements
  for (let k = 0; k < nb; k++) jouerTampon(c, choisirRoulement(p, Math.random), entree, t0 + k * 0.045, entre(p.vitesse[0], p.vitesse[1], Math.random), p.gain * (k === 0 ? 0.85 : 0.5)); // roulements décalés
  const chocs = chocsRetenus(events.filter((e) => e.at >= 0 && e.at <= 4 && e.strength > 0.2), 10); // les chocs forts
  for (const e of chocs) jouerTampon(c, CHOC, entree, t0 + e.at, entre(p.vitesseChoc[0], p.vitesseChoc[1], Math.random) * (e.kind === 'wall' ? 0.85 : 1), p.gain * 0.8 * e.strength); // un choc
  if (p.bip) { // bip électronique à l'arrivée
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 1320;
    const g = c.createGain(); const q = t0 + duree * 0.95; g.gain.setValueAtTime(0, q); g.gain.linearRampToValueAtTime(0.07, q + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, q + 0.12);
    o.connect(g).connect(sortie); o.start(q); o.stop(q + 0.15);
  }
  return true;
}

// Un choc à jouer : instant (secondes après le début du lancer), force (0 à 1), nature.
export interface SoundEvent {
  at: number; // instant du choc, en secondes
  strength: number; // force du choc
  kind: 'floor' | 'wall'; // table (sec et aigu) ou bord (plus sourd et plus long)
}

let courant: GainNode | null = null; // volume du lancer en cours (pour pouvoir le couper)

// Joue un choc à l'instant `quand` (horloge du contexte) : un claquement de bruit filtré + un petit « corps » grave.
function chocSynthese(c: AudioContext, sortie: AudioNode, quand: number, force: number, nature: 'floor' | 'wall'): void {
  const mur = nature === 'wall'; // choc contre un bord ?
  const src = c.createBufferSource(); // source de bruit
  src.buffer = noiseBuffer(c); // le bruit blanc
  src.playbackRate.value = 0.8 + Math.random() * 0.5; // varie le grain d'un choc à l'autre
  const filtre = c.createBiquadFilter(); // filtre passe-bande : donne le timbre « dur »
  filtre.type = 'bandpass'; // ne garde qu'une bande de fréquences
  filtre.frequency.value = mur ? 900 + Math.random() * 400 : 1700 + Math.random() * 1500; // un bord sonne plus sourd que la table
  filtre.Q.value = 1.1; // largeur de la bande
  const g = c.createGain(); // enveloppe de volume du claquement
  g.gain.setValueAtTime(0, quand); // silence avant le choc
  g.gain.linearRampToValueAtTime(0.55 * force, quand + 0.002); // attaque quasi instantanée
  g.gain.exponentialRampToValueAtTime(0.0005, quand + (mur ? 0.11 : 0.07)); // extinction rapide
  src.connect(filtre).connect(g).connect(sortie); // chaîne : bruit → filtre → enveloppe → sortie
  src.start(quand, Math.random() * 0.5); // démarre à un endroit aléatoire du bruit
  src.stop(quand + 0.15); // coupe après la fin de l'extinction
  const osc = c.createOscillator(); // petit « corps » grave du dé
  osc.type = 'sine'; // son pur
  osc.frequency.setValueAtTime(mur ? 140 : 210 + Math.random() * 40, quand); // hauteur de départ
  osc.frequency.exponentialRampToValueAtTime(70, quand + 0.09); // qui descend vite
  const og = c.createGain(); // enveloppe du corps
  og.gain.setValueAtTime(0, quand); // silence avant le choc
  og.gain.linearRampToValueAtTime(0.38 * force, quand + 0.003); // attaque
  og.gain.exponentialRampToValueAtTime(0.0005, quand + 0.1); // extinction
  osc.connect(og).connect(sortie); // chaîne : oscillateur → enveloppe → sortie
  osc.start(quand); // démarre
  osc.stop(quand + 0.12); // coupe
}

// Joue le son d'un lancer. events = tous les chocs de tous les dés ; duree = durée du lancer (s) ; nbDes sert à baisser le volume
// quand beaucoup de dés tombent ensemble.
export function startDiceSound(events: SoundEvent[], duree: number, nbDes: number): void {
  stopDiceSound(); // coupe un éventuel lancer précédent
  const c = audioContext(); // contexte audio
  if (!c) return; // pas de son possible
  const sortie = c.createGain(); // volume de ce lancer
  sortie.gain.value = niveauLancer(nbDes, volume); // moins fort avec beaucoup de dés, suit le volume
  sortie.connect(c.destination); // vers les haut-parleurs
  courant = sortie; // mémorise pour pouvoir le couper
  const t0 = c.currentTime + 0.02; // départ, avec une petite marge pour que tout soit bien programmé
  prechargerSonsDes(); // les enregistrements se chargent pour la prochaine fois
  if (lancerEchantillons(c, sortie, t0, events, nbDes, duree)) return; // enregistrements au timbre du thème
  const roule = c.createBufferSource(); // le roulement : bruit grave qui monte puis s'éteint
  roule.buffer = noiseBuffer(c); // bruit blanc
  roule.loop = true; // en boucle pendant tout le lancer
  const grave = c.createBiquadFilter(); // passe-bas : ne garde que le grondement
  grave.type = 'lowpass'; // laisse passer les graves
  grave.frequency.value = 520; // fréquence de coupure
  const gr = c.createGain(); // enveloppe du roulement
  gr.gain.setValueAtTime(0, t0); // silence au départ
  gr.gain.linearRampToValueAtTime(0.1, t0 + 0.12); // monte vite
  gr.gain.linearRampToValueAtTime(0, t0 + Math.max(0.3, duree * 0.85)); // s'éteint avant l'arrivée
  roule.connect(grave).connect(gr).connect(sortie); // chaîne du roulement
  roule.start(t0); // démarre
  roule.stop(t0 + duree + 0.1); // coupe à la fin
  for (const e of events) {
    if (e.at < 0 || e.at > 4) continue; // ignore les instants absurdes
    chocSynthese(c, sortie, t0 + e.at, Math.min(1, Math.max(0.05, e.strength)), e.kind); // programme le choc
  }
}

// Coupe tout de suite le son du lancer en cours (appui pendant le lancer, nouveau lancer…).
export function stopDiceSound(): void {
  const s = courant; // lancer en cours
  courant = null; // plus rien en cours
  const c = audioContext(); // contexte
  if (s && c) fadeOutAndDisconnect(c, s); // coupe en douceur
}

// Petit « toc toc » pour confirmer qu'on vient d'activer le son.
export function previewDiceSound(): void {
  startDiceSound([{ at: 0, strength: 0.8, kind: 'floor' }, { at: 0.14, strength: 0.45, kind: 'floor' }], 0.3, 1); // deux chocs
}
