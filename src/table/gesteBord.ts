// Gestes de balayage (tactile) qui ouvrent et ferment les panneaux latéraux. Pur, sans DOM, testé.

export const MARGE_BORD = 20; // un balayage « depuis le bord » commence à moins de 20 px du bord de l'écran
export const DISTANCE_MIN = 56; // distance horizontale minimale d'un balayage (px)
export const DUREE_MAX = 900; // durée maximale d'un balayage (ms)

export type SensBalayage = 'gauche' | 'droite' | null;

// Sens d'un balayage presque horizontal, assez long et assez rapide ; null sinon (déplacement vertical, appui long, trop court).
export function sensBalayage(dx: number, dy: number, dureeMs: number): SensBalayage {
  if (![dx, dy, dureeMs].every(Number.isFinite)) return null;
  if (dureeMs > DUREE_MAX || Math.abs(dx) < DISTANCE_MIN) return null; // trop lent ou trop court
  if (Math.abs(dy) > Math.abs(dx) * 0.6) return null; // plutôt vertical : c'est un défilement
  return dx < 0 ? 'gauche' : 'droite';
}

// Le doigt est-il posé au bord gauche ou droit de l'écran ?
export function departBord(x: number, largeur: number): 'gauche' | 'droite' | null {
  if (!Number.isFinite(x) || !(largeur > 0)) return null;
  if (x <= MARGE_BORD) return 'gauche';
  if (x >= largeur - MARGE_BORD) return 'droite';
  return null;
}

// Ce que fait un balayage : ouvre ou ferme le volet (gauche) ou le chat (droite). `depuisVolet` / `depuisChat` : le doigt a commencé sur ce panneau.
export type ActionBalayage = 'volet-ouvrir' | 'volet-fermer' | 'chat-ouvrir' | 'chat-fermer' | null;
export function actionBalayage(o: { sens: SensBalayage; bord: 'gauche' | 'droite' | null; depuisVolet: boolean; depuisChat: boolean; voletOuvert: boolean; chatOuvert: boolean }): ActionBalayage {
  if (o.sens === 'gauche' && o.depuisVolet && o.voletOuvert) return 'volet-fermer'; // vers la gauche sur le volet : replie
  if (o.sens === 'droite' && o.depuisChat && o.chatOuvert) return 'chat-fermer'; // vers la droite sur le chat : replie
  if (o.sens === 'droite' && o.bord === 'gauche' && !o.voletOuvert) return 'volet-ouvrir'; // depuis le bord gauche vers la droite : ouvre
  if (o.sens === 'gauche' && o.bord === 'droite' && !o.chatOuvert) return 'chat-ouvrir'; // depuis le bord droit vers la gauche : ouvre
  return null;
}
