// Combat de la table : rounds, phases, positions, engagements, ordre d'action, états. Pur, sans DOM, sérialisable (futur multi-joueurs).
// Reprend la structure des rounds de L'Anneau Unique (volées initiales, puis position, engagement, résolution). Seuls des intitulés et des valeurs de jeu : aucun texte du livre.
// Le combat ne copie pas les fiches : un combattant DÉSIGNE un personnage (fiche de PJ) ou une photocopie d'adversaire posée sur la table (`ref`).

export type Position = 'avancee' | 'exposee' | 'defensive' | 'arriere' | 'escarmouche'; // positions des Héros (l'escarmouche vient du mode Arpenteur : combat à distance en mouvement)
export type Phase = 'volees' | 'position' | 'engagement' | 'resolution'; // phases : volées initiales (avant le round 1), puis les trois phases d'un round
export type Surprise = 'aucune' | 'heros' | 'adversaires'; // qui est pris par surprise (ne tire pas de volée et n'agit pas au round 1)
export type Genre = 'pj' | 'adversaire'; // camp

export const POSITIONS: readonly Position[] = ['avancee', 'exposee', 'defensive', 'arriere', 'escarmouche']; // dans l'ordre d'action
export const NOM_POSITION: Record<Position, string> = { avancee: 'Avancée', exposee: 'Exposée', defensive: 'Défensive', arriere: 'Arrière', escarmouche: 'Escarmouche (Arpenteur)' }; // libellés
// Rappel court de ce que change chaque position (reformulé).
export const RAPPEL_POSITION: Record<Position, string> = {
  avancee: 'Attaque +1d ; les attaques de mêlée contre toi aussi +1d. Manœuvre : Intimider.',
  exposee: 'Ni bonus ni malus. Manœuvre : Rallier (un seul Héros par round).',
  defensive: 'Les attaques de mêlée contre toi perdent 1d ; tes attaques perdent 1d par adversaire engagé. Manœuvre : Protéger.',
  arriere: 'Armes à distance seulement, pour attaquer comme pour être visé. Manœuvre : Mettre en joue.',
  escarmouche: 'Arpenteur, armes à distance en mouvement : tes attaques perdent 1d ; les attaques de mêlée contre toi perdent 1d (pas celles à distance). Fuir : jet normal, sans −1d. Manœuvre : Gagner du terrain.',
};
export const NOM_PHASE: Record<Phase, string> = { volees: 'Volées initiales', position: 'Position', engagement: 'Engagement', resolution: 'Résolution' }; // libellés
export const ENGAGES_MAX = 3; // un combattant de taille humaine : jusqu'à 3 adversaires, et inversement
export const COMBATTANTS_MAX = 60; // plafond
export const ETATS_MAX = 8; // états libres par combattant

// Une attaque du round : contre qui, avec quoi, et si elle est faite. Un combattant peut être engagé contre plusieurs adversaires mais n'en attaque qu'un par attaque (certains ont plusieurs attaques par round).
export interface Attaque { cible: string | null; arme: string; faite: boolean }
export const ATTAQUES_MAX = 6; // attaques par round au plus
export const MAINS_NUES = 'mains-nues'; // arme de base de tout le monde

export interface Combattant {
  id: string; // identifiant du combattant dans ce combat
  genre: Genre; // Héros ou adversaire
  ref: string; // PJ : id de la fiche ; adversaire : id de l'objet posé sur la table
  nom: string; // nom affiché (copie du moment : sert si la fiche disparaît)
  position: Position | null; // Héros seulement
  engages: string[]; // ids des combattants adverses engagés avec lui
  desAttaque: number; // dés de Maîtrise gagnés (ou perdus) par sa prochaine attaque, venus d'une manœuvre
  desSubie: number; // dés en plus ou en moins pour la prochaine attaque qui le vise (Protéger un compagnon…)
  blessures: number; // Blessures subies (adversaires : il meurt à sa Puissance)
  attaques: Attaque[]; // attaques du round (une par emplacement : 1 pour un Héros, la Puissance pour un adversaire) ; complété à la demande
  etats: string[]; // états libres (Intimidé, Prêt…)
  arrive: number; // round d'arrivée (0 = dès le début)
  agi: boolean; // a déjà agi ce round
  principale: boolean; secondaire: boolean; // actions du round utilisées
  hors: boolean; // hors de combat (mort, en fuite, inconscient)
}

