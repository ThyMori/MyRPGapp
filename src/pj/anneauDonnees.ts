// Données de création d'un personnage de L'Anneau Unique (2e édition) : seulement les listes de choix et les valeurs nécessaires aux règles.
// (Ce fichier ne recopie pas le texte du livre : les descriptions sont des résumés très courts.)

export type Attr = 'corps' | 'coeur' | 'esprit'; // les trois attributs
export const ATTRIBUTS: { id: Attr; nom: string }[] = [{ id: 'corps', nom: 'Corps' }, { id: 'coeur', nom: 'Cœur' }, { id: 'esprit', nom: 'Esprit' }]; // dans l'ordre de la fiche

// Les 18 compétences communes, rangées par attribut (colonnes de la fiche).
export const COMPETENCES: { id: string; nom: string; attr: Attr }[] = [
  { id: 'presence', nom: 'Présence', attr: 'corps' }, { id: 'athletisme', nom: 'Athlétisme', attr: 'corps' }, { id: 'vigilance', nom: 'Vigilance', attr: 'corps' },
  { id: 'chasse', nom: 'Chasse', attr: 'corps' }, { id: 'chant', nom: 'Chant', attr: 'corps' }, { id: 'artisanat', nom: 'Artisanat', attr: 'corps' },
  { id: 'inspiration', nom: 'Inspiration', attr: 'coeur' }, { id: 'voyage', nom: 'Voyage', attr: 'coeur' }, { id: 'intuition', nom: 'Intuition', attr: 'coeur' },
  { id: 'soins', nom: 'Soins', attr: 'coeur' }, { id: 'courtoisie', nom: 'Courtoisie', attr: 'coeur' }, { id: 'art_guerre', nom: 'Art de la guerre', attr: 'coeur' },
  { id: 'persuasion', nom: 'Persuasion', attr: 'esprit' }, { id: 'discretion', nom: 'Discrétion', attr: 'esprit' }, { id: 'inspection', nom: 'Inspection', attr: 'esprit' },
  { id: 'exploration', nom: 'Exploration', attr: 'esprit' }, { id: 'enigmes', nom: 'Énigmes', attr: 'esprit' }, { id: 'connaissances', nom: 'Connaissances', attr: 'esprit' },
];
export const COMBAT: { id: string; nom: string }[] = [{ id: 'arcs', nom: 'Arcs' }, { id: 'epees', nom: 'Épées' }, { id: 'haches', nom: 'Haches' }, { id: 'lances', nom: 'Lances' }]; // compétences de combat
export const nomCompetence = (id: string): string => COMPETENCES.find((c) => c.id === id)?.nom ?? COMBAT.find((c) => c.id === id)?.nom ?? id; // nom d'une compétence

export type NiveauVie = 'Modeste' | 'Courant' | 'Prospère'; // niveaux de vie de départ
// Trésor de départ et nombre d'objets utiles selon le niveau de vie.
export const NIVEAUX_VIE: Record<NiveauVie, { tresor: number; objets: number }> = { Modeste: { tresor: 0, objets: 1 }, Courant: { tresor: 30, objets: 2 }, Prospère: { tresor: 90, objets: 3 } };

export interface Culture {
  id: string; nom: string; // identifiant et nom
  avantage: string; resume: string; // avantage culturel : nom + résumé d'une ligne
  trait?: { nom: string; resume: string }; // défaut propre à la culture (ex. Longue défaite des Elfes), écrit avec l'avantage
  niveauVie: NiveauVie; // niveau de vie de départ
  attributs: [number, number, number][]; // les six sets [corps, cœur, esprit] (dé de Maîtrise 1 à 6)
  base: { endurance: number; espoir: number; parade: number }; // Endurance = Corps + x, Espoir = Cœur + x, Parade = Esprit + x
  rangs: Record<string, number>; // rangs de départ des compétences communes
  favorites: [string, string]; // une des deux est favorite
  combat: { choix: [string, string]; rang: number }; // « X OU Y » au rang 2
  particularites: string[]; // huit particularités, on en choisit deux
  age: string; // âge typique pour partir à l'aventure
}

