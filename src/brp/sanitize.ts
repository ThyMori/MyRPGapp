// Remise en ordre des fiches BRP lues dans le stockage : une fiche abîmée est complétée, jamais perdue.
import { lireMarques } from '../boite/marques'; // PNJ et photocopies
import { CARACS, CARAC_DEFAUT, CARAC_MAX, CARAC_MIN, COMPETENCES, FAMILLES, type BrpChar, type CaracId, type CompEtat, type CompPerso } from './model'; // modèle

// Ramène un nombre dans des bornes (entier ; valeur de repli si ce n'est pas un nombre).
function borne(v: unknown, min: number, max: number, repli: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : repli; // arrondi puis borné
}

// Texte sûr, limité en longueur.
function texte(v: unknown, max = 200): string {
  return typeof v === 'string' ? v.slice(0, max) : ''; // texte ou vide
}

// Une fiche neuve.
export function neuve(id: string, maintenant = Date.now()): BrpChar {
  const caracs = Object.fromEntries(CARACS.map((c) => [c.id, CARAC_DEFAUT])) as Record<CaracId, number>; // toutes à 10
  return { id, nom: '', profession: '', age: '', caracs, pvActuels: Math.ceil((CARAC_DEFAUT + CARAC_DEFAUT) / 2), ppActuels: CARAC_DEFAUT, comps: {}, perso: [], notes: '', creeLe: maintenant };
}

// Remet une fiche lue en ordre (valeur inconnue = fiche neuve).
export function sanitizeBrp(raw: unknown, repliId: string): BrpChar {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>; // objet lu
  const base = neuve(typeof o.id === 'string' && o.id ? o.id : repliId, borne(o.creeLe, 0, 8.64e15, Date.now())); // fiche neuve de départ
  const lus = (typeof o.caracs === 'object' && o.caracs !== null ? o.caracs : {}) as Record<string, unknown>; // caractéristiques lues
  for (const c of CARACS) base.caracs[c.id] = borne(lus[c.id], CARAC_MIN, CARAC_MAX, CARAC_DEFAUT); // chacune bornée
  const compsLues = (typeof o.comps === 'object' && o.comps !== null ? o.comps : {}) as Record<string, Partial<CompEtat>>; // états lus
  for (const d of COMPETENCES) {
    const e = compsLues[d.id]; // état lu
    if (e) base.comps[d.id] = { ajout: borne(e.ajout, -99, 99, 0), coche: e.coche === true }; // état remis en ordre
  }
  base.perso = (Array.isArray(o.perso) ? o.perso : []).slice(0, 60).map((p: Partial<CompPerso>, i: number): CompPerso => ({
    id: texte(p?.id, 40) || `p${i}`, // identifiant
    label: texte(p?.label, 60) || 'Compétence', // nom
    base: borne(p?.base, 0, 100, 0), // base
    famille: FAMILLES.includes(texte(p?.famille)) ? texte(p?.famille) : 'Savoirs', // rubrique connue
    ajout: borne(p?.ajout, -99, 99, 0), // ajout
    coche: p?.coche === true, // coche
  }));
  Object.assign(base, lireMarques(o)); // PNJ, photocopie
  base.nom = texte(o.nom, 80); // nom
  base.profession = texte(o.profession, 80); // métier
  base.age = texte(o.age, 10); // âge
  base.notes = texte(o.notes, 4000); // notes
  const pvm = Math.ceil((base.caracs.con + base.caracs.tai) / 2); // PV maximum
  base.pvActuels = borne(o.pvActuels, -20, pvm, pvm); // PV actuels (négatifs possibles : mourant)
  base.ppActuels = borne(o.ppActuels, 0, base.caracs.pou, base.caracs.pou); // PP actuels
  return base;
}

// Remet en ordre toute la liste.
export function sanitizeListe(raw: unknown): BrpChar[] {
  if (!Array.isArray(raw)) return []; // pas une liste
  return raw.slice(0, 200).map((r, i) => sanitizeBrp(r, `b${i}`)); // chaque fiche remise en ordre
}
