// Lecture d'un texte Lonelog (numérique ou analogique) : le découpe en fiche de campagne et en lignes typées.
// Lecture tolérante : tout ce qui n'est pas reconnu devient de la narration, rien n'est jeté.
import { CHAMPS_META, META_DEF, metaVide, nouvelleLigne, typeDef, type ChampMeta, type Ligne, type LigneType, type Meta } from './model'; // modèle
import { typeDeEtiquette } from './numbering'; // forme d'une scène d'après son numéro

// Ce que la lecture rend.
export interface Lu {
  titre: string; // titre de l'histoire (vide si absent)
  meta: Meta; // fiche de campagne
  lignes: Ligne[]; // les lignes
}

// Les types qui s'écrivent avec un symbole au début de la ligne.
const SYMBOLES: [string, LigneType][] = [['@', 'action'], ['?', 'question'], ['d:', 'jet'], ['->', 'resultat'], ['=>', 'consequence'], ['tbl:', 'table'], ['gen:', 'generateur']];

// Les balises entre crochets, par préfixe.
const BALISES: [string, LigneType][] = [['[#', 'reference'], ['[N:', 'pnj'], ['[L:', 'lieu'], ['[E:', 'evenement'], ['[Fil:', 'intrigue'], ['[PJ:', 'pj'], ['[Horloge:', 'horloge'], ['[Piste:', 'piste'], ['[Compteur:', 'compteur']];

