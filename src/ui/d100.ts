// Obtient un dé : lancé par l'application (3D pour le d100) ou tapé par la personne (dés réels), selon le mode du menu ⚙.
import { d100 } from '../brp/derive'; // tirage d'un d100
import { cryptoRng } from '../rules/rng'; // tirage sûr
import { rollPercentile } from '../screens/roller'; // dés 3D du d100
import { demanderDe } from './askRoll'; // dé tapé à la main
import { diceMode } from './prefs'; // mode des dés

// Rend un d100 (1 à 100), après l'animation 3D (mode application) ou après saisie (mode dés réels) ; null si la personne annule.
export async function obtenirD100(titre: string): Promise<number | null> {
  if (diceMode() === 'irl') return demanderDe(titre, 100); // dés réels : on demande le résultat
  const de = d100(cryptoRng); // dé tiré par l'appareil
  await new Promise<void>((fini) => rollPercentile(de, fini)); // les dés 3D arrivent
  return de;
}

// Rend un dé de `taille` faces (1 à taille). Le d100 est animé en 3D ; les autres tailles sont tirées sans animation.
export async function obtenirDe(titre: string, taille: number): Promise<number | null> {
  if (taille === 100) return obtenirD100(titre); // d100 : avec les dés 3D
  if (diceMode() === 'irl') return demanderDe(titre, taille); // dés réels
  return cryptoRng(taille) + 1; // tirage immédiat
}