export interface Combat {
  round: number; // 0 = volées initiales, sinon numéro du round
  phase: Phase; // phase en cours
  surprise: Surprise; // effet de surprise
  combattants: Combattant[]; // tous les participants
  debut: number; // date de début (ms)
  fenetre: { x: number; y: number } | null; // place du panneau (pixels), null = place d'origine
}

const borne = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n)); // borne

// Une demande de participant : de quoi créer un combattant.
export interface Participant { genre: Genre; ref: string; nom: string }

const ordrePosition = (p: Position | null): number => (p === null ? POSITIONS.length : POSITIONS.indexOf(p)); // rang d'action

// Un combattant neuf (les Héros commencent en position exposée).
export function nouveauCombattant(id: string, p: Participant, round: number): Combattant {
  return { id, genre: p.genre, ref: p.ref, nom: p.nom.trim() || 'Sans nom', position: p.genre === 'pj' ? 'exposee' : null, engages: [], desAttaque: 0, desSubie: 0, blessures: 0, attaques: [], etats: [], arrive: round, agi: false, principale: false, secondaire: false, hors: false };
}

// Crée un combat avec ces participants (les doublons de `ref` sont ignorés). `nouvelId` fournit les identifiants.
export function creerCombat(participants: readonly Participant[], nouvelId: () => string, maintenant: number, surprise: Surprise = 'aucune'): Combat {
  let c: Combat = { round: 0, phase: 'volees', surprise, combattants: [], debut: maintenant, fenetre: null };
  for (const p of participants) c = ajouterCombattant(c, p, nouvelId());
  return c;
}

// Ajoute un PJ ou un PNJ, même en cours de combat (il arrive au round courant). Sans effet si déjà là ou si le plafond est atteint.
export function ajouterCombattant(c: Combat, p: Participant, id: string): Combat {
  if (c.combattants.length >= COMBATTANTS_MAX || c.combattants.some((x) => x.genre === p.genre && x.ref === p.ref)) return c;
  const n = nouveauCombattant(id, p, c.round);
  if (c.round > 0 && c.phase === 'resolution') n.agi = true; // arrivé en pleine résolution : il agit au round suivant
  return { ...c, combattants: [...c.combattants, n] };
}

// Retire un combattant (et les engagements qui le visaient).
export function retirerCombattant(c: Combat, id: string): Combat {
  return { ...c, combattants: c.combattants.filter((x) => x.id !== id).map((x) => ({ ...x, engages: x.engages.filter((e) => e !== id), attaques: x.attaques.map((a) => (a.cible === id ? { ...a, cible: null } : a)) })) };
}

// Modifie un combattant.
const modifier = (c: Combat, id: string, f: (x: Combattant) => Combattant): Combat => ({ ...c, combattants: c.combattants.map((x) => (x.id === id ? f(x) : x)) });

export const definirPosition = (c: Combat, id: string, p: Position): Combat => modifier(c, id, (x) => (x.genre === 'pj' ? { ...x, position: p } : x)); // seuls les Héros choisissent
export const basculerHors = (c: Combat, id: string): Combat => modifier(c, id, (x) => ({ ...x, hors: !x.hors })); // hors de combat ou de retour
export const marquerAction = (c: Combat, id: string, quoi: 'principale' | 'secondaire'): Combat => modifier(c, id, (x) => ({ ...x, [quoi]: !x[quoi], agi: quoi === 'principale' ? !x.principale : x.agi })); // action utilisée (la principale marque aussi « a agi »)
export const basculerAgi = (c: Combat, id: string): Combat => modifier(c, id, (x) => ({ ...x, agi: !x.agi }));