const SCENE = /^(?:#{1,6}\s+)?((?:T\d+(?:\+T\d+)*-)?S\d+(?:\.\d+|[a-z])?)(?:\s+(.*))?$/; // « S3 *contexte* » ou « ### T1-S2 *…* »
const SESSION_NUM = /^(?:#{1,6}\s+)?Session\s*(.*)$/i; // « ## Session 2 »
const SESSION_ANA = /^===\s*Session\s*(.*?)\s*===$/i; // « === Session 2 === »
const CAMPAGNE_ANA = /^===\s*Journal de campagne\s*:?\s*(.*?)\s*===$/i; // « === Journal de campagne : Titre === »
const CHAMP_ANA = /^\[([^\]:#]+)\]\s*(.*)$/; // « [Date] 2025-09-03 » (pas de deux-points : ce n'est pas une balise)
const DIALOGUE = /^(?:N|PJ)\s*(?:\([^)]*\))?\s*:\s/; // « N (Garde) : … »

// Retire les astérisques d'italique autour d'un texte.
function sansItalique(t: string): string {
  const m = /^\*(.*)\*$/.exec(t.trim()); // entouré d'astérisques ?
  return (m ? m[1] : t).trim(); // sans
}

// Retire les guillemets d'une valeur YAML.
function valeurDeYaml(v: string): string {
  const t = v.trim(); // valeur
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
    try { return String(JSON.parse(t)); } catch { return t.slice(1, -1); } // guillemets doubles
  }
  if (t.startsWith("'") && t.endsWith("'") && t.length >= 2) return t.slice(1, -1).replace(/''/g, "'"); // guillemets simples
  return t; // valeur nue
}

// Associe un libellé (YAML ou analogique) au champ de la fiche.
function champDe(nom: string): ChampMeta | 'titre' | 'maj' | null {
  const n = nom.trim().toLowerCase(); // nom en minuscules
  if (n === 'title' || n === 'titre') return 'titre'; // titre
  if (n === 'last_update' || n === 'dernière mise à jour') return 'maj'; // recalculée à l'export : ignorée
  for (const k of CHAMPS_META) if (META_DEF[k].yaml === n || META_DEF[k].analogique.toLowerCase() === n) return k; // champ connu
  return null; // inconnu
}

// Lit le texte et rend la fiche et les lignes.
export function lireLonelog(brut: string): Lu {
  const texte = brut.replace(/\r\n?/g, '\n').replace(/^﻿/, ''); // fins de ligne unifiées
  const sources = texte.split('\n'); // lignes du texte
  const meta = metaVide(); // fiche
  let titre = ''; // titre
  const lignes: Ligne[] = []; // lignes lues
  let i = 0; // position de lecture

  // Bloc YAML au début.
  let k = 0; // première ligne non vide
  while (k < sources.length && !sources[k].trim()) k++; // saute les lignes vides
  if (sources[k]?.trim() === '---') {
    let fin = k + 1; // cherche la fermeture
    while (fin < sources.length && sources[fin].trim() !== '---') fin++; // jusqu'au second tiret
    if (fin < sources.length) {
      for (const l of sources.slice(k + 1, fin)) {
        const m = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(l); // « clé: valeur »
        if (!m) continue; // ligne sans clé
        const champ = champDe(m[1]); // champ visé
        if (champ === 'titre') titre = valeurDeYaml(m[2]); // titre
        else if (champ && champ !== 'maj') meta[champ] = valeurDeYaml(m[2]); // autre champ
      }
      i = fin + 1; // lecture après le bloc
    }
  }

  let session = null as Ligne | null; // dernière session lue (pour ses champs)
  let campagneAna = false; // on lit l'en-tête de campagne analogique
  let precedente = null as Ligne | null; // dernière ligne ajoutée (pour les suites indentées)

  const ajouter = (type: LigneType, contenu: string, etiq = ''): Ligne => {
    const l = nouvelleLigne(type, contenu, etiq); // nouvelle ligne
    lignes.push(l); // ajoutée
    precedente = l; // mémorisée
    return l;
  };

  for (; i < sources.length; i++) {
    const brutL = sources[i]; // ligne brute
    const l = brutL.trim(); // sans marges
    if (l.startsWith('```')) { precedente = null; continue; } // clôture : on la saute
    if (!l) { campagneAna = false; precedente = null; continue; } // ligne vide : ne produit rien

    // Crochet fermant, seul, d'une balise multiligne.
    if (l === ']' && precedente && typeDef(precedente.type).balise) continue;

    // Suite indentée d'une ligne de notation.
    if (precedente && /^\s{2,}|^\t/.test(brutL)) {
      const p: Ligne = precedente; // ligne précédente
      if (p.type !== 'prose' && p.type !== 'dialogue' && p.type !== 'session' && !/^(scene|flashback|montage|parallele)$/.test(p.type)) {
        const suite = brutL.replace(/^(\s{2}|\t)/, '').trimEnd(); // retire un niveau d'indentation
        if (suite.trim() === ']' && typeDef(p.type).balise) continue; // crochet fermant d'une balise multiligne
        p.texte += `\n${suite}`; // la suite rejoint le texte
        continue;
      }
    }

    // En-tête de campagne analogique.
    const camp = CAMPAGNE_ANA.exec(l);
    if (camp) { campagneAna = true; if (camp[1]) titre = titre || camp[1]; precedente = null; continue; }
    if (campagneAna) {
      const m = CHAMP_ANA.exec(l); // « [Champ] valeur »
      const champ = m ? champDe(m[1]) : null; // champ visé
      if (m && champ === 'titre') { titre = m[2].trim(); continue; }
      if (m && champ && champ !== 'maj' && champ !== 'titre') { meta[champ] = m[2].trim(); continue; }
      if (m && champ === 'maj') continue; // ignorée
      campagneAna = false; // fin de l'en-tête
    }

    // Titre du document.
    if (/^#\s+/.test(l) && !lignes.length) { titre = titre || l.replace(/^#\s+/, '').trim(); precedente = null; continue; }

    // Session.
    const sa = SESSION_ANA.exec(l) ?? (/^#{1,6}\s/.test(l) ? SESSION_NUM.exec(l) : null);
    if (sa) {
      session = ajouter('session', '', (/\d+/.exec(sa[1]) ?? [sa[1]])[0].trim()); // numéro de session
      precedente = null;
      continue;
    }
    if (session) {
      const info = /^\*([^*].*)\*$/.exec(l); // « *Date : … | Durée : … | Scènes : … * »
      if (info && /Date\s*:|Durée\s*:/i.test(info[1])) {
        for (const part of info[1].split('|')) {
          const kv = /^\s*([^:]+?)\s*:\s*(.*)$/.exec(part); // « Clé : valeur »
          if (!kv) continue; // pas une paire
          if (/^date$/i.test(kv[1])) session.date = kv[2].trim(); // date
          else if (/^dur[ée]e$/i.test(kv[1])) session.duree = kv[2].trim(); // durée
        }
        continue;
      }
      const res = /^(?:\*\*R[ée]sum[ée]\s*:\*\*|\[R[ée]sum[ée]\])\s*(.*)$/i.exec(l); // résumé
      if (res) { session.texte = res[1].trim(); continue; }
      const obj = /^(?:\*\*Objectifs\s*:\*\*|\[Objectifs\])\s*(.*)$/i.exec(l); // objectifs
      if (obj) { session.objectifs = obj[1].trim(); continue; }
      const dat = /^\[Date\]\s*(.*)$/i.exec(l); // date analogique
      if (dat) { session.date = dat[1].trim(); continue; }
      const dur = /^\[Dur[ée]e\]\s*(.*)$/i.exec(l); // durée analogique
      if (dur) { session.duree = dur[1].trim(); continue; }
      if (/^\[(Sc[èe]nes|Ambiance|Notes|Fils)\]/i.test(l)) continue; // champs de session sans équivalent ici : ignorés
    }

    // Scène.
    const sc = SCENE.exec(l);
    if (sc) {
      ajouter(typeDeEtiquette(sc[1]), sansItalique(sc[2] ?? ''), sc[1]); // scène, flashback, montage ou fil
      precedente = null;
      continue;
    }

    // Bloc narratif entre deux traits.
    if (l === '\\---' || l === '---') {
      const corps: string[] = []; // lignes du bloc
      let j = i + 1; // cherche le trait fermant
      while (j < sources.length && sources[j].trim() !== '---') { corps.push(sources[j]); j++; }
      if (j < sources.length) { ajouter('bloc', corps.join('\n').trim()); i = j; precedente = null; continue; } // bloc complet
    }

    // Symboles de la notation de base, tirages.
    const sym = SYMBOLES.find(([s]) => (s.endsWith(':') ? l.toLowerCase().startsWith(s) : l === s || l.startsWith(`${s} `)));
    if (sym) { ajouter(sym[1], l.slice(sym[0].length).trim()); continue; }

    // Balises.
    const bal = BALISES.find(([p]) => l.startsWith(p));
    if (bal) {
      if (l.endsWith(']')) { ajouter(bal[1], l.slice(bal[0].length, -1).trim()); continue; } // balise sur une ligne
      if (!l.includes(']')) { ajouter(bal[1], l.slice(bal[0].length).trim()); continue; } // balise multiligne : le crochet fermant viendra
    }

    // Note méta.
    if (l.startsWith('(') && l.endsWith(')')) { ajouter('meta', l.slice(1, -1).trim()); precedente = null; continue; }

    // Dialogue ou narration.
    ajouter(DIALOGUE.test(l) ? 'dialogue' : 'prose', l);
    precedente = null; // la prose n'a pas de suite indentée
  }
  return { titre, meta, lignes }; // résultat
}
