// Tests du module Lonelog : numérotation, saisie, écriture (deux formats), lecture, remise en ordre.
import { describe, expect, it } from 'vitest'; // outils de test
import { typeSuivant, reconnaitreSymbole } from './flow'; // aides à la saisie
import { exporter } from './format'; // écriture
import { TYPES, estScene, metaVide, nouvelleLigne, type Carnet, type Ligne, type LigneType } from './model'; // modèle
import { carnetNeuf } from './neuf'; // carnet neuf
import { etiquetteSuivante, resumeScenes, typeDeEtiquette } from './numbering'; // numérotation
import { lireLonelog } from './parse'; // lecture
import { sanitizeCarnet, sanitizeCarnets } from './sanitize'; // remise en ordre

// Fabrique une ligne rapidement.
const L = (type: LigneType, texte = '', etiq = ''): Ligne => nouvelleLigne(type, texte, etiq);

// Un carnet d'essai assez complet.
function exemple(): Carnet {
  const s = L('session', 'On installe le décor.', '1');
  s.date = '2026-12-12';
  s.duree = '1h30';
  s.objectifs = 'Trouver le phare.';
  const c: Carnet = {
    id: 'c1', titre: 'Les marées: un récit', meta: { ...metaVide(), regles: 'BRP + oracle maison', joueur: 'Thierry', notes: 'Ton sobre' }, creeLe: 0, modifieLe: Date.UTC(2026, 11, 12, 12),
    lignes: [
      s, L('scene', 'Quai, matin', 'S1'),
      L('action', 'Parler au passeur'), L('jet', 'Persuasion d100=34 vs 55 -> Succès'), L('consequence', 'Il baisse la voix.'),
      L('question', 'Est-il seul ?'), L('resultat', 'Non, mais… (d6=3)'), L('consequence', 'Un enfant se cache derrière lui.'),
      L('pnj', 'Passeur|méfiant'), L('horloge', 'Marée 2/6'), L('pj', 'Alex\n| trait: curieux\n| stat: PV 8'),
      L('prose', 'La brume avale le quai.'), L('dialogue', 'N (Passeur) : "Montez."'),
      L('table', 'Rencontre (d6)\n1-2: Rien\n3: Traces'), L('generateur', 'PNJ\nRôle: d6=3 -> Marchand'),
      L('bloc', 'Le journal dit :\n"Jour 47."'), L('meta', 'note : test de la règle'),
      L('flashback', 'Quai, il y a dix ans', 'S1a'), L('montage', 'Jour 3', 'S1.1'), L('parallele', 'En ville', 'T2-S1'), L('scene', 'Retour', 'S2'),
    ],
  };
  return c;
}

describe('types', () => {
  it('a un descriptif par type, sans doublon', () => {
    expect(new Set(TYPES.map((t) => t.id)).size).toBe(TYPES.length); // pas de doublon
    for (const t of TYPES) expect(t.libelle.length).toBeGreaterThan(0); // chacun a un libellé
  });
  it('reconnaît les types de scène', () => {
    expect(estScene('flashback')).toBe(true); // scène
    expect(estScene('action')).toBe(false); // pas une scène
  });
});