// Ajoute ou retire un état libre.
export function basculerEtat(c: Combat, id: string, etat: string): Combat {
  const e = etat.trim().slice(0, 30); if (e === '') return c;
  return modifier(c, id, (x) => {
    const a = x.etats.findIndex((y) => y.toLowerCase() === e.toLowerCase());
    if (a >= 0) return { ...x, etats: x.etats.filter((_, i) => i !== a) };
    return x.etats.length >= ETATS_MAX ? x : { ...x, etats: [...x.etats, e] };
  });
}

// Règle une attaque d'un combattant (emplacement `index`, créé au besoin). La cible doit être l'un de ses engagés, sinon elle est ignorée.
export function definirAttaque(c: Combat, id: string, index: number, patch: Partial<Attaque>, armeParDefaut = MAINS_NUES): Combat {
  if (!Number.isInteger(index) || index < 0 || index >= ATTAQUES_MAX) return c;
  return modifier(c, id, (x) => {
    const liste = [...x.attaques]; while (liste.length <= index) liste.push({ cible: null, arme: armeParDefaut, faite: false });
    const n = { ...liste[index], ...patch };
    if (n.cible !== null && !x.engages.includes(n.cible)) n.cible = null; // on n'attaque que qui l'on affronte
    liste[index] = n; return { ...x, attaques: liste };
  });
}

// Engage deux combattants de camps opposés (refusé au-delà de la limite, rendu sans changement).
export function engager(c: Combat, a: string, b: string): Combat {
  const x = c.combattants.find((y) => y.id === a), y = c.combattants.find((z) => z.id === b);
  if (!x || !y || x.genre === y.genre || x.engages.includes(b)) return c;
  if (x.engages.length >= ENGAGES_MAX || y.engages.length >= ENGAGES_MAX) return c;
  return { ...c, combattants: c.combattants.map((z) => (z.id === a ? { ...z, engages: [...z.engages, b] } : z.id === b ? { ...z, engages: [...z.engages, a] } : z)) };
}

// Désengage deux combattants.
export function desengager(c: Combat, a: string, b: string): Combat {
  const sans = (z: Combattant, autre: string): Combattant => ({ ...z, engages: z.engages.filter((e) => e !== autre), attaques: z.attaques.map((t) => (t.cible === autre ? { ...t, cible: null } : t)) }); // plus engagé : plus de cible
  return { ...c, combattants: c.combattants.map((z) => (z.id === a ? sans(z, b) : z.id === b ? sans(z, a) : z)) };
}

// Les combattants encore en jeu.
export const enJeu = (c: Combat): Combattant[] => c.combattants.filter((x) => !x.hors);

// L'ordre d'action du round : les Héros par position (avancée, exposée, défensive, arrière), puis les adversaires. Le camp surpris n'agit pas au round 1 ; les hors de combat sont absents.
export function ordreAction(c: Combat): Combattant[] {
  const surpris: Genre | null = c.round === 1 ? (c.surprise === 'heros' ? 'pj' : c.surprise === 'adversaires' ? 'adversaire' : null) : null;
  const vivants = enJeu(c).filter((x) => x.genre !== surpris);
  const heros = vivants.filter((x) => x.genre === 'pj').map((x, i) => ({ x, i })).sort((a, b) => ordrePosition(a.x.position) - ordrePosition(b.x.position) || a.i - b.i).map((e) => e.x);
  return [...heros, ...vivants.filter((x) => x.genre === 'adversaire')];
}

// Qui doit agir maintenant : le premier de l'ordre qui n'a pas encore agi (null : tout le monde a agi).
export function courant(c: Combat): Combattant | null {
  if (c.phase !== 'resolution') return null;
  return ordreAction(c).find((x) => !x.agi) ?? null;
}

