// Lecture d'un fichier de l'archive (Markdown simple avec en-tête). Logique pure : pas de DOM, pas de réseau.
// Ne comprend que ce que l'archive utilise : titres, paragraphes, listes, tableaux, blocs de code, gras et code en ligne.

// Un morceau de texte, avec son style.
export interface Segment {
  texte: string; // le texte
  gras?: boolean; // en gras
  code?: boolean; // en police de code
}

// Un bloc du document.
export type Bloc =
  | { type: 'titre'; niveau: number; segments: Segment[] } // # Titre
  | { type: 'para'; segments: Segment[] } // paragraphe
  | { type: 'liste'; ordonnee: boolean; items: Segment[][] } // liste à puces ou numérotée
  | { type: 'tableau'; entetes: Segment[][]; lignes: Segment[][][] } // tableau
  | { type: 'code'; texte: string }; // bloc de code

// Un fichier lu.
export interface Fichier {
  chemin: string; // chemin dans l'archive (ex. regles/survie.md)
  meta: Record<string, string>; // en-tête : titre, type, version, date, sources…
  blocs: Bloc[]; // contenu
}

// Sépare l'en-tête (entre deux lignes « --- » au tout début) du reste du texte.
export function separerEntete(brut: string): { meta: Record<string, string>; corps: string } {
  const texte = brut.replace(/\r\n/g, '\n'); // fins de ligne unifiées
  if (!texte.startsWith('---\n')) return { meta: {}, corps: texte }; // pas d'en-tête
  const fin = texte.indexOf('\n---', 4); // ligne de fermeture
  if (fin < 0) return { meta: {}, corps: texte }; // en-tête jamais fermé : on ne devine pas
  const meta: Record<string, string> = {}; // clés lues
  for (const ligne of texte.slice(4, fin).split('\n')) {
    const i = ligne.indexOf(':'); // séparateur clé : valeur
    if (i > 0) meta[ligne.slice(0, i).trim()] = ligne.slice(i + 1).trim(); // mémorise
  }
  const reste = texte.slice(fin + 4); // après « --- »
  return { meta, corps: reste.replace(/^\n/, '') }; // corps sans la première ligne vide
}

// Découpe une ligne en segments : **gras** et `code`.
export function segmenter(ligne: string): Segment[] {
  const morceaux = ligne.split(/(\*\*[^*]+\*\*|`[^`]+`)/); // garde les séparateurs
  const out: Segment[] = []; // résultat
  for (const m of morceaux) {
    if (m === '') continue; // vide
    if (m.startsWith('**') && m.endsWith('**') && m.length > 4) out.push({ texte: m.slice(2, -2), gras: true }); // gras
    else if (m.startsWith('`') && m.endsWith('`') && m.length > 2) out.push({ texte: m.slice(1, -1), code: true }); // code
    else out.push({ texte: m }); // texte simple
  }
  return out;
}

// Découpe une ligne de tableau en cellules.
function cellules(ligne: string): string[] {
  return ligne.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()); // retire les barres des bords
}

// Transforme le corps Markdown en blocs.
export function lireBlocs(corps: string): Bloc[] {
  const lignes = corps.split('\n'); // une entrée par ligne
  const blocs: Bloc[] = []; // résultat
  let para: string[] = []; // lignes du paragraphe en cours
  // Termine le paragraphe en cours.
  const finPara = (): void => {
    if (para.length) blocs.push({ type: 'para', segments: segmenter(para.join(' ')) }); // un seul paragraphe
    para = []; // repart à zéro
  };
  let i = 0; // ligne courante
  while (i < lignes.length) {
    const l = lignes[i]; // ligne lue
    if (l.trim().startsWith('```')) {
      finPara(); // ferme le paragraphe
      const code: string[] = []; // contenu du bloc
      i++; // saute l'ouverture
      while (i < lignes.length && !lignes[i].trim().startsWith('```')) code.push(lignes[i++]); // jusqu'à la fermeture
      i++; // saute la fermeture
      blocs.push({ type: 'code', texte: code.join('\n') }); // ajoute
      continue;
    }
    const titre = /^(#{1,4})\s+(.*)$/.exec(l); // # Titre
    if (titre) {
      finPara(); // ferme le paragraphe
      blocs.push({ type: 'titre', niveau: titre[1].length, segments: segmenter(titre[2]) }); // ajoute
      i++;
      continue;
    }
    if (l.trim().startsWith('|')) {
      finPara(); // ferme le paragraphe
      const rangs: string[][] = []; // lignes du tableau
      while (i < lignes.length && lignes[i].trim().startsWith('|')) rangs.push(cellules(lignes[i++])); // lit tout le tableau
      const corpsRangs = rangs.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c))); // retire la ligne « --- »
      if (corpsRangs.length) blocs.push({ type: 'tableau', entetes: corpsRangs[0].map(segmenter), lignes: corpsRangs.slice(1).map((r) => r.map(segmenter)) }); // ajoute
      continue;
    }
    const puce = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(l); // élément de liste
    if (puce) {
      finPara(); // ferme le paragraphe
      const ordonnee = /^\s*\d+\./.test(l); // numérotée ?
      const items: Segment[][] = []; // éléments
      while (i < lignes.length) {
        const m = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(lignes[i]); // encore un élément ?
        if (!m) break; // fin de liste
        items.push(segmenter(m[1])); // ajoute
        i++;
      }
      blocs.push({ type: 'liste', ordonnee, items }); // ajoute
      continue;
    }
    if (l.trim() === '') finPara(); // ligne vide : fin de paragraphe
    else para.push(l.trim().replace(/^>\s?/, '')); // texte (citation : on retire le « > »)
    i++;
  }
  finPara(); // dernier paragraphe
  return blocs;
}

