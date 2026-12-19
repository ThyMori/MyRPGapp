// Catalogue de base : les adversaires du livre de règles (profils chiffrés + capacités résumées en quelques mots, reformulées).
// Aucun texte du livre n'est recopié : seulement les valeurs de jeu (niveau, Endurance, Puissance, Haine / Détermination, Parade, Armure, attaques).
// Pur, sans DOM, testé. Les fiches ont des identifiants fixes (« livre-… ») : les ajouter deux fois ne crée pas de doublon.
import { ficheAdvVierge, MAX_ADVERSAIRES, type Attaque, type BibliothequeAdv, type FicheAdversaire, type Moral } from './adversaire'; // fiches
import type { DossierPj } from './anneau'; // dossiers

// Capacités redoutables résumées. « {M} » = Haine ou Détermination selon l'adversaire.
export const CAPACITES: Record<string, string> = {
  'Lâcheté': 'Intimidée, elle perd aussi 1 point de {M}.',
  'Cri de triomphe': 'Dépense 1 {M} : rend 1 {M} à tous les autres {E} du combat.',
  'Vitesse du serpent': 'Dépense 1 {M} : une attaque qui la vise est défavorisée.',
  'Peuple farouche': 'Dépense 1 {M} : un jet d’attaque favorisé en plus (+1d).',
  'Abomination': 'Début du combat : Terreur (Ombre) pour les Héros en vue ; ceux qui ratent ne peuvent plus dépenser d’Espoir.',
  'Blessure mortelle': 'Les Héros Blessés lancent le dé du Destin défavorisé pour la Gravité.',
  'Résistance abominable': 'Insensible aux mains nues ; au lieu de tomber à 0, subit un Coup perforant et, si elle survit, retrouve toute son Endurance.',
  'Peur du feu': 'Perd 1 {M} par round engagée contre un porteur de torche.',
  'Aversion pour le soleil': 'Perd 1 {M} par round en plein soleil.',
  'Épouvantables sortilèges': 'Dépense 1 {M} : 3 points d’Ombre (Sorcellerie) ; cible Mélancolique ou ratée : s’endort (réveil par CHANT ou après 1 h).',
  'Habitant des ténèbres': 'Attaques favorisées dans l’obscurité.',
  'Plus noir que les ténèbres': 'Dépense 1 {M} : ténèbres surnaturelles, les Héros perdent (2d) à leurs premières attaques.',
  'Assaut brutal': 'Dépense 1 {M} après une Morsure : seconde Morsure sur la même cible.',
  'Poison orque': 'Une Blessure inflige aussi le poison.',
  'Force effroyable': 'Sur un Coup perforant, dépense 1 {M} : Protection de la cible défavorisée.',
  'Grand bond': 'Dépense 1 {M} : attaque un Héros même en position arrière.',
  'Cuir robuste': 'Dépense 1 {M} : (2d) à un jet de Protection.',
  'Effroi': 'Dépense 1 {M} : 2 points d’Ombre (Terreur) aux Héros en vue ; ceux qui ratent ne peuvent plus dépenser d’Espoir.',
  'Aversion (Nains)': 'Attaques favorisées contre les Nains.',
  'Immortelle': 'Dépense 1 {M} : annule une Blessure ou remonte son Endurance au maximum (sans effet contre une arme magique anti Morts-Vivants).',
  'Impassible': 'Insensible à Intimider l’adversaire (sauf Réussite magique).',
};

// Une entrée du catalogue. Les capacités sont des noms de CAPACITES, avec « (espèce) » facultatif pour le Cri de triomphe.
interface Entree {
  cle: string; nom: string; groupe: string; // identifiant court, nom, dossier
  niveau: number; traits: string; endurance: number; puissance: number; moral: Moral; valeur: number; parade: string; armure: string;
  attaques: [string, number, string, string, string][]; // arme, niveau, dégâts, blessure, propriété
  capacites: string[];
}
const D = 'determination' as const; const H = 'haine' as const; // les deux sortes de moral