// Passe à la phase suivante. Volées → round 1 (position) → engagement → résolution → round suivant (position, actions remises à zéro).
export function phaseSuivante(c: Combat): Combat {
  if (c.phase === 'volees') return { ...c, round: 1, phase: 'position' };
  if (c.phase === 'position') return { ...c, phase: 'engagement' };
  if (c.phase === 'engagement') return { ...c, phase: 'resolution' };
  return { ...c, round: c.round + 1, phase: 'position', combattants: c.combattants.map((x) => ({ ...x, agi: false, principale: false, secondaire: false, desSubie: 0, etats: x.etats.filter((e) => !/\(round\)$/i.test(e)), attaques: x.attaques.map((t) => ({ ...t, faite: false })) })) }; // nouveau round : les effets « jusqu'à la fin du round » tombent
}

// Retour à la phase précédente (sans défaire les choix).
export function phasePrecedente(c: Combat): Combat {
  if (c.phase === 'resolution') return { ...c, phase: 'engagement' };
  if (c.phase === 'engagement') return { ...c, phase: 'position' };
  if (c.phase === 'position' && c.round === 1) return { ...c, round: 0, phase: 'volees' };
  return c;
}

// Les volées initiales : qui peut tirer (armes à distance), selon la surprise. Les surpris ne tirent pas.
export function tireursVolees(c: Combat): Combattant[] {
  const surpris: Genre | null = c.surprise === 'heros' ? 'pj' : c.surprise === 'adversaires' ? 'adversaire' : null;
  return enJeu(c).filter((x) => x.genre !== surpris);
}

// Les avertissements sur les règles de position et d'engagement (jamais bloquants : le Gardien décide).
export function avertissements(c: Combat): string[] {
  const res: string[] = [];
  const heros = enJeu(c).filter((x) => x.genre === 'pj'), advs = enJeu(c).filter((x) => x.genre === 'adversaire');
  const arriere = heros.filter((x) => x.position === 'arriere').length, melee = heros.filter((x) => x.position !== 'arriere' && x.position !== 'escarmouche').length;
  if (arriere > 0 && advs.length > 2 * heros.length) res.push(`Position arrière : il y a plus de deux fois plus d'adversaires (${advs.length}) que de Héros (${heros.length}).`);
  if (arriere > 0 && melee < 2 * arriere) res.push(`Position arrière : il faut au moins deux Héros en mêlée par Héros à l'arrière (${melee} en mêlée, ${arriere} à l'arrière).`);
  if (c.phase === 'resolution' || c.phase === 'engagement') {
    for (const h of heros.filter((x) => x.position !== 'arriere' && x.position !== 'escarmouche' && x.engages.length === 0)) res.push(`${h.nom} n'est engagé contre personne (mêlée).`);
    for (const a of advs.filter((x) => x.engages.length === 0)) res.push(`${a.nom} n'est engagé contre personne.`);
  }
  return res;
}