describe('numérotation', () => {
  it('numérote les sessions, scènes, flashbacks, montages et fils', () => {
    const base = [L('session', '', '1'), L('scene', '', 'S1'), L('scene', '', 'S2')];
    expect(etiquetteSuivante([], 'session')).toBe('1'); // première session
    expect(etiquetteSuivante(base, 'session')).toBe('2'); // seconde session
    expect(etiquetteSuivante(base, 'scene')).toBe('S3'); // scène suivante
    expect(etiquetteSuivante([], 'scene')).toBe('S1'); // première scène
    expect(etiquetteSuivante(base, 'flashback')).toBe('S2a'); // flashback de S2
    expect(etiquetteSuivante([...base, L('flashback', '', 'S2a')], 'flashback')).toBe('S2b'); // lettre suivante
    expect(etiquetteSuivante([...base, L('flashback', '', 'S2a')], 'scene')).toBe('S3'); // un flashback ne change pas le fil
    expect(etiquetteSuivante(base, 'montage')).toBe('S2.1'); // première vignette
    expect(etiquetteSuivante([...base, L('montage', '', 'S2.1')], 'montage')).toBe('S2.2'); // suivante
    expect(etiquetteSuivante(base, 'parallele')).toBe('T1-S1'); // premier fil
    expect(etiquetteSuivante([L('parallele', '', 'T2-S3')], 'parallele')).toBe('T2-S4'); // même fil
    expect(etiquetteSuivante(base, 'action')).toBe(''); // pas de numéro
  });
  it('devine la forme d’une scène d’après son numéro', () => {
    expect(typeDeEtiquette('S3')).toBe('scene');
    expect(typeDeEtiquette('S3a')).toBe('flashback');
    expect(typeDeEtiquette('S7.2')).toBe('montage');
    expect(typeDeEtiquette('T2-S1')).toBe('parallele');
    expect(typeDeEtiquette('T1+T2-S5')).toBe('parallele');
  });
  it('résume les scènes d’une session', () => {
    expect(resumeScenes([L('scene', '', 'S1'), L('action'), L('scene', '', 'S3')])).toBe('S1-S3');
    expect(resumeScenes([L('scene', '', 'S4')])).toBe('S4');
    expect(resumeScenes([L('action')])).toBe('');
  });
});

describe('saisie', () => {
  it('propose la suite du cycle de jeu', () => {
    expect(typeSuivant('action')).toBe('jet');
    expect(typeSuivant('jet')).toBe('consequence'); // le jet contient déjà son résultat
    expect(typeSuivant('question')).toBe('resultat');
    expect(typeSuivant('resultat')).toBe('consequence');
    expect(typeSuivant('consequence')).toBe('action');
  });
  it('reconnaît un symbole tapé en début de ligne', () => {
    expect(reconnaitreSymbole('@ Crocheter')).toEqual({ type: 'action', texte: 'Crocheter' });
    expect(reconnaitreSymbole('? Qui ?')).toEqual({ type: 'question', texte: 'Qui ?' });
    expect(reconnaitreSymbole('d: 5≥4')).toEqual({ type: 'jet', texte: '5≥4' });
    expect(reconnaitreSymbole('-> Oui')).toEqual({ type: 'resultat', texte: 'Oui' });
    expect(reconnaitreSymbole('=> Il part')).toEqual({ type: 'consequence', texte: 'Il part' });
    expect(reconnaitreSymbole('tbl: Rencontre')?.type).toBe('table');
    expect(reconnaitreSymbole('Bonjour')).toBeNull(); // rien à reconnaître
    expect(reconnaitreSymbole('@Collé')).toBeNull(); // il faut une espace
  });
});

