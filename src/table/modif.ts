// Boîte « Modifier » : le modificateur du prochain jet, l'avantage et le désavantage. Pur, testé.
import { MAX_DES, MODIF_MAX, nombreDeDes, tirer, tirerUn, typeLance, TYPES_CHOIX, type Choix, type DeTire, type ModeJet, type ReglagesDes } from './des'; // dés

// Les boutons de modificateur de la boîte.
export const PAS_MODIF: readonly number[] = [2, 5, -2, -5];

// Ajoute un pas au modificateur (borné).
export function ajusterModif(m: number, pas: number): number {
  return Math.max(-MODIF_MAX, Math.min(MODIF_MAX, m + pas));
}

// Touche ADV ou DIS : la presser une 2e fois l'éteint ; presser l'autre change de mode.
export function basculerMode(actuel: ModeJet, voulu: 'adv' | 'dis'): ModeJet {
  return actuel === voulu ? 'normal' : voulu;
}

// Tire un choix selon le mode. Avantage / désavantage : CHAQUE dé demandé est jeté deux fois ; on garde le meilleur (adv) ou le moins bon (dis), l'autre est marqué `ecarte`.
// Le plafond MAX_DES s'applique aux dés jetés : au plus MAX_DES / 2 dés demandés (`reduit` le dit).
export function tirerAvecMode(c: Choix, r: ReglagesDes, mode: ModeJet, rng: () => number): { des: DeTire[]; reduit: boolean } {
  if (mode === 'normal') return { des: tirer(c, r, rng), reduit: false };
  const place = Math.floor(MAX_DES / 2);
  const reduit = nombreDeDes(c) > place;
  const des: DeTire[] = [];
  let restant = place;
  for (const t of TYPES_CHOIX) {
    for (let i = 0; i < (c[t] ?? 0) && restant > 0; i++, restant--) {
      const a = tirerUn(typeLance(t, r), rng), b = tirerUn(typeLance(t, r), rng);
      const garderB = mode === 'adv' ? b.valeur > a.valeur : b.valeur < a.valeur; // égalité : le premier reste
      des.push(garderB ? { ...a, ecarte: true } : a, garderB ? b : { ...b, ecarte: true });
    }
  }
  return { des, reduit };
}