export const CULTURES: Culture[] = [
  {
    id: 'bardide', nom: 'Bardides', avantage: 'Intrépide', resume: 'Tes tests de VAILLANCE sont favorisés.', niveauVie: 'Prospère', age: 'dès 18 ans environ',
    attributs: [[5, 7, 2], [4, 7, 3], [5, 6, 3], [4, 6, 4], [5, 5, 4], [6, 6, 2]], base: { endurance: 20, espoir: 8, parade: 12 },
    rangs: { presence: 1, inspiration: 2, persuasion: 3, athletisme: 1, voyage: 1, discretion: 0, vigilance: 0, intuition: 2, inspection: 1, chasse: 2, soins: 0, exploration: 1, chant: 1, courtoisie: 2, enigmes: 0, artisanat: 1, art_guerre: 2, connaissances: 1 },
    favorites: ['inspiration', 'athletisme'], combat: { choix: ['arcs', 'epees'], rang: 2 },
    particularites: ['Beau', 'Courageux', 'Entêté', 'Fier', 'Généreux', 'Grand', 'Impétueux', 'Passionné'],
  },
  {
    id: 'elfe', nom: 'Elfes du Lindon', avantage: 'Précision elfique', resume: "Tant que tu n'es pas Mélancolique, 1 point d'Espoir donne une Réussite magique sur une compétence où tu as au moins un rang.", trait: { nom: 'Longue défaite', resume: "Phase de Communauté, étape de réduction de l'Ombre : tu ne peux perdre que 1 point d'Ombre (voir Rémission spirituelle)." }, niveauVie: 'Modeste', age: 'adulte vers 100 ans',
    attributs: [[5, 2, 7], [4, 3, 7], [5, 3, 6], [4, 4, 6], [5, 4, 5], [6, 2, 6]], base: { endurance: 20, espoir: 8, parade: 12 },
    rangs: { presence: 2, inspiration: 1, persuasion: 0, athletisme: 2, voyage: 0, discretion: 3, vigilance: 2, intuition: 0, inspection: 0, chasse: 0, soins: 1, exploration: 0, chant: 2, courtoisie: 0, enigmes: 0, artisanat: 2, art_guerre: 0, connaissances: 3 },
    favorites: ['chant', 'connaissances'], combat: { choix: ['arcs', 'lances'], rang: 2 },
    particularites: ['Beau', 'Circonspect', 'Jovial', 'Majestueux', 'Patient', 'Rapide', 'Subtil', 'Vue perçante'],
  },
  {
    id: 'hobbit', nom: 'Hobbits de la Comté', avantage: 'Bon sens hobbit', resume: "Tes tests de SAGESSE sont favorisés (+1d à l'Ombre contre la Cupidité). Armes limitées (« semi-hommes »), pas de grand bouclier.", niveauVie: 'Courant', age: 'majorité à 33 ans',
    attributs: [[3, 6, 5], [3, 7, 4], [2, 7, 5], [4, 6, 4], [4, 5, 5], [2, 6, 6]], base: { endurance: 18, espoir: 10, parade: 12 },
    rangs: { presence: 0, inspiration: 0, persuasion: 2, athletisme: 0, voyage: 0, discretion: 3, vigilance: 2, intuition: 2, inspection: 0, chasse: 0, soins: 1, exploration: 0, chant: 2, courtoisie: 2, enigmes: 3, artisanat: 1, art_guerre: 0, connaissances: 0 },
    favorites: ['discretion', 'courtoisie'], combat: { choix: ['arcs', 'epees'], rang: 2 },
    particularites: ['Affable', 'Curieux', 'Honorable', 'Jovial', 'Loyal', 'Passionné', 'Rustre', 'Vue perçante'],
  },
  {
    id: 'bree', nom: 'Hommes de Bree', avantage: 'Originaire de Bree', resume: 'Chaque Homme de Bree de la Compagnie ajoute 1 point à la Communauté.', niveauVie: 'Courant', age: 'jeune adulte',
    attributs: [[2, 5, 7], [3, 4, 7], [3, 5, 6], [4, 4, 6], [4, 5, 5], [2, 6, 6]], base: { endurance: 20, espoir: 10, parade: 10 },
    rangs: { presence: 0, inspiration: 2, persuasion: 2, athletisme: 1, voyage: 1, discretion: 1, vigilance: 1, intuition: 2, inspection: 1, chasse: 1, soins: 0, exploration: 1, chant: 1, courtoisie: 3, enigmes: 2, artisanat: 2, art_guerre: 0, connaissances: 0 },
    favorites: ['intuition', 'enigmes'], combat: { choix: ['haches', 'lances'], rang: 2 },
    particularites: ['Affable', 'Curieux', 'Généreux', 'Loyal', 'Malin', 'Patient', 'Rustre', 'Sincère'],
  },
  {
    id: 'nain', nom: 'Nains du Peuple de Durin', avantage: 'Infatigable', resume: "La Charge de ton armure (casque compris, sans le bouclier) est divisée par deux, arrondie au supérieur. Pas de grand arc, grande lance ni grand bouclier.", niveauVie: 'Prospère', age: 'dès 50 ans environ',
    attributs: [[7, 2, 5], [7, 3, 4], [6, 3, 5], [6, 4, 4], [5, 4, 5], [6, 2, 6]], base: { endurance: 22, espoir: 8, parade: 10 },
    rangs: { presence: 2, inspiration: 0, persuasion: 0, athletisme: 1, voyage: 3, discretion: 0, vigilance: 0, intuition: 0, inspection: 3, chasse: 0, soins: 0, exploration: 2, chant: 1, courtoisie: 1, enigmes: 2, artisanat: 2, art_guerre: 1, connaissances: 1 },
    favorites: ['voyage', 'artisanat'], combat: { choix: ['haches', 'epees'], rang: 2 },
    particularites: ['Circonspect', 'Entêté', 'Fier', 'Impétueux', 'Majestueux', 'Malin', 'Secret', 'Sévère'],
  },
  {
    id: 'rodeur', nom: 'Rôdeurs du Nord', avantage: 'Rois des Hommes', resume: "Ajoute 1 point à un Attribut de ton choix.", trait: { nom: 'Allégeance des Dúnedain', resume: "Phase de Communauté (hors Yule) : tu ne peux récupérer qu'un nombre de points d'Espoir égal à la moitié de ton Cœur, arrondi au supérieur." }, niveauVie: 'Modeste', age: 'vers 20 ans',
    attributs: [[7, 5, 2], [7, 4, 3], [6, 5, 3], [6, 4, 4], [5, 5, 4], [6, 6, 2]], base: { endurance: 20, espoir: 6, parade: 14 },
    rangs: { presence: 1, inspiration: 0, persuasion: 0, athletisme: 2, voyage: 2, discretion: 2, vigilance: 2, intuition: 0, inspection: 1, chasse: 2, soins: 2, exploration: 2, chant: 0, courtoisie: 0, enigmes: 0, artisanat: 0, art_guerre: 2, connaissances: 2 },
    favorites: ['chasse', 'connaissances'], combat: { choix: ['lances', 'epees'], rang: 2 },
    particularites: ['Courageux', 'Grand', 'Honorable', 'Rapide', 'Secret', 'Sévère', 'Sincère', 'Subtil'],
  },
];
export const culturePar = (id: string): Culture | undefined => CULTURES.find((c) => c.id === id); // retrouve une culture

