// Numérotation des scènes et des sessions : propose le prochain numéro d'après les lignes qui précèdent.
import { estScene, type Ligne, type LigneType } from './model'; // modèle

const SCENE_SIMPLE = /^S(\d+)$/; // « S3 » : une scène ordinaire
const FIL = /^T(\d+)-S(\d+)$/; // « T2-S1 » : une scène de fil parallèle

// Numéro de la dernière scène ordinaire parmi les lignes (0 s'il n'y en a pas).
function dernierNumero(avant: Ligne[]): number {
  for (let i = avant.length - 1; i >= 0; i--) {
    const m = avant[i].type === 'scene' ? SCENE_SIMPLE.exec(avant[i].etiq) : null; // scène ordinaire ?
    if (m) return Number(m[1]); // trouvée
  }
  return 0; // aucune
}

// Propose le numéro d'une nouvelle ligne de ce type, placée après les lignes `avant`.
export function etiquetteSuivante(avant: Ligne[], type: LigneType): string {
  if (type === 'session') return String(avant.filter((l) => l.type === 'session').length + 1); // session suivante
  if (!estScene(type)) return ''; // les autres lignes n'ont pas de numéro
  const n = dernierNumero(avant); // dernière scène ordinaire
  if (type === 'scene') return `S${n + 1}`; // scène suivante
  const base = Math.max(1, n); // scène de rattachement (S1 s'il n'y en a pas encore)
  if (type === 'flashback') {
    const pris = avant.filter((l) => l.type === 'flashback' && new RegExp(`^S${base}[a-z]$`).test(l.etiq)).length; // lettres déjà prises
    return `S${base}${String.fromCharCode(97 + Math.min(pris, 25))}`; // a, b, c…
  }
  if (type === 'montage') {
    const pris = avant.filter((l) => l.type === 'montage' && l.etiq.startsWith(`S${base}.`)).length; // vignettes déjà posées
    return `S${base}.${pris + 1}`; // S5.1, S5.2…
  }
  for (let i = avant.length - 1; i >= 0; i--) {
    const m = avant[i].type === 'parallele' ? FIL.exec(avant[i].etiq) : null; // dernier fil parallèle
    if (m) return `T${m[1]}-S${Number(m[2]) + 1}`; // même fil, scène suivante
  }
  return 'T1-S1'; // premier fil
}

// Quelle forme de scène porte ce numéro ? (sert à l'import)
export function typeDeEtiquette(etiq: string): LigneType {
  if (/^T\d+(\+T\d+)*-S\d+$/.test(etiq)) return 'parallele'; // T1-S2 ou T1+T2-S5
  if (/^S\d+\.\d+$/.test(etiq)) return 'montage'; // S7.2
  if (/^S\d+[a-z]$/.test(etiq)) return 'flashback'; // S5a
  return 'scene'; // S3
}

// Les scènes d'une session, résumées en « S1-S3 » (vide s'il n'y en a pas).
export function resumeScenes(lignes: Ligne[]): string {
  const etiqs = lignes.filter((l) => estScene(l.type) && l.etiq).map((l) => l.etiq); // numéros de scène
  if (!etiqs.length) return ''; // aucune scène
  return etiqs.length === 1 ? etiqs[0] : `${etiqs[0]}-${etiqs[etiqs.length - 1]}`; // première-dernière
}
