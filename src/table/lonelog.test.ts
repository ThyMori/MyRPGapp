// Tests de la lecture des lignes Lonelog.
import { describe, expect, it } from 'vitest';
import { analyserLigne, analyserTexte, avecSymbole, decouperBalises, ligneDuJet, prochaineScene, tonDe } from './lonelog';

describe('lignes du cœur de Lonelog', () => {
  it('reconnaît les cinq symboles', () => {
    expect(analyserLigne('@ Crocheter la serrure')).toMatchObject({ type: 'action', symbole: '@', corps: 'Crocheter la serrure' });
    expect(analyserLigne('? Y a-t-il quelqu\'un ?')).toMatchObject({ type: 'question', symbole: '?' });
    expect(analyserLigne('d: d20+3=17 vs DC 15 -> Succès')).toMatchObject({ type: 'jet', symbole: 'd:', ton: 'ok' });
    expect(analyserLigne('-> Non, but... (d6=3)')).toMatchObject({ type: 'resultat', ton: 'mitige' });
    expect(analyserLigne('=> La porte grince.')).toMatchObject({ type: 'consequence', symbole: '=>' });
  });
  it('lit l\'issue d\'un jet : succès, échec, raccourcis', () => {
    expect(tonDe('Échec')).toBe('ko');
    expect(tonDe('Oui, mais...')).toBe('mitige');
    expect(tonDe('Succès partiel')).toBe('mitige');
    expect(tonDe('S')).toBe('ok');
    expect(tonDe('F')).toBe('ko');
    expect(tonDe('Une épée brisée')).toBeNull();
    expect(analyserLigne('d: 5≥4').ton).toBe('ok');
    expect(analyserLigne('d: 2≤4').ton).toBe('ko');
  });
  it('une ligne sans symbole est du texte', () => {
    expect(analyserLigne('Bonjour tout le monde')).toMatchObject({ type: 'texte', symbole: '' });
    expect(analyserLigne('2 + 2 -> pas au début')).toMatchObject({ type: 'texte' });
  });
  it('reconnaît les scènes, leurs variantes et les fils parallèles', () => {
    expect(analyserLigne('S1 *Ruelle sombre, minuit*').scene).toEqual({ identifiant: 'S1', lieu: 'Ruelle sombre, minuit' });
    expect(analyserLigne('S5a *Flashback*').scene?.identifiant).toBe('S5a');
    expect(analyserLigne('S7.2 *Jour 3*').scene?.identifiant).toBe('S7.2');
    expect(analyserLigne('t1-s2 *Retour*').scene?.identifiant).toBe('T1-S2');
    expect(analyserLigne('S5 *Entrepôt* [COMBAT]').type).toBe('scene');
    expect(analyserLigne('S12 *en cours').scene?.lieu).toBe('en cours');
    expect(analyserLigne('Salut').type).toBe('texte');
    expect(analyserLigne('S2 est une bonne idée').type).toBe('texte');
  });
  it('reconnaît notes méta, dialogues, tables et générateurs', () => {
    expect(analyserLigne('(note : test de règle)')).toMatchObject({ type: 'meta', corps: 'note : test de règle' });
    expect(analyserLigne('N (Garde) : "Qui est là ?"')).toMatchObject({ type: 'dialogue', acteur: 'Garde', corps: '"Qui est là ?"' });
    expect(analyserLigne('PJ : "Restez calme."').type).toBe('dialogue');
    expect(analyserLigne('tbl: d100=42 -> "Une épée"').type).toBe('table');
    expect(analyserLigne('gen: PNJ').type).toBe('generateur');
  });
});

