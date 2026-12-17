// Sons des dés : petits enregistrements libres (public/sons/des/, CC0) joués avec le timbre de la matière (vitesse = hauteur, filtres).
// Tout est facultatif : sans audio ou sans fichier, on joue sans bruit.
import { MATIERES, type Matiere } from '../table/des'; // matières

// Timbre de chaque famille de sons.
interface Timbre { groupe: 'bois' | 'dur'; vitesse: [number, number]; passeHaut: number; passeBas: number; pic: number; gain: number }
const TIMBRES: Record<string, Timbre> = {
  bois: { groupe: 'bois', vitesse: [0.95, 1.08], passeHaut: 0, passeBas: 0, pic: 0, gain: 1 },
  dur: { groupe: 'dur', vitesse: [0.95, 1.1], passeHaut: 0, passeBas: 0, pic: 0, gain: 1 },
  verre: { groupe: 'dur', vitesse: [1.25, 1.45], passeHaut: 600, passeBas: 0, pic: 3000, gain: 0.85 },
  metal: { groupe: 'dur', vitesse: [1.1, 1.3], passeHaut: 400, passeBas: 0, pic: 1800, gain: 0.9 },
  grave: { groupe: 'bois', vitesse: [0.62, 0.78], passeHaut: 0, passeBas: 2200, pic: 0, gain: 1.05 },
};
const FICHIERS = { bois: ['bois-1', 'bois-2', 'bois-3'], dur: ['dur-1', 'dur-2', 'dur-3', 'dur-4'] } as const;

let ctx: AudioContext | null = null; // contexte audio (créé au premier lancer, donc après un geste)
const tampons = new Map<string, AudioBuffer>(); // enregistrements décodés
let charge = false; // chargement lancé ?

// Contexte audio, ou null si l'appareil n'en a pas.
function contexte(): AudioContext | null {
  try {
    if (!ctx) { const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

// Charge les enregistrements (une fois).
function precharger(c: AudioContext): void {
  if (charge) return; charge = true;
  for (const nom of ['choc', ...FICHIERS.bois, ...FICHIERS.dur]) {
    void fetch(`/sons/des/${nom}.ogg`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('absent')))).then((b) => c.decodeAudioData(b)).then((t) => { tampons.set(nom, t); }).catch(() => undefined);
  }
}

// Joue un lancer : un roulement, puis un petit choc par dé qui se pose (échelonnés sur `duree` secondes).
export function jouerLancer(matiere: Matiere, nbDes: number, duree: number, volume = 0.8): void {
  const c = contexte(); if (!c) return;
  precharger(c);
  const son = MATIERES.find((m) => m.id === matiere)?.son ?? 'dur';
  const t = TIMBRES[son] ?? TIMBRES.dur;
  if (!tampons.has('choc')) return; // premier lancer : les fichiers arrivent
  let sortie: AudioNode = c.destination;
  const entree = c.createGain(); let fin: AudioNode = entree;
  const maillon = (n: AudioNode): void => { fin.connect(n); fin = n; };
  if (t.passeHaut) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = t.passeHaut; maillon(f); }
  if (t.passeBas) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = t.passeBas; maillon(f); }
  if (t.pic) { const f = c.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = t.pic; f.Q.value = 14; f.gain.value = 8; maillon(f); }
  fin.connect(sortie); sortie = entree;
  const joue = (nom: string, quand: number, vit: number, niveau: number): void => {
    const b = tampons.get(nom); if (!b) return;
    const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = vit;
    const g = c.createGain(); g.gain.value = niveau * t.gain * volume; src.connect(g).connect(sortie); src.start(c.currentTime + quand);
  };
  const entre = (a: [number, number]): number => a[0] + (a[1] - a[0]) * Math.random();
  const liste = FICHIERS[t.groupe];
  for (let k = 0; k < Math.min(3, Math.max(1, nbDes)); k++) joue(liste[Math.floor(Math.random() * liste.length)], k * 0.05, entre(t.vitesse), k === 0 ? 0.85 : 0.5);
  for (let i = 0; i < Math.min(8, nbDes + 2); i++) joue('choc', Math.min(duree, 0.25 + Math.random() * (duree - 0.2)), entre(t.vitesse) * (0.9 + Math.random() * 0.2), 0.35 + Math.random() * 0.4);
}
