// Thèmes de dés : matière (rugosité, métal, transparence, reflets, lueur des chiffres) et sonorité de chaque thème.
// Les COULEURS (corps, chiffres) ne sont pas ici : elles sont des variables CSS par thème dans src/styles/tokens.css (`[data-dice='…']`).
// Fonctions pures : testées sans navigateur.

// Famille de sons d'un thème : voir src/audio/diceSound.ts.
export type SonDe = 'bois' | 'dur' | 'verre' | 'metal' | 'grave' | 'electro';

// Un thème de dés.
export interface ThemeDe {
  id: string; // identifiant (valeur de data-dice et du stockage)
  nom: string; // nom affiché
  description: string; // une ligne pour l'aperçu
  rugosite: number; // 0 (miroir) à 1 (mat)
  metal: number; // 0 (matière) à 1 (métal)
  opacite: number; // 1 = plein, moins = translucide (verre, résine)
  vernis: number; // 0 à 1 : couche de vernis brillant
  reflets: number; // intensité des reflets de la pièce autour (0 = aucun)
  lueur: number; // les chiffres brillent (0 = non)
  bille: boolean; // une bille opaque au cœur du dé (dés transparents)
  son: SonDe; // sonorité du lancer
}

export const THEMES: ThemeDe[] = [
  { id: 'noir', nom: 'Noir et rouge', description: 'Le dé d’origine : noir mat, chiffres rouges.', rugosite: 0.4, metal: 0.05, opacite: 1, vernis: 0, reflets: 0, lueur: 0, bille: false, son: 'dur' },
  { id: 'blanc', nom: 'Blanc crème', description: 'Crème, chiffres rouge profond.', rugosite: 0.4, metal: 0.05, opacite: 1, vernis: 0, reflets: 0, lueur: 0, bille: false, son: 'dur' },
  { id: 'classique', nom: 'Classique', description: 'Ivoire poli, chiffres noirs, comme un vieux jeu de société.', rugosite: 0.3, metal: 0, opacite: 1, vernis: 0.6, reflets: 0.35, lueur: 0, bille: false, son: 'bois' },
  { id: 'bois', nom: 'Bois', description: 'Noyer ciré, chiffres dorés.', rugosite: 0.7, metal: 0, opacite: 1, vernis: 0.2, reflets: 0.2, lueur: 0, bille: false, son: 'bois' },
  { id: 'verre', nom: 'Verre', description: 'Bleu-gris transparent avec une bille au cœur.', rugosite: 0.08, metal: 0, opacite: 0.5, vernis: 1, reflets: 1, lueur: 0, bille: true, son: 'verre' },
  { id: 'resine', nom: 'Résine rouge', description: 'Translucide, rouge profond, chiffres or.', rugosite: 0.12, metal: 0, opacite: 0.68, vernis: 1, reflets: 0.9, lueur: 0, bille: false, son: 'verre' },
  { id: 'sf', nom: 'Science-fiction', description: 'Métal sombre, chiffres cyan lumineux.', rugosite: 0.25, metal: 0.85, opacite: 1, vernis: 0.5, reflets: 1, lueur: 1.3, bille: false, son: 'electro' },
  { id: 'gothique', nom: 'Gothique', description: 'Noir violacé verni, chiffres or pâle.', rugosite: 0.22, metal: 0.2, opacite: 1, vernis: 1, reflets: 0.8, lueur: 0, bille: false, son: 'grave' },
  { id: 'horreur', nom: 'Horreur', description: 'Os jauni, rugueux, chiffres rouge sang.', rugosite: 0.95, metal: 0, opacite: 1, vernis: 0, reflets: 0.1, lueur: 0, bille: false, son: 'grave' },
  { id: 'steampunk', nom: 'Steampunk', description: 'Laiton patiné, chiffres gravés sombres.', rugosite: 0.32, metal: 0.95, opacite: 1, vernis: 0.3, reflets: 1.2, lueur: 0, bille: false, son: 'metal' },
];

// Thème par défaut.
export const THEME_DEFAUT = 'noir';

// Remet en ordre un thème lu du stockage. Les anciens réglages « black » et « white » (couleur des dés avant les thèmes) sont reconnus.
export function sanitizeTheme(raw: unknown): string {
  if (raw === 'black') return 'noir'; // ancien réglage
  if (raw === 'white') return 'blanc'; // ancien réglage
  return THEMES.some((t) => t.id === raw) ? (raw as string) : THEME_DEFAUT; // thème connu, sinon le défaut
}

// Le thème d'un identifiant (le défaut si inconnu).
export function themeDe(id: unknown): ThemeDe {
  const bon = sanitizeTheme(id); // identifiant valide
  return THEMES.find((t) => t.id === bon) ?? THEMES[0]; // thème trouvé
}
