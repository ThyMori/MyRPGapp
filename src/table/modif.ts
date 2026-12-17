// Boîte « Modifier » : le modificateur du prochain jet, l'avantage et le désavantage. Pur, testé.
import { MAX_DES, MODIF_DES_MAX, MODIF_MAX, modifDesSur, nombreDeDes, tirer, tirerUn, typeLance, TYPES_CHOIX, type Choix, type TypeChoix, type DeTire, type ModeJet, type ReglagesDes } from './des'; // dés

// Les boutons rapides de la boîte : ce sont des dés en plus ou en moins (+1D, +2D, −1D, −2D), pas des points.
export const PAS_MODIF: readonly number[] = [1, 2, -1, -2];

// Ajoute un pas de dés au modificateur de dés (borné).
export function ajusterModifDes(m: number, pas: number): number {
  return modifDesSur(Math.max(-MODIF_DES_MAX, Math.min(MODIF_DES_MAX, m + pas)));
}

// Applique un modificateur de dés à un choix : les dés en plus (ou en moins) sont du même type que ceux jetés ; s'il y en a de plusieurs types, du type le plus nombreux (à égalité, le premier de la liste).
// Il reste toujours au moins un dé, et jamais plus de MAX_DES.
export function appliquerModifDes(c: Choix, delta: number): Choix {
  if (delta === 0 || nombreDeDes(c) === 0) return c;
  let type = TYPES_CHOIX[0] as TypeChoix;
  for (const t of TYPES_CHOIX) if ((c[t] ?? 0) > (c[type] ?? 0)) type = t;
  const actuel = c[type] ?? 0;
  const autres = nombreDeDes(c) - actuel; // dés des autres types
  const voulu = Math.max(autres === 0 ? 1 : 0, Math.min(actuel + delta, MAX_DES - autres));
  const suite: Choix = { ...c };
  if (voulu <= 0) delete suite[type]; else suite[type] = voulu;
  return suite;
}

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
