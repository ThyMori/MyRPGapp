// Création d'un personnage de L'Anneau Unique : calculs purs (coûts de l'expérience, valeurs dérivées) et assemblage de la fiche.
import { ficheVierge, LIGNES_ARMES, type FicheAnneau } from './anneau'; // la fiche
import {
  armePar, ARMURES, BOUCLIERS, COMBAT, COMPETENCES, COUT_COMBAT, COUT_COMMUNE, culturePar, HEAUME, NIVEAUX_VIE, nomCompetence, POINTS_EXPERIENCE, RECOMPENSES, VERTUS, vocationPar,
  type Attr,
} from './anneauDonnees'; // listes et règles

// Tous les choix faits dans l'assistant.
export interface ChoixCreation {
  culture: string; // id de la culture
  jeuAttributs: number; // 0 à 5 : le set choisi (ou tiré au dé de Maîtrise)
  bonusRodeur: Attr | ''; // Rôdeurs : l'attribut qui gagne 1 point
  vocation: string; // id de la vocation
  favorisVocation: string[]; // 2 compétences favorites parmi les 3 de la vocation
  ennemi: string; // Champion : type d'ennemis
  favoriCulture: string; // la compétence favorite de la culture
  combatCulture: string; // la compétence de combat au rang 2
  combatLibre: string; // la compétence de combat au rang 1 (une autre)
  depenses: Record<string, number>; // rangs achetés avec les 10 points, par compétence
  particularites: string[]; // 2 particularités de la culture
  nom: string; age: string; // identité
  armes: Record<string, string>; // arme choisie par compétence de combat (id d'arme)
  armure: string; casque: boolean; bouclier: string; // protections (id ou vide)
  objetsUtiles: string; // texte libre
  recompense: string; recompenseSur: string; // récompense choisie et l'objet qu'elle améliore (texte)
  vertu: string; vertuAttr: Attr | ''; vertuFavoris: string[]; // vertu, attribut de l'Habileté, favorites de la Maîtrise
  garant: string; // nom du Garant ou vide
}

// Choix vides au départ de l'assistant.
export function choixVides(): ChoixCreation {
  return { culture: '', jeuAttributs: -1, bonusRodeur: '', vocation: '', favorisVocation: [], ennemi: '', favoriCulture: '', combatCulture: '', combatLibre: '', depenses: {}, particularites: [], nom: '', age: '', armes: {}, armure: '', casque: false, bouclier: '', objetsUtiles: '', recompense: '', recompenseSur: '', vertu: '', vertuAttr: '', vertuFavoris: [], garant: '' };
}

// Coût pour passer de `de` à `a` (rangs) : somme des coûts rang après rang. Rend null si le rang dépasse la table.
export function coutRangs(combat: boolean, de: number, a: number): number | null {
  const table = combat ? COUT_COMBAT : COUT_COMMUNE; // la bonne table
  let total = 0; // coût cumulé
  for (let r = de + 1; r <= a; r++) { const c = table[r]; if (c === undefined) return null; total += c; } // rang inconnu : refusé
  return total;
}
// Rang maximal atteignable à la création.
export const rangMax = (combat: boolean): number => (combat ? COUT_COMBAT.length - 1 : COUT_COMMUNE.length - 1);

// Rangs de départ de la culture et du choix (avant les 10 points) : communes et combat.
export function rangsDeDepart(c: ChoixCreation): { communes: Record<string, number>; combat: Record<string, number> } {
  const cu = culturePar(c.culture); // la culture
  const communes: Record<string, number> = {}; // rangs communs
  for (const k of COMPETENCES) communes[k.id] = cu?.rangs[k.id] ?? 0;
  const combat: Record<string, number> = {}; // rangs de combat
  for (const k of COMBAT) combat[k.id] = 0;
  if (cu && c.combatCulture !== '') combat[c.combatCulture] = cu.combat.rang; // « X OU Y » au rang 2
  if (c.combatLibre !== '' && c.combatLibre !== c.combatCulture) combat[c.combatLibre] = 1; // une autre au rang 1
  return { communes, combat };
}

