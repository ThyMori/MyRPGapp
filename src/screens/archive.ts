// Écran « Archive » : liste et lecture des fichiers du dossier archive/ (règles, oracles, objets, aventures).
// Les fichiers sont intégrés à l'app au moment de la construction ; on ne les écrit jamais depuis l'app.
import { classer, filtrer, lireFichier, titreDe, type Bloc, type Fichier, type Segment } from '../archive/parse'; // lecture
import { byId } from '../ui/dom'; // éléments
import { onScreenShown } from '../ui/nav'; // navigation

// Tous les fichiers Markdown de l'archive, lus en texte (le README du dossier est une notice, pas une fiche).
const BRUTS = import.meta.glob('../../archive/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FICHIERS: Fichier[] = Object.entries(BRUTS)
  .filter(([chemin]) => !chemin.endsWith('/archive/README.md')) // retire la notice
  .map(([chemin, brut]) => lireFichier(chemin.replace(/^.*\/archive\//, ''), brut)); // chemin relatif à archive/

let ouvert: Fichier | null = null; // fichier en cours de lecture (null = on voit la liste)

// Un fichier est-il ouvert ? (utilisé par le bouton Retour)
export function isArchiveOpen(): boolean {
  return ouvert !== null; // état courant
}

// Ferme la lecture et revient à la liste.
export function closeArchive(): void {
  ouvert = null; // plus de fichier ouvert
  afficher(); // redessine
}

// Crée un élément avec du texte (toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, texte?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (texte !== undefined) e.textContent = texte; // texte sûr
  if (classe) e.className = classe; // classe CSS
  return e;
}

// Ajoute des segments (texte, gras, code) dans un élément.
function remplir(parent: HTMLElement, segments: Segment[]): void {
  for (const s of segments) {
    if (s.gras) parent.append(el('strong', s.texte)); // gras
    else if (s.code) parent.append(el('code', s.texte)); // code
    else parent.append(document.createTextNode(s.texte)); // texte simple
  }
}

// Dessine un bloc du document.
function dessinerBloc(b: Bloc): HTMLElement {
  if (b.type === 'titre') {
    const h = el(`h${Math.min(4, b.niveau + 1)}` as 'h2' | 'h3' | 'h4' | 'h5'); // le titre du fichier (niveau 1) devient h2
    remplir(h, b.segments); // contenu
    return h;
  }
  if (b.type === 'liste') {
    const l = el(b.ordonnee ? 'ol' : 'ul'); // liste
    for (const it of b.items) {
      const li = el('li'); // élément
      remplir(li, it); // contenu
      l.append(li);
    }
    return l;
  }
  if (b.type === 'tableau') {
    const cadre = el('div', undefined, 'arch-table'); // défilement horizontal sur petit écran
    const t = el('table'); // tableau
    const tr0 = el('tr'); // ligne d'en-tête
    for (const c of b.entetes) {
      const th = el('th'); // cellule d'en-tête
      remplir(th, c); // contenu
      tr0.append(th);
    }
    t.append(tr0);
    for (const ligne of b.lignes) {
      const tr = el('tr'); // ligne
      for (const c of ligne) {
        const td = el('td'); // cellule
        remplir(td, c); // contenu
        tr.append(td);
      }
      t.append(tr);
    }
    cadre.append(t);
    return cadre;
  }
  if (b.type === 'code') return el('pre', b.texte); // bloc de code
  const p = el('p'); // paragraphe
  remplir(p, b.segments); // contenu
  return p;
}

// Redessine la liste ou la lecture, selon l'état.
function afficher(): void {
  byId('archive-list-view').hidden = ouvert !== null; // liste visible si rien d'ouvert
  byId('archive-reader').hidden = ouvert === null; // lecture visible si un fichier est ouvert
  if (ouvert) {
    const doc = byId('archive-doc'); // zone de lecture
    doc.replaceChildren(); // vide
    doc.append(el('h2', titreDe(ouvert))); // titre
    const infos = [ouvert.meta.version ? `version ${ouvert.meta.version}` : '', ouvert.meta.date ?? '', ouvert.meta.sources ? `source : ${ouvert.meta.sources}` : ''].filter(Boolean); // ligne d'infos
    if (infos.length) doc.append(el('p', infos.join(' · '), 'arch-meta')); // version, date, source
    // Le premier titre du fichier répète le titre de l'en-tête : on le saute.
    const blocs = ouvert.blocs[0]?.type === 'titre' && ouvert.blocs[0].niveau === 1 ? ouvert.blocs.slice(1) : ouvert.blocs; // sans le doublon
    for (const b of blocs) doc.append(dessinerBloc(b)); // contenu
    doc.scrollTop = 0; // en haut
    return;
  }
  const liste = byId('archive-list'); // zone de liste
  liste.replaceChildren(); // vide
  const recherche = byId<HTMLInputElement>('archive-search').value; // texte cherché
  const groupes = classer(filtrer(FICHIERS, recherche)); // familles
  if (!groupes.length) {
    liste.append(el('p', FICHIERS.length ? 'Rien ne correspond à cette recherche.' : "L'archive est vide pour l'instant.", 'arch-vide')); // message
    return;
  }
  for (const g of groupes) {
    liste.append(el('h3', g.libelle)); // titre de la famille
    const ul = el('ul', undefined, 'arch-items'); // fichiers de la famille
    for (const f of g.fichiers) {
      const li = el('li'); // ligne
      const b = el('button', undefined, 'arch-item'); // bouton d'ouverture
      b.type = 'button'; // pas un envoi de formulaire
      b.append(el('span', titreDe(f), 'arch-item-titre')); // titre
      if (f.meta.sources) b.append(el('span', f.meta.sources, 'arch-item-src')); // source
      b.addEventListener('click', () => { ouvert = f; afficher(); }); // ouvre
      li.append(b);
      ul.append(li);
    }
    liste.append(ul);
  }
}

// Démarre l'écran.
export function initArchive(): void {
  byId('btn-archive-back').addEventListener('click', closeArchive); // retour à la liste
  byId<HTMLInputElement>('archive-search').addEventListener('input', afficher); // filtre en tapant
  onScreenShown('archive', afficher); // redessine à chaque affichage
  afficher();
}
