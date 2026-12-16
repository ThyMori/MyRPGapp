// Barre de raccourcis de la table (façon Fantasy Grounds) : des jets prêts, écrits « 2d6+3 ». Pur, testé.
import { FACES_DE, MAX_DES, TYPES_DE, modifierChoix, nombreDeDes, type Choix, type TypeDe } from './des';

export const NB_RACCOURCIS = 8; // cases de la barre

export interface JetPret {
  choix: Choix; // dés à lancer
  modif: number; // nombre ajouté au total
  texte: string; // écriture normalisée (« 2d6 + 3 »)
}

// Le dé ordinaire à n faces (le D6 ★, le D12 Anneau et le D2 ne se tapent pas : ils se lancent depuis la fenêtre « Quels dés lancer ? »).
function typeDe(faces: number): TypeDe | null {
  return TYPES_DE.find((t) => FACES_DE[t] === faces && t !== 'd6s' && t !== 'd12t') ?? null; // premier type ordinaire
}

// Lit un jet écrit à la main : « d20+3 », « 2d6 + d8 − 1 », « 4 » seul n'est pas un jet. Rend null si rien de lisible.
export function lireJetPret(brut: string): JetPret | null {
  const s = brut.replace(/−/g, '-').replace(/\s+/g, '').toLowerCase(); // sans espaces, moins normal
  if (!s || s.length > 40) return null; // vide ou trop long
  const morceaux = s.match(/[+-]?[^+-]+/g); // termes signés
  if (!morceaux || morceaux.join('') !== s) return null; // caractères inattendus
  let choix: Choix = {};
  let modif = 0;
  for (const m of morceaux) {
    const signe = m.startsWith('-') ? -1 : 1; // signe du terme
    const corps = m.replace(/^[+-]/, ''); // sans le signe
    const de = /^(\d*)d(\d+)$/.exec(corps); // un groupe de dés
    if (de) {
      if (signe < 0) return null; // pas de dés négatifs
      const t = typeDe(Number(de[2])); // type connu ?
      const n = de[1] === '' ? 1 : Number(de[1]); // nombre de dés
      if (!t || n < 1 || n > MAX_DES) return null; // inconnu ou hors limites
      for (let i = 0; i < n; i++) choix = modifierChoix(choix, t, 1); // ajoute un à un (borné par le modèle)
    } else if (/^\d{1,3}$/.test(corps)) modif += signe * Number(corps); // un nombre
    else return null; // illisible
  }
  if (nombreDeDes(choix) === 0 || nombreDeDes(choix) > MAX_DES) return null; // il faut au moins un dé
  modif = Math.max(-99, Math.min(99, modif)); // borné
  const des = TYPES_DE.filter((t) => choix[t]).map((t) => `${(choix[t] ?? 0) > 1 ? choix[t] : ''}d${FACES_DE[t]}`).join(' + '); // « 2d6 + d8 »
  return { choix, modif, texte: `${des}${modif > 0 ? ` + ${modif}` : modif < 0 ? ` − ${-modif}` : ''}` };
}

// Nettoie la liste lue du disque : toujours NB_RACCOURCIS cases, vides = ''.
export function nettoyerRaccourcis(brut: unknown): string[] {
  const l = Array.isArray(brut) ? brut : []; // liste ou rien
  return Array.from({ length: NB_RACCOURCIS }, (_, i) => { const t = l[i]; return typeof t === 'string' && lireJetPret(t) ? lireJetPret(t)!.texte : ''; }); // valides seulement
}