export interface Vocation { id: string; nom: string; favorites: [string, string, string]; particularite: string; voie: string; ennemi?: boolean } // une vocation
export const ENNEMIS = ['Araignées', 'Hommes Malfaisants', 'Morts-Vivants', 'Orques', 'Trolls', 'Wargs']; // choix du Champion
export const VOCATIONS: Vocation[] = [
  { id: 'capitaine', nom: 'Capitaine', favorites: ['art_guerre', 'inspiration', 'persuasion'], particularite: 'Commandement', voie: 'Attrait du pouvoir' },
  { id: 'champion', nom: 'Champion', favorites: ['athletisme', 'chasse', 'presence'], particularite: 'Connaissance des ennemis', voie: 'Malédiction de vengeance', ennemi: true },
  { id: 'chasseur', nom: 'Chasseur de Trésors', favorites: ['discretion', 'exploration', 'inspection'], particularite: "Monte-en-l'air", voie: 'Mal du dragon' },
  { id: 'erudit', nom: 'Érudit', favorites: ['artisanat', 'connaissances', 'enigmes'], particularite: 'Rimes de savoir', voie: 'Attrait des secrets' },
  { id: 'messager', nom: 'Messager', favorites: ['chant', 'courtoisie', 'voyage'], particularite: 'Folklore', voie: 'Folie itinérante' },
  { id: 'protecteur', nom: 'Protecteur', favorites: ['intuition', 'soins', 'vigilance'], particularite: "Conscience de l'Ombre", voie: 'Voie du désespoir' },
];
export const vocationPar = (id: string): Vocation | undefined => VOCATIONS.find((v) => v.id === id); // retrouve une vocation