export const ENTREES: Entree[] = [
  { cle: 'larron', nom: 'Larron', groupe: 'Bandits', niveau: 2, traits: 'Circonspect, Preste', endurance: 8, puissance: 1, moral: D, valeur: 2, parade: '—', armure: '2', attaques: [['Gourdin', 2, '3', '12', ''], ['Arc', 2, '3', '14', 'Perforation']], capacites: ['Lâcheté'] },
  { cle: 'chef-bandits', nom: 'Chef des Bandits', groupe: 'Bandits', niveau: 3, traits: 'Impitoyable, Secret', endurance: 12, puissance: 1, moral: D, valeur: 3, parade: '+1', armure: '2', attaques: [['Épée courte', 3, '3', '16', ''], ['Arc', 2, '3', '14', 'Perforation']], capacites: ['Cri de triomphe (Bandits)'] },
  { cle: 'voleur-grand-chemin', nom: 'Voleur de Grand Chemin', groupe: 'Bandits', niveau: 4, traits: 'Rapide, Vengeur', endurance: 16, puissance: 1, moral: D, valeur: 4, parade: '—', armure: '2', attaques: [['Lance', 3, '4', '14', 'Perforation'], ['Arc', 2, '3', '14', 'Perforation']], capacites: ['Vitesse du serpent'] },
  { cle: 'pillard-sud', nom: 'Pillard du Sud', groupe: 'Hommes du Sud hostiles', niveau: 4, traits: 'Endurci, Rusé', endurance: 16, puissance: 1, moral: D, valeur: 4, parade: '+1', armure: '2', attaques: [['Hache', 3, '5', '18', ''], ['Lance courte', 2, '3', '14', 'Perforation']], capacites: ['Peuple farouche'] },
  { cle: 'champion-sud', nom: 'Champion du Sud', groupe: 'Hommes du Sud hostiles', niveau: 5, traits: 'Endurci, Rusé', endurance: 20, puissance: 1, moral: D, valeur: 5, parade: '+2', armure: '3', attaques: [['Lance', 3, '4', '14', 'Perforation'], ['Hache à long manche', 2, '6', '18', 'Brise bouclier']], capacites: ['Peuple farouche'] },
  { cle: 'molosse-sauron', nom: 'Molosse de Sauron', groupe: 'Loups et Wargs', niveau: 5, traits: 'Impétueux, Malin', endurance: 20, puissance: 2, moral: H, valeur: 5, parade: '+1', armure: '2', attaques: [['Morsure', 3, '5', '14', 'Perforation'], ['Griffes', 3, '5', '14', 'Étreinte']], capacites: ['Abomination', 'Blessure mortelle', 'Résistance abominable'] },
  { cle: 'loup-sauvage', nom: 'Loup sauvage', groupe: 'Loups et Wargs', niveau: 3, traits: 'Sinistre, Vue perçante', endurance: 12, puissance: 1, moral: H, valeur: 3, parade: '—', armure: '1', attaques: [['Morsure', 3, '3', '14', 'Perforation']], capacites: ['Peur du feu', 'Vitesse du serpent'] },
  { cle: 'chef-meute', nom: 'Chef de Meute', groupe: 'Loups et Wargs', niveau: 4, traits: 'Malveillant, Rapide', endurance: 16, puissance: 1, moral: H, valeur: 4, parade: '—', armure: '1', attaques: [['Morsure', 3, '4', '14', 'Perforation'], ['Griffes', 2, '4', '14', 'Étreinte']], capacites: ['Cri de triomphe (Wargs)', 'Peur du feu', 'Vitesse du serpent'] },
  { cle: 'cendre', nom: 'Cendre', groupe: 'Loups et Wargs', niveau: 4, traits: 'Malin, Rapide', endurance: 20, puissance: 1, moral: H, valeur: 4, parade: '+2', armure: '1', attaques: [['Morsure', 3, '4', '14', 'Perforation'], ['Griffes', 2, '5', '14', '']], capacites: ['Assaut brutal', 'Peur du feu', 'Vitesse du serpent'] },
  { cle: 'etre-galgals', nom: 'Être des Galgals', groupe: 'Esprits', niveau: 6, traits: 'Malin, Vengeur', endurance: 24, puissance: 1, moral: H, valeur: 6, parade: '—', armure: '3', attaques: [['Épée antique', 3, '5', '16', 'Perforation'], ['Toucher glacial', 2, '6', '12', 'Étreinte']], capacites: ['Aversion pour le soleil', 'Épouvantables sortilèges', 'Habitant des ténèbres'] },
  { cle: 'roi-esprits', nom: 'Le Roi des Esprits', groupe: 'Esprits', niveau: 9, traits: 'Impétueux, Malin, Vengeur', endurance: 45, puissance: 2, moral: H, valeur: 9, parade: '—', armure: '4', attaques: [['Épée antique', 3, '5', '18', 'Perforation'], ['Toucher glacial', 3, '6', '12', 'Brise bouclier']], capacites: ['Aversion pour le soleil', 'Épouvantables sortilèges', 'Habitant des ténèbres', 'Plus noir que les ténèbres'] },
  { cle: 'spectre-dechu', nom: 'Spectre déchu', groupe: 'Spectres', niveau: 4, traits: 'Circonspect, Rapide', endurance: 16, puissance: 1, moral: H, valeur: 4, parade: '+1', armure: '2', attaques: [['Épée rouillée', 3, '4', '16', ''], ['Lance cruelle', 2, '4', '14', 'Perforation']], capacites: ['Habitant des ténèbres', 'Peur du feu'] },
  { cle: 'spectre-elwen', nom: 'Spectre déchu (Dame Elwen)', groupe: 'Spectres', niveau: 5, traits: 'Âme en peine, Terrifiante', endurance: 24, puissance: 2, moral: H, valeur: 5, parade: '+2', armure: '2', attaques: [['Épée rouillée', 3, '4', '16', ''], ['Lance cruelle', 2, '4', '14', 'Perforation']], capacites: ['Abomination', 'Habitant des ténèbres', 'Immortelle', 'Impassible', 'Peur du feu'] },
  { cle: 'habitant-marais', nom: 'Habitant des marais', groupe: 'Habitants des marais', niveau: 3, traits: 'Furtif, Impétueux', endurance: 12, puissance: 1, moral: H, valeur: 3, parade: '—', armure: '1', attaques: [['Morsure', 3, '3', '14', 'Perforation'], ['Griffes', 2, '3', '14', 'Étreinte']], capacites: ['Aversion pour le soleil', 'Peur du feu'] },
  { cle: 'chef-grand-orque', nom: 'Chef Grand Orque', groupe: 'Orques', niveau: 7, traits: 'Audacieux, Malin', endurance: 48, puissance: 2, moral: H, valeur: 7, parade: '+3', armure: '4', attaques: [['Cimeterre lourd', 3, '5', '18', 'Brise bouclier'], ['Lance à pointe large', 3, '5', '16', 'Perforation']], capacites: ['Cri de triomphe (Orques)', 'Force effroyable', 'Vitesse du serpent'] },
  { cle: 'garde-corps-grand-orque', nom: 'Garde du corps du Grand Orque', groupe: 'Orques', niveau: 6, traits: 'Circonspect, Impétueux', endurance: 24, puissance: 2, moral: H, valeur: 6, parade: '+2', armure: '3', attaques: [['Hache orque', 3, '5', '18', 'Brise bouclier'], ['Lance à pointe large', 3, '5', '16', 'Perforation']], capacites: ['Résistance abominable'] },
  { cle: 'archer-gobelin', nom: 'Archer gobelin', groupe: 'Orques', niveau: 2, traits: 'Malin, Vue perçante', endurance: 8, puissance: 1, moral: H, valeur: 2, parade: '—', armure: '1', attaques: [['Arc de corne', 3, '3', '14', 'Perforation'], ['Couteau à dents', 2, '2', '14', '']], capacites: ['Lâcheté', 'Poison orque'] },
  { cle: 'chef-orque', nom: 'Chef Orque', groupe: 'Orques', niveau: 5, traits: 'Cruel, Endurci', endurance: 20, puissance: 1, moral: H, valeur: 5, parade: '+3', armure: '3', attaques: [['Cimeterre', 3, '3', '16', ''], ['Lance', 3, '3', '14', 'Perforation']], capacites: ['Cri de triomphe (Orques)', 'Grand bond', 'Vitesse du serpent'] },
  { cle: 'garde-orque', nom: 'Garde orque', groupe: 'Orques', niveau: 4, traits: 'Fort, Vigilant', endurance: 16, puissance: 1, moral: H, valeur: 4, parade: '+2', armure: '3', attaques: [['Cimeterre', 3, '3', '16', ''], ['Lance', 3, '3', '14', 'Perforation']], capacites: [] },
  { cle: 'soldat-orque', nom: 'Soldat Orque', groupe: 'Orques', niveau: 3, traits: 'Rebelle, Vengeur', endurance: 12, puissance: 1, moral: H, valeur: 3, parade: '+1', armure: '2', attaques: [['Cimeterre', 3, '3', '16', ''], ['Lance', 3, '3', '14', 'Perforation']], capacites: ['Lâcheté'] },
  { cle: 'burzgul', nom: 'Búrzgul', groupe: 'Orques', niveau: 5, traits: 'Cruel, Vue perçante', endurance: 22, puissance: 1, moral: H, valeur: 5, parade: '+3', armure: '3', attaques: [['Cimeterre', 3, '3', '16', 'Brise bouclier'], ['Lance', 2, '3', '14', 'Perforation']], capacites: ['Cri de triomphe (Orques)', 'Poison orque', 'Vitesse du serpent'] },
  { cle: 'grand-troll-cavernes', nom: 'Grand Troll des Cavernes', groupe: 'Trolls', niveau: 10, traits: 'Bestial, Malicieux', endurance: 80, puissance: 2, moral: H, valeur: 10, parade: '—', armure: '3', attaques: [['Écrasement', 3, '6', '12', 'Étreinte'], ['Morsure', 2, '6', '14', 'Perforation']], capacites: ['Cuir robuste', 'Effroi'] },
  { cle: 'troll-cavernes-sournois', nom: 'Troll des Cavernes Sournois', groupe: 'Trolls', niveau: 6, traits: 'Circonspect, Furtif', endurance: 50, puissance: 2, moral: H, valeur: 6, parade: '—', armure: '3', attaques: [['Massue', 3, '6', '16', 'Brise bouclier'], ['Morsure', 2, '6', '14', 'Perforation']], capacites: ['Cuir robuste', 'Habitant des ténèbres', 'Peur du feu'] },
  { cle: 'voleur-troll-pierre', nom: 'Voleur Troll de Pierre', groupe: 'Trolls', niveau: 8, traits: 'Affamé, Irascible', endurance: 60, puissance: 2, moral: H, valeur: 8, parade: '—', armure: '3', attaques: [['Massue', 3, '6', '16', 'Brise bouclier'], ['Écrasement', 2, '6', '12', 'Étreinte']], capacites: ['Aversion (Nains)', 'Force effroyable'] },
  { cle: 'chef-troll-pierre', nom: 'Chef Troll de Pierre', groupe: 'Trolls', niveau: 9, traits: 'Cruel, Méfiant', endurance: 70, puissance: 2, moral: H, valeur: 9, parade: '—', armure: '3', attaques: [['Massue', 3, '6', '16', 'Brise bouclier'], ['Écrasement', 2, '6', '12', 'Étreinte']], capacites: ['Aversion (Nains)', 'Cri de triomphe (Trolls)', 'Force effroyable'] },
];