// Points d'expérience dépensés (les achats invalides comptent comme impossibles : rend null).
export function pointsDepenses(c: ChoixCreation): number | null {
  const d = rangsDeDepart(c); // rangs de départ
  let total = 0; // points
  for (const [id, n] of Object.entries(c.depenses)) {
    if (!(n > 0)) continue; // rien acheté
    const combat = id in d.combat; // compétence de combat ?
    const base = combat ? d.combat[id] ?? 0 : d.communes[id]; // rang de départ
    if (base === undefined) return null; // compétence inconnue
    const cout = coutRangs(combat, base, base + n); // coût
    if (cout === null) return null; // rang trop haut
    total += cout;
  }
  return total;
}
export const pointsRestants = (c: ChoixCreation): number | null => { const p = pointsDepenses(c); return p === null ? null : POINTS_EXPERIENCE - p; }; // points qu'il reste

// Ce qui manque encore pour une étape (liste vide = prête). Étapes : culture, attributs, vocation, competences, experience, particularites, identite, equipement, vertu.
export function manque(c: ChoixCreation, etape: string): string[] {
  const m: string[] = []; // problèmes
  const cu = culturePar(c.culture); // culture
  if (etape === 'culture' && !cu) m.push('Choisis une culture.');
  if (etape === 'attributs') {
    if (c.jeuAttributs < 0) m.push("Choisis un set d'attributs (ou lance le dé).");
    if (c.culture === 'rodeur' && c.bonusRodeur === '') m.push('Rôdeur : choisis l’attribut qui gagne 1 point.');
  }
  if (etape === 'vocation') {
    if (!vocationPar(c.vocation)) m.push('Choisis une vocation.');
    else if (c.favorisVocation.length !== 2) m.push('Choisis 2 compétences favorites parmi les 3.');
    if (vocationPar(c.vocation)?.ennemi && c.ennemi === '') m.push("Choisis un type d'ennemis.");
  }
  if (etape === 'competences') {
    if (c.favoriCulture === '') m.push('Choisis la compétence favorite de ta culture.');
    if (c.combatCulture === '') m.push('Choisis ta compétence de combat de culture (rang 2).');
    if (c.combatLibre === '' || c.combatLibre === c.combatCulture) m.push('Choisis une autre compétence de combat (rang 1).');
  }
  if (etape === 'experience') { const r = pointsRestants(c); if (r === null || r < 0) m.push('Tu dépenses plus de points que tu n’en as.'); }
  if (etape === 'particularites' && c.particularites.length !== 2) m.push('Choisis 2 particularités.');
  if (etape === 'identite' && c.nom.trim() === '') m.push('Donne un nom à ton héros.');
  if (etape === 'vertu') {
    if (c.recompense === '') m.push('Choisis une récompense.');
    if (c.vertu === '') m.push('Choisis une vertu.');
    if (c.vertu === 'habilete' && c.vertuAttr === '') m.push("Habileté : choisis l'attribut dont le SR baisse de 1.");
    if (c.vertu === 'maitrise' && c.vertuFavoris.length !== 2) m.push('Maîtrise : choisis 2 compétences communes favorites.');
  }
  return m;
}

// Les trois valeurs d'attribut choisies, avec le bonus du Rôdeur.
export function attributsChoisis(c: ChoixCreation): Record<Attr, number> {
  const set = culturePar(c.culture)?.attributs[c.jeuAttributs] ?? [0, 0, 0]; // le set
  const a: Record<Attr, number> = { corps: set[0], coeur: set[1], esprit: set[2] }; // valeurs
  if (c.culture === 'rodeur' && c.bonusRodeur !== '') a[c.bonusRodeur] += 1; // Rois des Hommes
  return a;
}