// Lit un fichier complet.
export function lireFichier(chemin: string, brut: string): Fichier {
  const { meta, corps } = separerEntete(brut); // en-tête et corps
  return { chemin, meta, blocs: lireBlocs(corps) }; // fichier lu
}

// Titre à afficher : celui de l'en-tête, sinon le nom du fichier.
export function titreDe(f: Fichier): string {
  return f.meta.titre || f.chemin.replace(/^.*\//, '').replace(/\.md$/, ''); // repli sur le nom
}

// Les familles de l'archive, dans l'ordre d'affichage.
export const FAMILLES: { id: string; libelle: string }[] = [
  { id: 'regle', libelle: 'Règles' },
  { id: 'oracle', libelle: 'Oracles' },
  { id: 'objet', libelle: 'Objets' },
  { id: 'vehicule', libelle: 'Véhicules' },
  { id: 'monde', libelle: 'Aventures et monde' },
];

// Classe les fichiers par famille (d'après `type`), triés par titre ; ce qui n'a pas de famille connue va dans « Autres ».
export function classer(fichiers: Fichier[]): { libelle: string; fichiers: Fichier[] }[] {
  const connus = new Set(FAMILLES.map((f) => f.id)); // familles prévues
  const groupes = FAMILLES.map((f) => ({ libelle: f.libelle, fichiers: fichiers.filter((x) => x.meta.type === f.id) })); // un groupe par famille
  const autres = fichiers.filter((x) => !connus.has(x.meta.type ?? '')); // le reste
  if (autres.length) groupes.push({ libelle: 'Autres', fichiers: autres }); // groupe de repli
  for (const g of groupes) g.fichiers.sort((a, b) => titreDe(a).localeCompare(titreDe(b), 'fr')); // tri par titre
  return groupes.filter((g) => g.fichiers.length > 0); // pas de groupe vide
}

// Garde les fichiers dont le titre, la source ou le texte contient la recherche (sans tenir compte des accents ni de la casse).
export function filtrer(fichiers: Fichier[], recherche: string): Fichier[] {
  const norme = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); // sans accents ni majuscules
  const q = norme(recherche.trim()); // recherche normalisée
  if (!q) return fichiers; // pas de recherche : tout
  const texteDe = (f: Fichier): string =>
    f.blocs
      .map((b) => {
        if (b.type === 'code') return b.texte; // texte du code
        if (b.type === 'liste') return b.items.map((it) => it.map((s) => s.texte).join('')).join(' '); // éléments
        if (b.type === 'tableau') return [...b.entetes, ...b.lignes.flat()].map((c) => c.map((s) => s.texte).join('')).join(' '); // cellules
        return b.segments.map((s) => s.texte).join(''); // titre ou paragraphe
      })
      .join(' '); // tout le texte du fichier
  return fichiers.filter((f) => norme(`${titreDe(f)} ${f.meta.sources ?? ''} ${texteDe(f)}`).includes(q)); // contient la recherche
}