describe('balises', () => {
  it('découpe texte et balises, avec champs et références', () => {
    const s = decouperBalises('Je vois [N:Jonah|amical|blessé] et [#L:Phare].');
    expect(s).toHaveLength(5);
    const b = (s[1] as { balise: { genre: string; nom: string; champs: string[] } }).balise;
    expect(b).toMatchObject({ genre: 'N', nom: 'Jonah', champs: ['amical', 'blessé'] });
    expect((s[4] as { texte: string }).texte).toBe('.');
    expect((s[3] as { balise: { reference: boolean } }).balise.reference).toBe(true);
    expect((s[2] as { texte: string }).texte).toBe(' et ');
  });
  it('lit la progression des horloges, pistes et événements', () => {
    const h = (decouperBalises('[Horloge:Rituel 5/12]')[0] as { balise: { genre: string; nom: string; progression?: unknown } }).balise;
    expect(h).toMatchObject({ genre: 'Horloge', nom: 'Rituel', progression: { actuel: 5, total: 12 } });
    const e = (decouperBalises('[E:HorlogeAlerte 3/4]')[0] as { balise: { progression?: unknown } }).balise;
    expect(e.progression).toEqual({ actuel: 3, total: 4 });
  });
  it('accepte les noms anglais et ignore un crochet qui n\'est pas une balise', () => {
    expect((decouperBalises('[Thread:Piste|Open]')[0] as { balise: { genre: string } }).balise.genre).toBe('Fil');
    expect((decouperBalises('[PC:Alex|PV 8]')[0] as { balise: { genre: string } }).balise.genre).toBe('PJ');
    expect(decouperBalises('un [crochet] seul')).toEqual([{ texte: 'un [crochet] seul' }]);
  });
  it('une ligne de balises seules est reconnue', () => {
    expect(analyserLigne('[PJ:Alex|PV 8] [N:Jonah]').type).toBe('balises');
    expect(analyserLigne('=> Blessé [N:Jonah|blessé]').segments).toHaveLength(2);
  });
});

describe('add-ons combat et ressources', () => {
  it('reconnaît les manches, les blocs et les actes d\'autres acteurs', () => {
    expect(analyserLigne('Rd3')).toMatchObject({ type: 'tour', tour: 3 });
    expect(analyserLigne('Rd3 Roster: [PJ:Alex|HP 3] [F:Boss|HP 4]').segments.filter((x) => 'balise' in x)).toHaveLength(2);
    expect(analyserLigne('[COMBAT]').type).toBe('bloc');
    expect(analyserLigne('[/COMBAT]').type).toBe('bloc');
    expect(analyserLigne('[RESOURCES]').type).toBe('bloc');
    expect(analyserLigne('--- COMBAT ---').type).toBe('bloc');
    expect(analyserLigne('@(Thug A) Lunges at me')).toMatchObject({ type: 'action', acteur: 'Thug A', symbole: '@(Thug A)' });
    const f = (analyserLigne('[F:Thug A|HP 6|Close]').segments[0] as { balise: { genre: string } }).balise;
    expect(f.genre).toBe('F');
    expect((analyserLigne('[Inv:Torche|3→2]').segments[0] as { balise: { genre: string; champs: string[] } }).balise).toMatchObject({ genre: 'Inv', nom: 'Torche', champs: ['3→2'] });
  });
});

describe('aides à la saisie', () => {
  it('met un symbole en début de ligne en remplaçant l\'ancien', () => {
    expect(avecSymbole('', '@')).toBe('@ ');
    expect(avecSymbole('Ouvrir la porte', '@')).toBe('@ Ouvrir la porte');
    expect(avecSymbole('@ Ouvrir', '?')).toBe('? Ouvrir');
    expect(avecSymbole('@(Thug) Frapper', '=>')).toBe('=> Frapper');
  });
  it('numérote la scène suivante', () => {
    expect(prochaineScene([])).toBe('S1');
    expect(prochaineScene(['bonjour', 'S1 *Taverne*', '@ boire', 'S3 *Place*', 'S3a *Flashback*'])).toBe('S4');
  });
  it('écrit un jet en ligne d:', () => {
    expect(ligneDuJet({ lignes: ['D20 : 17', 'Modificateur : +2'], total: 19 })).toBe('d: D20 : 17, Modificateur : +2 = 19');
    expect(ligneDuJet({ lignes: ['Maîtrise'], total: 5, verdict: { texte: 'Réussite', ok: true } })).toBe('d: Maîtrise = 5 -> Réussite');
  });
  it('analyse un message de plusieurs lignes', () => {
    expect(analyserTexte('@ Tirer\n\n-> Touché').map((l) => l.type)).toEqual(['action', 'resultat']);
  });
});

describe('dialogue direct', () => {
  it('une réplique entre guillemets est un dialogue', () => {
    for (const t of ['"Salut !"', '« Salut ! »', '“Salut !”']) expect(analyserLigne(t).type).toBe('dialogue');
    expect(analyserLigne('Il pleut').type).toBe('texte');
  });
});
