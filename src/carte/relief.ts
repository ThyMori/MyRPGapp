// Lecture du relief réel (tuiles Terrarium) dans le navigateur. Les tuiles sont gardées en mémoire pour la session.
import { decoderTerrarium, tuileDe, urlRelief, type LatLon } from './geo'; // géographie

const ZOOM = 12; // niveau de zoom : environ 30 m par pixel à nos latitudes
const tuiles = new Map<string, Promise<Uint8ClampedArray | null>>(); // pixels des tuiles déjà demandées

// Charge une tuile et rend ses pixels (null si le réseau refuse : le jeu continue sans relief).
function charger(z: number, x: number, y: number): Promise<Uint8ClampedArray | null> {
  const k = `${z}/${x}/${y}`; // clé de la tuile
  let p = tuiles.get(k); // déjà demandée ?
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image(); // image à charger
      img.crossOrigin = 'anonymous'; // nécessaire pour relire les pixels
      img.onload = () => {
        const c = document.createElement('canvas'); // canevas jetable
        c.width = img.width; c.height = img.height; // même taille que la tuile
        const x2 = c.getContext('2d', { willReadFrequently: true }); // contexte de dessin
        if (!x2) { resolve(null); return; } // pas de canevas
        x2.drawImage(img, 0, 0); // dessine la tuile
        try { resolve(x2.getImageData(0, 0, c.width, c.height).data); } catch { resolve(null); } // relit les pixels (peut être refusé)
      };
      img.onerror = () => { tuiles.delete(k); resolve(null); }; // échec : on pourra réessayer plus tard
      img.src = urlRelief(z, x, y); // lance le chargement
    });
    tuiles.set(k, p); // mémorise
  }
  return p;
}

// Altitude en mètres d'un point réel (null si le relief n'a pas pu être lu).
export async function altitudeDe(p: LatLon): Promise<number | null> {
  const t = tuileDe(p, ZOOM); // tuile et position dedans
  const px = await charger(ZOOM, t.x, t.y); // pixels de la tuile
  if (!px) return null; // relief indisponible
  const i = (Math.min(255, Math.floor(t.fy * 256)) * 256 + Math.min(255, Math.floor(t.fx * 256))) * 4; // pixel visé
  return decoderTerrarium(px[i], px[i + 1], px[i + 2]); // altitude
}