// Groupes (dossiers) : « Hommes malfaisants » regroupe les deux types d'hommes ; les autres sont au premier niveau du dossier du livre.
const PARENT_GROUPE: Record<string, string> = { 'Bandits': 'Hommes malfaisants', 'Hommes du Sud hostiles': 'Hommes malfaisants' };
const slug = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); // identifiant lisible
export const DOSSIER_RACINE = 'livre-adversaires'; // dossier de tête

// Texte des capacités d'une entrée (une par ligne : « Nom : effet »).
export function texteCapacites(e: Pick<Entree, 'capacites' | 'moral'>): string {
  const m = e.moral === 'haine' ? 'Haine' : 'Détermination';
  return e.capacites.map((c) => {
    const [nom, esp] = c in CAPACITES ? [c, 'autres'] : [c.replace(/\s*\(.*\)$/, ''), /\((.*)\)$/.exec(c)?.[1] ?? 'autres']; // « Aversion (Nains) » est un nom ; « Cri de triomphe (Orques) » précise l'espèce
    return `${nom} : ${(CAPACITES[nom] ?? '').replace(/\{M\}/g, m).replace('{E}', esp)}`;
  }).join('\n');
}

// Une entrée → une fiche (identifiant fixe « livre-… »).
export function ficheDuCatalogue(e: Entree, maintenant: number): FicheAdversaire {
  const f = ficheAdvVierge(`livre-${e.cle}`, e.nom, maintenant);
  f.famille = e.groupe; f.niveau = e.niveau; f.traits = e.traits; f.endurance = e.endurance; f.enduranceActuelle = e.endurance; f.puissance = e.puissance;
  f.moral = e.moral; f.moralMax = e.valeur; f.moralActuel = e.valeur; f.parade = e.parade; f.armure = e.armure;
  f.attaques = f.attaques.map((_, i): Attaque => { const a = e.attaques[i]; return a ? { arme: a[0], niveau: a[1], degats: a[2], blessure: a[3], note: a[4] } : { arme: '', niveau: 0, degats: '', blessure: '', note: '' }; });
  f.capacites = texteCapacites(e); f.notes = 'Adversaire du livre de règles (profil chiffré ; capacités résumées).';
  f.dossier = `livre-${slug(e.groupe)}`; // son dossier
  return f;
}