// Coûts de l'expérience acquise (10 points) : coût pour atteindre le rang indiqué (indice = rang visé).
export const POINTS_EXPERIENCE = 10; // points à dépenser
export const COUT_COMMUNE = [0, 1, 2, 3, 5]; // rangs 1 à 4
export const COUT_COMBAT = [0, 2, 4, 6]; // rangs 1 à 3

// Armes (compétence de combat, dégâts, blessure, charge).
export interface ArmeType { id: string; nom: string; competence: string; degats: number; blessure: string; charge: number; note: string }
export const ARMES: ArmeType[] = [
  { id: 'arc', nom: 'Arc', competence: 'arcs', degats: 3, blessure: '14', charge: 2, note: 'À distance, deux mains' },
  { id: 'grand_arc', nom: 'Grand arc', competence: 'arcs', degats: 4, blessure: '16', charge: 4, note: 'À distance, deux mains' },
  { id: 'epee_courte', nom: 'Épée courte', competence: 'epees', degats: 3, blessure: '16', charge: 1, note: '' },
  { id: 'epee', nom: 'Épée', competence: 'epees', degats: 4, blessure: '16', charge: 2, note: '' },
  { id: 'epee_longue', nom: 'Épée longue', competence: 'epees', degats: 5, blessure: '16/18', charge: 3, note: 'Une ou deux mains' },
  { id: 'lance_courte', nom: 'Lance courte', competence: 'lances', degats: 3, blessure: '14', charge: 2, note: 'Peut être lancée' },
  { id: 'lance', nom: 'Lance', competence: 'lances', degats: 4, blessure: '14/16', charge: 3, note: 'Une ou deux mains, peut être lancée' },
  { id: 'grande_lance', nom: 'Grande lance', competence: 'lances', degats: 5, blessure: '16', charge: 4, note: 'Deux mains' },
  { id: 'hache', nom: 'Hache', competence: 'haches', degats: 5, blessure: '18', charge: 2, note: '' },
  { id: 'hache_long', nom: 'Hache à long manche', competence: 'haches', degats: 6, blessure: '18/20', charge: 3, note: 'Une ou deux mains' },
  { id: 'grande_hache', nom: 'Grande hache', competence: 'haches', degats: 7, blessure: '20', charge: 4, note: 'Deux mains' },
  { id: 'bigot', nom: 'Bigot', competence: 'haches', degats: 7, blessure: '18', charge: 3, note: 'Deux mains' },
];
export const armePar = (id: string): ArmeType | undefined => ARMES.find((a) => a.id === id); // retrouve une arme
// Armes permises à une culture (les Hobbits et les Nains ont des limites).
export function armePermise(culture: string, armeId: string): boolean {
  if (culture === 'hobbit') return ['arc', 'epee_courte', 'lance', 'lance_courte', 'hache'].includes(armeId); // « semi-hommes »
  if (culture === 'nain') return !['grand_arc', 'grande_lance'].includes(armeId); // « naugrim »
  return true; // les autres : tout
}