describe('écriture', () => {
  it('écrit le markdown numérique', () => {
    const t = exporter(exemple(), 'numerique');
    expect(t.startsWith('---\ntitle: "Les marées: un récit"\n')).toBe(true); // YAML, deux-points protégé
    expect(t).toContain('ruleset: BRP + oracle maison'); // champ rempli
    expect(t).toContain('last_update: 2026-12-12'); // mise à jour
    expect(t).toContain('# Les marées: un récit'); // titre
    expect(t).toContain('## Session 1\n*Date : 2026-12-12 | Durée : 1h30 | Scènes : S1-S2*'); // session avec scènes
    expect(t).toContain('**Résumé :** On installe le décor.'); // résumé
    expect(t).toContain('### S1 *Quai, matin*'); // scène
    expect(t).toContain('```\n@ Parler au passeur\nd: Persuasion d100=34 vs 55 -> Succès\n=> Il baisse la voix.\n\n? Est-il seul ?\n-> Non, mais… (d6=3)'); // notation dans une clôture, échanges séparés
    expect(t).toContain('\n\nLa brume avale le quai.\n\n'); // prose hors clôture
    expect(t).toContain('[PJ:Alex\n  | trait: curieux\n  | stat: PV 8\n]'); // balise multiligne
    expect(t).toContain('tbl: Rencontre (d6)\n  1-2: Rien\n  3: Traces'); // table en ligne
    expect(t).toContain('\\---\nLe journal dit :\n"Jour 47."\n---'); // bloc narratif
    expect(t).toContain('(note : test de la règle)'); // méta
    expect((t.match(/```/g) ?? []).length % 2).toBe(0); // clôtures équilibrées
  });
  it('écrit le carnet analogique, sans clôture', () => {
    const t = exporter(exemple(), 'analogique');
    expect(t).toContain('=== Journal de campagne : Les marées: un récit ===\n[Titre] Les marées: un récit\n[Règles] BRP + oracle maison'); // en-tête
    expect(t).toContain('=== Session 1 ===\n[Date] 2026-12-12\n[Durée] 1h30\n[Scènes] S1-S2\n[Résumé] On installe le décor.\n[Objectifs] Trouver le phare.'); // session
    expect(t).toContain('S1 *Quai, matin*\n\n@ Parler au passeur'); // scène puis ligne vide
    expect(t).not.toContain('```'); // aucune clôture
    expect(t).not.toContain('## '); // aucun titre markdown
    expect(t.endsWith('\n')).toBe(true); // fin propre
  });
  it('gère un carnet vide ou une ligne vide', () => {
    expect(exporter({ ...carnetNeuf(), lignes: [] }, 'numerique')).toContain('# Sans titre'); // sans lignes
    const c = carnetNeuf();
    const t = exporter(c, 'analogique');
    expect(t).toContain('S1'); // la scène vide garde son numéro
    expect(t).toMatch(/\n@\n?$/); // l'action vide reste un « @ »
  });
});

describe('lecture', () => {
  // Compare deux listes de lignes sans les identifiants.
  const nu = (ls: Ligne[]) => ls.map(({ id: _id, ...reste }) => reste);
  it('relit ce qu’elle a écrit (numérique)', () => {
    const c = exemple();
    const lu = lireLonelog(exporter(c, 'numerique'));
    expect(lu.titre).toBe(c.titre); // titre
    expect(lu.meta.regles).toBe('BRP + oracle maison'); // fiche
    expect(lu.meta.notes).toBe('Ton sobre');
    expect(nu(lu.lignes)).toEqual(nu(c.lignes)); // mêmes lignes
  });
  it('relit ce qu’elle a écrit (analogique)', () => {
    const c = exemple();
    const lu = lireLonelog(exporter(c, 'analogique'));
    expect(lu.titre).toBe(c.titre);
    expect(lu.meta.joueur).toBe('Thierry');
    expect(nu(lu.lignes)).toEqual(nu(c.lignes));
  });
  it('est stable : écrire, lire, écrire redonne le même texte', () => {
    for (const f of ['numerique', 'analogique'] as const) {
      const a = exporter(exemple(), f);
      const lu = lireLonelog(a);
      const b = exporter({ id: 'x', titre: lu.titre, meta: lu.meta, lignes: lu.lignes, creeLe: 0, modifieLe: Date.UTC(2026, 11, 12, 12) }, f);
      expect(b).toBe(a);
    }
  });
  it('lit une écriture à la main, avec ses variantes', () => {
    const lu = lireLonelog('S1 *Ruelle sombre, minuit*\n@ Se faufiler\nd: Discrétion 4 vs ND 5 -> Échec\n=> Un bruit !\n[N:Garde|vigilant]\n[#N:Garde]\nT2-S3 *Ailleurs*\nS4.2\n(rappel : relire)\nUn texte libre.\n');
    expect(lu.lignes.map((l) => l.type)).toEqual(['scene', 'action', 'jet', 'consequence', 'pnj', 'reference', 'parallele', 'montage', 'meta', 'prose']);
    expect(lu.lignes[0].etiq).toBe('S1'); // numéro
    expect(lu.lignes[0].texte).toBe('Ruelle sombre, minuit'); // contexte sans astérisques
    expect(lu.lignes[7].texte).toBe(''); // scène sans contexte
  });
  it('ne perd jamais une ligne inconnue', () => {
    const lu = lireLonelog('quelque chose\n???\n');
    expect(lu.lignes.map((l) => l.texte)).toEqual(['quelque chose', '???']); // tout est gardé comme narration
  });
  it('supporte les fins de ligne Windows et le BOM', () => {
    const lu = lireLonelog('\uFEFF@ Un\r\n=> Deux\r\n');
    expect(lu.lignes.map((l) => l.type)).toEqual(['action', 'consequence']);
  });
  it('lit l’en-tête YAML avec guillemets', () => {
    const lu = lireLonelog('---\ntitle: "A: B"\ngenre: Mystère\nplayer: \'Moi\'\n---\n\n# Autre\n\n@ Go\n');
    expect(lu.titre).toBe('A: B');
    expect(lu.meta.genre).toBe('Mystère');
    expect(lu.meta.joueur).toBe('Moi');
    expect(lu.lignes).toHaveLength(1); // le titre « # » n'est pas une ligne
  });
});

describe('remise en ordre', () => {
  it('répare un carnet abîmé', () => {
    const c = sanitizeCarnet({ id: 5, titre: 12, meta: 'x', lignes: [{ type: 'inconnu', texte: 'a' }, null, { type: 'session', texte: 'r', date: 3 }], creeLe: 'hier' }, 1000);
    expect(c).not.toBeNull();
    expect(c!.titre).toBe(''); // titre invalide
    expect(c!.lignes).toHaveLength(2); // la ligne nulle est retirée
    expect(c!.lignes[0].type).toBe('prose'); // type inconnu : narration
    expect(c!.lignes[1].date).toBe(''); // date invalide
    expect(c!.creeLe).toBe(1000); // date de repli
  });
  it('refuse ce qui n’est pas une liste, dédouble les identifiants', () => {
    expect(sanitizeCarnets('oups')).toEqual([]);
    const liste = sanitizeCarnets([{ id: 'a' }, { id: 'a' }]);
    expect(liste).toHaveLength(2);
    expect(liste[0].id).not.toBe(liste[1].id);
  });
  it('borne la taille des textes', () => {
    const c = sanitizeCarnet({ lignes: [{ type: 'prose', texte: 'x'.repeat(30000) }] });
    expect(c!.lignes[0].texte.length).toBe(20000);
  });
});

describe('carnet neuf', () => {
  it('commence par une session, une scène et une action', () => {
    const c = carnetNeuf(new Date(2026, 11, 12));
    expect(c.lignes.map((l) => l.type)).toEqual(['session', 'scene', 'action']);
    expect(c.lignes[0].date).toBe('2026-12-12');
    expect(c.lignes[1].etiq).toBe('S1');
  });
});

describe('capture d’un jet de fiche', () => {
  it('écrit un jet BRP', async () => {
    const { jetBrp } = await import('./capture');
    expect(jetBrp('Persuasion', 34, 55, 'réussite')).toBe('Persuasion d100=34 vs 55 -> réussite');
    expect(jetBrp(' ', 99, 10, 'maladresse')).toBe('Jet d100=99 vs 10 -> maladresse'); // nom vide
  });
  it('écrit un jet de L’Anneau Unique', async () => {
    const { jetTor } = await import('./capture');
    const o = { featFaces: [8], keptIndex: 0, keptFace: 8, featValue: 8, successDice: [{ face: 4, rune: false, ignored: false }, { face: 1, rune: false, ignored: true }], total: 12, runes: 0, targetNumber: 14, eye: false, gandalf: false, autoFail: false, success: false, level: 'fail' } as never;
    expect(jetTor('Épée', o, 'Échec')).toBe('Épée Destin=8 Maîtrise=4 = 12 vs SR 14 -> Échec');
  });
});

describe('capture d’un oracle', () => {
  it('écrit un Oui/Non et un tirage de table', async () => {
    const { captureOuiNon, captureTable, captureJet } = await import('./capture');
    expect(captureOuiNon(' Est-il seul ? ', 'Non, mais…', 53, 'Une chance sur deux')).toEqual([
      { type: 'question', texte: 'Est-il seul ?' }, { type: 'resultat', texte: 'Non, mais… (d100=53, une chance sur deux)' }, { type: 'consequence', texte: '' }]);
    expect(captureTable('Action', 100, 42, 'Chasser')[0]).toEqual({ type: 'table', texte: 'Action d100=42 -> Chasser' });
    expect(captureJet('Escalade d100=90 vs 40 -> échec').map((l) => l.type)).toEqual(['jet', 'consequence']);
  });
});
