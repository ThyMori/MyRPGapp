// Écriture d'un carnet en texte Lonelog : « markdown numérique » (en-tête YAML, titres, notation entre clôtures de code)
// ou « carnet analogique » (en-têtes écrits, notation nue, comme à recopier à la main).
import { CHAMPS_META, META_DEF, estScene, typeDef, type Carnet, type Ligne } from './model'; // modèle
import { resumeScenes } from './numbering'; // résumé des scènes d'une session

// Les deux formats d'export.
export type FormatExport = 'numerique' | 'analogique';

// Met une valeur de YAML entre guillemets si elle en a besoin (deux-points, dièse, guillemets…).
function valeurYaml(v: string): string {
  const une = v.replace(/\s*\n\s*/g, ' ').trim(); // sur une seule ligne
  return /(^[\s"'#&*!|>%@`\-?[\]{},])|(: )|( #)|:$/.test(une) ? JSON.stringify(une) : une; // guillemets si besoin
}

// Date AAAA-MM-JJ d'un horodatage (heure locale).
function dateDe(ms: number): string {
  const d = new Date(ms); // date
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // format ISO court
}

// Les lignes de texte d'une ligne de notation (hors scène et session).
export function lignesNotation(l: Ligne): string[] {
  const def = typeDef(l.type); // description du type
  const morceaux = l.texte.split('\n'); // le texte, ligne par ligne
  if (l.type === 'bloc') return ['\\---', ...morceaux, '---']; // bloc narratif entre deux traits
  if (l.type === 'prose' || l.type === 'dialogue') return morceaux; // pas de symbole
  if (l.type === 'meta') return [`(${morceaux.join(' ').trim()})`]; // note entre parenthèses, sur une ligne
  if (def.balise) {
    if (morceaux.length === 1) return [`${def.avant}${morceaux[0]}${def.apres}`]; // balise courte
    return [`${def.avant}${morceaux[0]}`, ...morceaux.slice(1).map((m) => `  ${m}`), ']']; // balise multiligne : crochet fermant seul
  }
  const [premiere, ...suite] = morceaux; // première ligne et suite
  return [`${def.avant}${premiere}`.trimEnd(), ...suite.map((m) => `  ${m}`)]; // suite indentée
}

// L'en-tête d'une scène : « S3 *contexte* » (précédé de « ### » en numérique).
function enteteScene(l: Ligne, numerique: boolean): string {
  const ctx = l.texte.replace(/\s*\n\s*/g, ' ').trim(); // contexte sur une ligne
  const corps = `${l.etiq || 'S?'}${ctx ? ` *${ctx}*` : ''}`; // numéro et contexte en italique
  return numerique ? `### ${corps}` : corps; // titre markdown ou ligne nue
}

// L'en-tête d'une session (plusieurs lignes), avec les scènes qu'elle contient.
function enteteSession(l: Ligne, scenes: string, numerique: boolean): string[] {
  const n = l.etiq || '?'; // numéro de session
  if (numerique) {
    const infos = [l.date ? `Date : ${l.date}` : '', l.duree ? `Durée : ${l.duree}` : '', scenes ? `Scènes : ${scenes}` : ''].filter(Boolean); // champs présents
    const sortie = [`## Session ${n}`]; // titre
    if (infos.length) sortie.push(`*${infos.join(' | ')}*`); // ligne d'informations
    if (l.texte.trim()) sortie.push('', `**Résumé :** ${l.texte.replace(/\s*\n\s*/g, ' ').trim()}`); // résumé
    if (l.objectifs?.trim()) sortie.push('', `**Objectifs :** ${l.objectifs.replace(/\s*\n\s*/g, ' ').trim()}`); // objectifs
    return sortie;
  }
  const sortie = [`=== Session ${n} ===`]; // en-tête écrit
  if (l.date) sortie.push(`[Date] ${l.date}`); // date
  if (l.duree) sortie.push(`[Durée] ${l.duree}`); // durée
  if (scenes) sortie.push(`[Scènes] ${scenes}`); // scènes
  if (l.texte.trim()) sortie.push(`[Résumé] ${l.texte.replace(/\s*\n\s*/g, ' ').trim()}`); // résumé
  if (l.objectifs?.trim()) sortie.push(`[Objectifs] ${l.objectifs.replace(/\s*\n\s*/g, ' ').trim()}`); // objectifs
  return sortie;
}

// L'en-tête de campagne.
function enteteCampagne(c: Carnet, numerique: boolean): string[] {
  const titre = c.titre.trim() || 'Sans titre'; // titre
  if (numerique) {
    const yaml = ['---', `title: ${valeurYaml(titre)}`]; // début du bloc YAML
    for (const k of CHAMPS_META) if (c.meta[k].trim()) yaml.push(`${META_DEF[k].yaml}: ${valeurYaml(c.meta[k])}`); // champs remplis
    yaml.push(`last_update: ${dateDe(c.modifieLe)}`, '---', '', `# ${titre}`); // dernière mise à jour puis titre
    return yaml;
  }
  const sortie = [`=== Journal de campagne : ${titre} ===`, `[Titre] ${titre}`]; // en-tête écrit
  for (const k of CHAMPS_META) if (c.meta[k].trim()) sortie.push(`[${META_DEF[k].analogique}] ${c.meta[k].replace(/\s*\n\s*/g, ' ').trim()}`); // champs remplis
  sortie.push(`[Dernière mise à jour] ${dateDe(c.modifieLe)}`); // dernière mise à jour
  return sortie;
}

// Une ligne de notation commence-t-elle un nouvel échange (action ou question, après une autre ligne de notation) ?
function debutEchange(l: Ligne, precedente: Ligne | null): boolean {
  if (l.type !== 'action' && l.type !== 'question') return false; // seuls @ et ? ouvrent un échange
  return precedente !== null && precedente.type !== 'session' && !estScene(precedente.type) && precedente.type !== 'prose'; // il y avait de la notation avant
}

// Écrit le carnet entier en markdown numérique.
function exporterNumerique(c: Carnet): string {
  const blocs: string[] = [enteteCampagne(c, true).join('\n')]; // paragraphes du document
  let notation: string[] = []; // notation en attente, qui ira dans une clôture de code
  let precedente: Ligne | null = null; // ligne d'avant
  const vider = () => {
    if (!notation.length) return; // rien en attente
    blocs.push(['```', ...notation, '```'].join('\n')); // pose la clôture
    notation = []; // vidée
  };
  for (let i = 0; i < c.lignes.length; i++) {
    const l = c.lignes[i]; // ligne courante
    if (l.type === 'session') {
      vider(); // termine la notation en cours
      blocs.push(enteteSession(l, resumeScenes(lignesDeSession(c, i)), true).join('\n')); // en-tête de session
    } else if (estScene(l.type)) {
      vider(); // termine la notation en cours
      blocs.push(enteteScene(l, true)); // en-tête de scène
    } else if (l.type === 'prose') {
      vider(); // la prose se pose hors des clôtures
      blocs.push(l.texte); // paragraphe
    } else {
      if (notation.length && debutEchange(l, precedente)) notation.push(''); // ligne vide entre deux échanges
      notation.push(...lignesNotation(l)); // la notation de la ligne
    }
    precedente = l; // mémorise
  }
  vider(); // dernière notation
  return blocs.join('\n\n'); // paragraphes séparés par une ligne vide
}

// Les lignes qui suivent la session `i`, jusqu'à la session suivante.
function lignesDeSession(c: Carnet, i: number): Ligne[] {
  let fin = i + 1; // fin : la prochaine session
  while (fin < c.lignes.length && c.lignes[fin].type !== 'session') fin++; // cherche la suivante
  return c.lignes.slice(i + 1, fin); // lignes de la session
}

// Écrit le carnet entier comme dans un carnet papier (aucune clôture).
function exporterAnalogique(c: Carnet): string {
  const sortie: string[] = [...enteteCampagne(c, false)]; // lignes du document
  const vide = () => { if (sortie[sortie.length - 1] !== '') sortie.push(''); }; // une seule ligne vide d'affilée
  let precedente: Ligne | null = null; // ligne d'avant
  for (let i = 0; i < c.lignes.length; i++) {
    const l = c.lignes[i]; // ligne courante
    if (l.type === 'session') {
      vide(); // espace avant l'en-tête
      sortie.push(...enteteSession(l, resumeScenes(lignesDeSession(c, i)), false)); // en-tête de session
      vide(); // espace après
    } else if (estScene(l.type)) {
      vide(); // espace avant la scène
      sortie.push(enteteScene(l, false)); // en-tête de scène
      vide(); // espace après
    } else if (l.type === 'prose') {
      sortie.push(l.texte); // paragraphe
    } else {
      if (debutEchange(l, precedente)) vide(); // ligne vide entre deux échanges
      sortie.push(...lignesNotation(l)); // la notation de la ligne
    }
    precedente = l; // mémorise
  }
  return sortie.join('\n'); // texte entier
}

// Écrit le carnet entier dans le format demandé.
export function exporter(c: Carnet, format: FormatExport): string {
  const texte = format === 'numerique' ? exporterNumerique(c) : exporterAnalogique(c); // selon le format
  return `${texte.replace(/\n{3,}/g, '\n\n').trimEnd()}\n`; // jamais plus d'une ligne vide, fin propre
}