// Ajoute le catalogue à une bibliothèque : dossiers et fiches absents seulement (jamais d'écrasement ni de doublon).
export function ajouterCatalogue(b: BibliothequeAdv, maintenant: number): BibliothequeAdv {
  const dossiers: DossierPj[] = [...b.dossiers]; const aDossier = (id: string): boolean => dossiers.some((d) => d.id === id);
  if (!aDossier(DOSSIER_RACINE)) dossiers.push({ id: DOSSIER_RACINE, nom: 'Adversaires du livre', parent: null });
  const groupes = [...new Set(ENTREES.map((e) => e.groupe))];
  for (const g of groupes) { // un dossier par groupe (les hommes sous « Hommes malfaisants »)
    const parent = PARENT_GROUPE[g]; let pid = DOSSIER_RACINE;
    if (parent !== undefined) { pid = `livre-${slug(parent)}`; if (!aDossier(pid)) dossiers.push({ id: pid, nom: parent, parent: DOSSIER_RACINE }); }
    if (!aDossier(`livre-${slug(g)}`)) dossiers.push({ id: `livre-${slug(g)}`, nom: g, parent: pid });
  }
  const ids = new Set(b.fiches.map((f) => f.id)); const nouvelles = ENTREES.filter((e) => !ids.has(`livre-${e.cle}`)).map((e) => ficheDuCatalogue(e, maintenant));
  return { dossiers, fiches: [...b.fiches, ...nouvelles].slice(0, MAX_ADVERSAIRES) };
}
