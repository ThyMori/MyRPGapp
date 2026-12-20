// Oracle Oui/Non du mode Arpenteur de L'Anneau Unique (table d'Assertion) : on pose une question dont « oui » est l'issue favorable, on fixe une probabilité, on lance un dé du Destin (D12 Anneau). Pur, sans DOM.
// Seuls des seuils et des intitulés de jeu : aucun texte du livre n'est copié.

// Les probabilités du « oui » et le seuil à atteindre sur le dé du Destin.
export type Probabilite = 'certaine' | 'vraisemblable' | 'moyenne' | 'incertaine' | 'impensable';
export const PROBABILITES: readonly { cle: Probabilite; nom: string; seuil: number }[] = [
  { cle: 'certaine', nom: 'Certaine', seuil: 1 },
  { cle: 'vraisemblable', nom: 'Vraisemblable', seuil: 4 },
  { cle: 'moyenne', nom: 'Moyenne', seuil: 6 },
  { cle: 'incertaine', nom: 'Incertaine', seuil: 8 },
  { cle: 'impensable', nom: 'Impensable', seuil: 10 },
];
export const PROBABILITE_DEFAUT: Probabilite = 'moyenne'; // en cas de doute

export const FACE_OEIL = 11; // face « Œil » du D12 Anneau : toujours non, avec une conséquence extrême
export const FACE_GANDALF = 12; // face « rune de Gandalf » : toujours oui, avec une conséquence extrême

// La réponse de l'oracle.
export interface ReponseOuiNon {
  oui: boolean; // la réponse est « oui »
  extreme: boolean; // conséquence extrême ou rebondissement (Œil ou rune de Gandalf)
  texte: string; // « Oui », « Non », « Oui, et... » ou « Non, et... » (notation Lonelog)
  detail: string; // ce qui a été tiré : « d12=Gandalf, incertaine ≥8, conséquence extrême ou rebondissement »
}

// La face d'un dé du Destin, telle qu'on l'écrit.
function nomFace(face: number): string { return face === FACE_OEIL ? 'Œil' : face === FACE_GANDALF ? 'Gandalf' : String(face); }

// Lit la table d'Assertion : l'Œil et la rune de Gandalf tranchent d'office ; sinon « oui » si la face atteint le seuil de la probabilité.
export function repondreOuiNon(face: number, proba: Probabilite): ReponseOuiNon {
  const f = Math.max(1, Math.min(12, Math.round(Number.isFinite(face) ? face : 1)));
  const p = PROBABILITES.find((x) => x.cle === proba) ?? PROBABILITES[2];
  const extreme = f === FACE_OEIL || f === FACE_GANDALF;
  const oui = f === FACE_GANDALF ? true : f === FACE_OEIL ? false : f >= p.seuil;
  const mot = oui ? 'Oui' : 'Non';
  return {
    oui, extreme,
    texte: extreme ? `${mot}, et...` : mot,
    detail: `d12=${nomFace(f)}, ${p.nom.toLowerCase()} ≥${p.seuil}${extreme ? ', conséquence extrême ou rebondissement' : ''}`,
  };
}

// Les deux lignes Lonelog d'une question : « ? … » puis « -> Oui, et... (d12=…) ». Une question vide est refusée (null).
export function lignesOuiNon(question: string, face: number, proba: Probabilite): string[] | null {
  const q = question.replace(/\s+/g, ' ').replace(/^\?\s*/, '').trim();
  if (q === '') return null;
  const r = repondreOuiNon(face, proba);
  return [`? ${q.endsWith('?') ? q : `${q} ?`}`, `-> ${r.texte} (${r.detail})`];
}

// Probabilité lue d'une clé stockée ou saisie (repli : la probabilité moyenne).
export function probabiliteSure(cle: unknown): Probabilite {
  return PROBABILITES.find((p) => p.cle === cle)?.cle ?? PROBABILITE_DEFAUT;
}
