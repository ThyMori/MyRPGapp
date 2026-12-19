// Listes à choix de l'en-tête de la fiche de L'Anneau Unique : nom + petit rappel de règle (reformulé, court).
import { CULTURES, ENNEMIS, GARANTS, VOCATIONS, nomCompetence } from './anneauDonnees'; // données de règles
import { accorder, masculinNormalise, type Genre } from './genre'; // accord au féminin

export interface Choix { nom: string; aide: string } // un choix proposé : nom écrit sur la fiche + rappel de règle
export type ChampChoix = 'culture' | 'avantage' | 'vocation' | 'niveauVie' | 'voieOmbre' | 'particularites' | 'defauts' | 'garant'; // champs à choix

// Normalise un texte pour comparer (minuscules, sans accents ni apostrophes typographiques).
// Un nom au féminin (Érudite) est ramené au masculin (érudit) : on compare toujours les deux genres de la même façon.
export const normaliser = (t: string): string => masculinNormalise(t);

// Nom sans précision entre parenthèses : « Connaissance des ennemis (Orques) » → « Connaissance des ennemis ».
export const racine = (t: string): string => t.replace(/\s*\([^)]*\)\s*$/, '');

// Particularités qui demandent une précision (le nom devient « Nom (précision) »), avec les précisions proposées.
export const PRECISIONS: Record<string, { question: string; choix: string[] }> = {
  'connaissance des ennemis': { question: 'Quelle sorte d’ennemi ?', choix: ENNEMIS },
};
export const precisionsDe = (nom: string): { question: string; choix: string[] } | undefined => PRECISIONS[normaliser(racine(nom))]; // précisions d'une particularité

// Cherche le choix qui correspond à une valeur écrite (nom exact, accents et casse ignorés).
export const trouverChoix = (liste: Choix[], valeur: string): Choix | undefined => { const v = normaliser(racine(valeur)); return v === '' ? undefined : liste.find((c) => normaliser(c.nom) === v); };

// Découpe un champ à choix multiples (« Beau, Fier ») en éléments propres.
export const elements = (valeur: string): string[] => valeur.split(',').map((s) => s.trim()).filter((s) => s !== '');

// Ajoute ou retire un nom dans un champ à choix multiples, sans toucher aux saisies libres déjà présentes.
export const basculer = (valeur: string, nom: string): string => {
  const els = elements(valeur); const n = normaliser(racine(nom)); // éléments actuels
  const reste = els.filter((e) => normaliser(racine(e)) !== n); // sans le nom (précision ignorée)
  return reste.length < els.length ? reste.join(', ') : [...els, nom].join(', '); // retiré s'il y était, ajouté sinon
};

// Rappel affiché au survol : pour un champ multiple, un rappel par élément reconnu.
export const aideDe = (liste: Choix[], valeur: string, multiple: boolean): string => {
  if (!multiple) return trouverChoix(liste, valeur)?.aide ?? ''; // une seule valeur
  return elements(valeur).map((e) => { const c = trouverChoix(liste, e); return c ? `${c.nom} : ${c.aide}` : ''; }).filter((s) => s !== '').join('\n'); // un par élément
};

const NIVEAUX: Choix[] = [ // niveaux de vie (trésor de départ)
  { nom: 'Pauvre', aide: 'Trésor de départ : 0. Peu de biens.' },
  { nom: 'Modeste', aide: 'Trésor de départ : 0, 1 objet utile.' },
  { nom: 'Courant', aide: 'Trésor de départ : 30, 2 objets utiles.' },
  { nom: 'Prospère', aide: 'Trésor de départ : 90, 3 objets utiles.' },
  { nom: 'Riche', aide: 'Trésor de départ : 180.' },
  { nom: 'Très riche', aide: 'Trésor de départ : 300 ou plus.' },
];

const VOIES: Choix[] = [ // voies de l'Ombre
  { nom: 'Attrait du pouvoir', aide: 'Vocation Capitaine. Dérive vers la domination et l’orgueil.' },
  { nom: 'Malédiction de vengeance', aide: 'Vocation Champion. Dérive vers la rancune et la violence.' },
  { nom: 'Mal du dragon', aide: 'Vocation Chasseur de Trésors. Dérive vers la cupidité.' },
  { nom: 'Attrait des secrets', aide: 'Vocation Érudit. Dérive vers le mépris et le goût du secret.' },
  { nom: 'Folie itinérante', aide: 'Vocation Messager. Dérive vers l’indifférence et la fuite.' },
  { nom: 'Voie du désespoir', aide: 'Vocation Protecteur. Dérive vers l’inquiétude et le remords.' },
];