export interface ArmureType { id: string; nom: string; protection: number; charge: number } // une armure ou un casque
export const ARMURES: ArmureType[] = [
  { id: 'cuir', nom: 'Chemise de cuir', protection: 1, charge: 3 },
  { id: 'corselet', nom: 'Corselet à manches longues', protection: 2, charge: 6 },
  { id: 'chemise_mailles', nom: 'Chemise de mailles', protection: 3, charge: 9 },
  { id: 'cotte_mailles', nom: 'Cotte de mailles', protection: 4, charge: 12 },
];
export const HEAUME: ArmureType = { id: 'heaume', nom: 'Heaume', protection: 1, charge: 4 }; // casque (+1d)
export interface BouclierType { id: string; nom: string; parade: number; charge: number } // un bouclier
export const BOUCLIERS: BouclierType[] = [
  { id: 'rondache', nom: 'Rondache', parade: 1, charge: 2 },
  { id: 'bouclier', nom: 'Bouclier', parade: 2, charge: 4 },
  { id: 'grand_bouclier', nom: 'Grand bouclier', parade: 3, charge: 6 },
];

// Une récompense et une vertu de départ (une de chaque au début).
export interface Choix { id: string; nom: string; effet: string; cible?: string } // nom, effet court, à quoi ça s'applique
export const RECOMPENSES: Choix[] = [
  { id: 'acere', nom: 'Acéré', cible: 'arme', effet: "Coup perforant sur un 9 ou plus au jet d'attaque." },
  { id: 'ajuste', nom: 'Ajusté', cible: 'armure ou casque', effet: '+2 à tes tests de PROTECTION.' },
  { id: 'astucieux', nom: 'Astucieux', cible: 'armure, casque ou bouclier', effet: 'Charge réduite de 2.' },
  { id: 'devastateur', nom: 'Dévastateur', cible: 'arme', effet: 'Dégâts +1.' },
  { id: 'feroce', nom: 'Féroce', cible: 'arme', effet: 'Blessure +2.' },
  { id: 'renforce', nom: 'Renforcé', cible: 'bouclier', effet: 'Modificateur de Parade du bouclier +1.' },
];
export const VERTUS: Choix[] = [
  { id: 'assurance', nom: 'Assurance', effet: 'Espoir +2.' },
  { id: 'habilete', nom: 'Habileté', effet: "SR d'un Attribut −1 (à choisir)." },
  { id: 'main_sure', nom: 'Main sûre', effet: '+1 au CORPS pour un Coup puissant, +1 au dé du Destin pour un Coup perforant.' },
  { id: 'maitrise', nom: 'Maîtrise', effet: 'Deux nouvelles compétences communes favorites (à choisir).' },
  { id: 'resistance', nom: 'Résistance', effet: 'Endurance +2.' },
  { id: 'vivacite', nom: 'Vivacité', effet: 'Parade +1.' },
];

// Garants de départ (choisis par la Compagnie) : nom, bonus de Communauté.
export const GARANTS: { nom: string; communaute: number; vocations: string }[] = [
  { nom: 'Balin, fils de Fundin', communaute: 1, vocations: 'Capitaine, Champion' },
  { nom: 'Bilbo Sacquet', communaute: 2, vocations: 'Chasseur de Trésors, Érudit' },
  { nom: 'Círdan le Charpentier de Nefs', communaute: 1, vocations: 'Érudit, Messager' },
  { nom: 'Gandalf le Gris', communaute: 2, vocations: 'Capitaine, Messager' },
  { nom: 'Gilraen, fille de Dírhael', communaute: 0, vocations: 'Champion, Protecteur' },
  { nom: 'Tom Bombadil et Baie d’Or', communaute: 2, vocations: 'Chasseur de Trésors, Protecteur' },
];