// Nettoie un combat lu du stockage ou d'un fichier : null si ce n'est pas un combat.
export function nettoyerCombat(brut: unknown): Combat | null {
  if (typeof brut !== 'object' || brut === null) return null;
  const o = brut as Record<string, unknown>;
  const liste = Array.isArray(o.combattants) ? o.combattants : [];
  const vus = new Set<string>(); const res: Combattant[] = [];
  for (const x of liste.slice(0, COMBATTANTS_MAX)) {
    if (typeof x !== 'object' || x === null) continue;
    const k = x as Record<string, unknown>;
    if (typeof k.id !== 'string' || k.id === '' || vus.has(k.id) || typeof k.ref !== 'string' || k.ref === '') continue;
    if (k.genre !== 'pj' && k.genre !== 'adversaire') continue;
    vus.add(k.id);
    const position = k.genre === 'pj' ? (POSITIONS.includes(k.position as Position) ? (k.position as Position) : 'exposee') : null;
    res.push({
      id: k.id, genre: k.genre, ref: k.ref, nom: typeof k.nom === 'string' && k.nom.trim() !== '' ? k.nom.slice(0, 80) : 'Sans nom', position,
      attaques: Array.isArray(k.attaques) ? k.attaques.slice(0, ATTAQUES_MAX).map((a): Attaque => { const t = (typeof a === 'object' && a !== null ? a : {}) as Record<string, unknown>; return { cible: typeof t.cible === 'string' && t.cible !== '' ? t.cible : null, arme: typeof t.arme === 'string' && t.arme !== '' ? t.arme.slice(0, 60) : MAINS_NUES, faite: t.faite === true }; }) : [],
      engages: Array.isArray(k.engages) ? k.engages.filter((e): e is string => typeof e === 'string').slice(0, ENGAGES_MAX) : [],
      etats: Array.isArray(k.etats) ? k.etats.filter((e): e is string => typeof e === 'string' && e !== '').map((e) => e.slice(0, 30)).slice(0, ETATS_MAX) : [],
      arrive: typeof k.arrive === 'number' && Number.isFinite(k.arrive) ? borne(Math.round(k.arrive), 0, 9999) : 0,
      desAttaque: typeof k.desAttaque === 'number' && Number.isFinite(k.desAttaque) ? borne(Math.round(k.desAttaque), -9, 9) : 0, desSubie: typeof k.desSubie === 'number' && Number.isFinite(k.desSubie) ? borne(Math.round(k.desSubie), -9, 9) : 0, blessures: typeof k.blessures === 'number' && Number.isFinite(k.blessures) ? borne(Math.round(k.blessures), 0, 99) : 0,
      agi: k.agi === true, principale: k.principale === true, secondaire: k.secondaire === true, hors: k.hors === true,
    });
  }
  for (const x of res) { x.engages = x.engages.filter((e) => vus.has(e) && e !== x.id); for (const a of x.attaques) if (a.cible !== null && !x.engages.includes(a.cible)) a.cible = null; } // engagements vers des combattants qui existent ; cible = un engagé
  const phases: Phase[] = ['volees', 'position', 'engagement', 'resolution'];
  const phase = phases.includes(o.phase as Phase) ? (o.phase as Phase) : 'volees';
  const round = typeof o.round === 'number' && Number.isFinite(o.round) ? borne(Math.round(o.round), 0, 9999) : 0;
  return {
    round: phase === 'volees' ? 0 : Math.max(1, round), phase,
    surprise: o.surprise === 'heros' || o.surprise === 'adversaires' ? o.surprise : 'aucune',
    combattants: res, debut: typeof o.debut === 'number' && Number.isFinite(o.debut) ? o.debut : 0,
    fenetre: typeof o.fenetre === 'object' && o.fenetre !== null && Number.isFinite((o.fenetre as { x?: number }).x) && Number.isFinite((o.fenetre as { y?: number }).y) ? { x: (o.fenetre as { x: number }).x, y: (o.fenetre as { y: number }).y } : null,
  };
}

// Le bilan de fin de combat : une ligne par combattant (état final fourni par la table : Endurance, états de fiche…).
export interface Bilan { nom: string; genre: Genre; hors: boolean; detail: string }
export function bilanCombat(c: Combat, detail: (x: Combattant) => string): Bilan[] {
  return c.combattants.map((x) => ({ nom: x.nom, genre: x.genre, hors: x.hors, detail: detail(x) }));
}