// Défauts par voie de l'Ombre (un test d'une compétence touchée par un Défaut est défavorisé).
const DEFAUTS_PAR_VOIE: Record<string, Choix[]> = {
  'Attrait du pouvoir': [
    { nom: 'Amer', aide: 'Aigri et en colère contre ceux que tu diriges.' },
    { nom: 'Arrogant', aide: 'Tu soulignes ton importance et rabaisses tes compagnons.' },
    { nom: 'Présomptueux', aide: 'Tu ne vois plus tes limites et fonces malgré les conséquences.' },
    { nom: 'Tyrannique', aide: 'Tu places tes désirs au-dessus de tout, toute opposition est trahison.' },
  ],
  'Malédiction de vengeance': [
    { nom: 'Rancunier', aide: 'Tu réponds aux torts, vrais ou imaginaires, avec brusquerie.' },
    { nom: 'Brutal', aide: 'Tu réagis violemment aux provocations.' },
    { nom: 'Cruel', aide: 'Tu infliges de la souffrance sans t’en soucier.' },
    { nom: 'Meurtrier', aide: 'Tu vois le meurtre comme un moyen naturel d’arriver à tes fins.' },
  ],
  'Mal du dragon': [
    { nom: 'Avide', aide: 'Besoin irrationnel d’accumuler or et objets précieux.' },
    { nom: 'Suspicieux', aide: 'Tu crois que même les bons conseils cachent des intentions douteuses.' },
    { nom: 'Malhonnête', aide: 'Tu trompes sans honte quand cela sert tes besoins.' },
    { nom: 'Voleur', aide: 'Tu prends ce que tu désires.' },
  ],
  'Attrait des secrets': [
    { nom: 'Hautain', aide: 'Tu refuses conseils et aide de tes pairs.' },
    { nom: 'Méprisant', aide: 'Tu traites les propositions des autres avec dédain et moquerie.' },
    { nom: 'Calculateur', aide: 'Tu gardes pour toi pensées et intentions et ne suis que ton jugement.' },
    { nom: 'Fourbe', aide: 'On ne peut croire tes paroles, tu trahis pour ton avantage.' },
  ],
  'Folie itinérante': [
    { nom: 'Fainéant', aide: 'Il faut beaucoup pour te pousser à l’action.' },
    { nom: 'Distrait', aide: 'Rêveur, tu oublies même l’important.' },
    { nom: 'Indifférent', aide: 'Tu as perdu le contact avec le monde, plus de compassion.' },
    { nom: 'Poltron', aide: 'Tu ne penses qu’à ta sécurité et fuis la menace.' },
  ],
  'Voie du désespoir': [
    { nom: 'Troublé', aide: 'L’inquiétude brouille ta lecture des situations et tes conseils.' },
    { nom: 'Hésitant', aide: 'Tu n’arrives plus à faire des choix simples et efficaces.' },
    { nom: 'Honteux', aide: 'Rongé par le remords, tu refuses toute action audacieuse.' },
    { nom: 'Craintif', aide: 'Tu n’oses plus rien qui puisse mettre quelqu’un en danger.' },
  ],
};
export const TOUS_DEFAUTS: Choix[] = Object.values(DEFAUTS_PAR_VOIE).flat(); // les 24 Défauts

// Particularités : celles des cultures puis celles des vocations.
const PART_CULTURE: Choix[] = []; // uniques, avec les cultures qui les proposent
for (const c of CULTURES) for (const p of c.particularites) {
  const deja = PART_CULTURE.find((x) => x.nom === p); // déjà vue
  if (deja) deja.aide += `, ${c.nom}`; else PART_CULTURE.push({ nom: p, aide: `Trait de caractère. Culture : ${c.nom}` });
}
const PART_VOCATION: Choix[] = VOCATIONS.map((v) => ({ nom: v.particularite, aide: `Particularité de la vocation ${v.nom}.${v.ennemi ? ' À préciser : la sorte d’ennemi (Araignées, Hommes Malfaisants, Morts-Vivants, Orques, Trolls, Wargs).' : ''}` })); // une par vocation
const ARPENTEUR: Choix = { nom: 'Arpenteur', aide: 'Mode Arpenteur (Héros solitaire) : particularité en plus. En voyage, tu es considéré comme Inspiré pour tous tes jets de compétence.' };
export const PARTICULARITES: Choix[] = [...PART_CULTURE, ...PART_VOCATION, ARPENTEUR].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

// Liste des choix d'un champ ; le champ Défauts dépend de la voie de l'Ombre écrite (sinon tous les Défauts).
// Les noms sont accordés au genre du personnage (genre 'f' : Érudite, Fière…) ; les rappels de règle ne changent pas.
export function choixDe(champ: ChampChoix, voieOmbre = '', genre: Genre = 'm'): Choix[] {
  const liste = choixMasculins(champ, voieOmbre); // listes de règles, au masculin
  return genre === 'm' ? liste : liste.map((c) => ({ ...c, nom: accorder(c.nom, genre) })); // noms accordés
}
function choixMasculins(champ: ChampChoix, voieOmbre: string): Choix[] {
  switch (champ) {
    case 'culture': return CULTURES.map((c) => ({ nom: c.nom, aide: `${c.avantage} : ${c.resume} Niveau de vie ${c.niveauVie}. Compétences favorites au choix : ${c.favorites.map(nomCompetence).join(' ou ')}.` }));
    case 'avantage': return CULTURES.flatMap((c) => [{ nom: c.avantage, aide: `${c.resume} (${c.nom})` }, ...(c.trait ? [{ nom: c.trait.nom, aide: `${c.trait.resume} (${c.nom})` }] : [])]); // avantages puis traits propres à une culture
    case 'vocation': return VOCATIONS.map((v) => ({ nom: v.nom, aide: `Favorites : ${v.favorites.map(nomCompetence).join(', ')}. Particularité : ${v.particularite}. Voie de l’Ombre : ${v.voie}.` }));
    case 'garant': return GARANTS.map((g) => ({ nom: g.nom, aide: `Bonus de Communauté : ${g.communaute}. Vocations favorites : ${g.vocations}.` }));
    case 'niveauVie': return NIVEAUX;
    case 'voieOmbre': return VOIES;
    case 'particularites': return PARTICULARITES;
    case 'defauts': return trouverChoix(VOIES, voieOmbre) ? DEFAUTS_PAR_VOIE[trouverChoix(VOIES, voieOmbre)!.nom]! : TOUS_DEFAUTS;
  }
}