// Assemble la fiche à partir des choix (les choix incomplets laissent des champs vides : on vérifie avec `manque` avant).
export function creerFiche(c: ChoixCreation, id: string, maintenant: number): FicheAnneau {
  const cu = culturePar(c.culture); // culture
  const vo = vocationPar(c.vocation); // vocation
  const f = ficheVierge(id, c.nom.trim().slice(0, 60) || 'Sans nom', maintenant); // fiche de base
  const att = attributsChoisis(c); // attributs
  f.attributs = att;
  f.culture = c.culture; f.avantage = cu?.avantage ?? ''; f.vocation = vo?.nom ?? '';
  f.age = c.age.trim().slice(0, 80); f.voieOmbre = vo?.voie ?? '';
  const niveau = cu?.niveauVie; // niveau de vie
  f.niveauVie = niveau ?? ''; f.tresor = niveau ? NIVEAUX_VIE[niveau].tresor : 0;
  f.garant = c.garant;
  f.particularites = [...c.particularites, vo ? (vo.ennemi && c.ennemi ? `${vo.particularite} (${c.ennemi})` : vo.particularite) : ''].filter((x) => x !== '').join(', '); // deux de la culture + celle de la vocation
  // Compétences : départ + achats, favorites.
  const d = rangsDeDepart(c); // départ
  for (const k of COMPETENCES) f.competences[k.id] = { rang: (d.communes[k.id] ?? 0) + (c.depenses[k.id] ?? 0), favorite: false };
  for (const k of COMBAT) f.combat[k.id] = (d.combat[k.id] ?? 0) + (c.depenses[k.id] ?? 0);
  const favoris = [c.favoriCulture, ...c.favorisVocation, ...(c.vertu === 'maitrise' ? c.vertuFavoris : [])]; // toutes les favorites
  for (const id2 of favoris) { const k = f.competences[id2]; if (k) k.favorite = true; }
  // Valeurs dérivées et vertu.
  const vertu = VERTUS.find((v) => v.id === c.vertu); // vertu
  f.enduranceMax = att.corps + (cu?.base.endurance ?? 0) + (c.vertu === 'resistance' ? 2 : 0);
  f.espoirMax = att.coeur + (cu?.base.espoir ?? 0) + (c.vertu === 'assurance' ? 2 : 0);
  f.parade = att.esprit + (cu?.base.parade ?? 0) + (c.vertu === 'vivacite' ? 1 : 0);
  if (c.vertu === 'habilete' && c.vertuAttr !== '') f.srAjust[c.vertuAttr] = -1;
  f.enduranceActuelle = f.enduranceMax; f.espoirActuel = f.espoirMax; // départ à plein
  f.vaillance = 1; f.sagesse = 1; // rangs de départ
  f.vertus = vertu ? `${vertu.nom} : ${vertu.effet}` : '';
  const rec = RECOMPENSES.find((r) => r.id === c.recompense); // récompense
  f.recompenses = rec ? `${rec.nom}${c.recompenseSur.trim() ? ` (${c.recompenseSur.trim()})` : rec.cible ? ` (${rec.cible})` : ''} : ${rec.effet}` : '';
  f.pointsCommunaute = c.culture === 'bree' ? 1 : 0; // l'avantage de Bree (le reste vient de la Compagnie : à régler à la main)
  // Équipement : une arme par compétence de combat au rang 1 ou plus.
  let ligne = 0; // ligne d'arme
  for (const k of COMBAT) {
    if ((f.combat[k.id] ?? 0) < 1 || ligne >= LIGNES_ARMES) continue; // pas de rang
    const a = armePar(c.armes[k.id] ?? ''); // l'arme choisie
    if (a && a.competence === k.id) f.armes[ligne++] = { nom: a.nom, degats: String(a.degats), blessure: a.blessure, charge: String(a.charge), notes: a.note };
  }
  const ar = ARMURES.find((x) => x.id === c.armure); // armure
  if (ar) f.armure = { nom: ar.nom, protection: `${ar.protection}d`, charge: String(ar.charge) };
  if (c.casque) f.casque = { nom: HEAUME.nom, protection: `+${HEAUME.protection}d`, charge: String(HEAUME.charge) };
  const bo = BOUCLIERS.find((x) => x.id === c.bouclier); // bouclier
  if (bo) f.bouclier = { nom: bo.nom, parade: `+${bo.parade}`, charge: String(bo.charge) };
  f.equipement = c.objetsUtiles.trim().slice(0, 2000);
  return f;
}

// Résumé d'un choix de compétence (pour l'affichage de l'assistant).
export const libelleRang = (id: string, rang: number): string => `${nomCompetence(id)} ${rang}`;