// Les dés de Maîtrise en plus ou en moins d'une attaque : positions, puis effets de manœuvres en attente (reformulé d'après les règles).
// Avancée : l'attaquant gagne 1d, et les attaques qui le visent aussi. Défensive : l'attaquant perd 1d par adversaire engagé contre lui, et les attaques qui le visent perdent 1d.
// Escarmouche (Arpenteur) : ses attaques à distance perdent 1d ; les attaques de mêlée qui le visent perdent 1d. Exposée et arrière : rien.
// `distance` : l'arme de l'attaquant est une arme à distance. `fuite` : l'attaque sert à fuir (pas de −1d en escarmouche).
export interface ModifPosition { des: number; notes: string[] }
export function modifsPosition(attaquant: Combattant, cible: Combattant | undefined, distance = false, fuite = false): ModifPosition {
  let des = 0; const notes: string[] = [];
  const melee = (x: Combattant): boolean => x.position !== 'arriere' && x.position !== 'escarmouche';
  if (attaquant.genre === 'pj' && melee(attaquant)) {
    if (attaquant.position === 'avancee') { des += 1; notes.push('Position avancée : +1d'); }
    if (attaquant.position === 'defensive') { const n = Math.max(1, attaquant.engages.length); des -= n; notes.push(`Position défensive : −${n}d (${n} adversaire${n > 1 ? 's' : ''} engagé${n > 1 ? 's' : ''})`); }
  }
  if (attaquant.genre === 'pj' && attaquant.position === 'escarmouche' && !fuite) { des -= 1; notes.push('Position d\'escarmouche : −1d'); }
  if (cible && cible.genre === 'pj') {
    if (melee(cible) && !distance) { // les attaques de mêlée qui le visent
      if (cible.position === 'avancee') { des += 1; notes.push(`${cible.nom} en position avancée : +1d`); }
      if (cible.position === 'defensive') { des -= 1; notes.push(`${cible.nom} en position défensive : −1d`); }
    }
    if (cible.position === 'escarmouche' && !distance) { des -= 1; notes.push(`${cible.nom} en escarmouche, attaque de mêlée : −1d`); }
  }
  if (attaquant.desAttaque !== 0) { des += attaquant.desAttaque; notes.push(`Manœuvre en attente : ${attaquant.desAttaque > 0 ? '+' : '−'}${Math.abs(attaquant.desAttaque)}d`); }
  if (cible && cible.desSubie !== 0) { des += cible.desSubie; notes.push(`${cible.nom} protégé : ${cible.desSubie > 0 ? '+' : '−'}${Math.abs(cible.desSubie)}d`); }
  return { des, notes };
}

// Après une attaque : les dés de manœuvre en attente sont consommés.
export function consommerDes(c: Combat, attaquantId: string, cibleId: string | null): Combat {
  return { ...c, combattants: c.combattants.map((x) => (x.id === attaquantId ? { ...x, desAttaque: 0 } : x.id === cibleId ? { ...x, desSubie: 0 } : x)) };
}

// Ajoute des dés d'attaque en attente (manœuvres Rallier, Mettre en joue, Gagner du terrain) ou des dés subis (Protéger).
export const ajouterDesAttaque = (c: Combat, id: string, n: number): Combat => modifier(c, id, (x) => ({ ...x, desAttaque: x.desAttaque + n }));
export const ajouterDesSubie = (c: Combat, id: string, n: number): Combat => modifier(c, id, (x) => ({ ...x, desSubie: x.desSubie + n }));

// Une Blessure de plus (adversaire) ; il est hors de combat quand elles atteignent sa Puissance.
export function blesser(c: Combat, id: string, puissance: number): Combat {
  return modifier(c, id, (x) => { const b = x.blessures + 1; return { ...x, blessures: b, hors: x.hors || (x.genre === 'adversaire' && b >= Math.max(1, puissance)) }; });
}

// Pose un état (sans le retirer s'il y est déjà).
export function poserEtat(c: Combat, id: string, etat: string): Combat {
  return modifier(c, id, (x) => (x.etats.some((e) => e.toLowerCase() === etat.toLowerCase()) || x.etats.length >= ETATS_MAX ? x : { ...x, etats: [...x.etats, etat] }));
}
