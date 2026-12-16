// Rappels de règles (courts, reformulés) pour les libellés de la fiche : compétences, attributs, valeurs dérivées.
import { normaliser } from './anneauChoix'; // comparaison sans accents

export const AIDE_COMPETENCE: Record<string, string> = {
  presence: 'Inspirer le respect et faire bonne impression : émerveiller, impressionner ou intimider. Aide la première impression.',
  athletisme: 'Efforts physiques : courir, sauter, grimper, nager. Un échec peut blesser selon les circonstances.',
  vigilance: 'Réflexes et attention passive : remarquer l’inattendu ou l’inhabituel. Compétence du Guetteur.',
  chasse: 'Traquer, suivre une piste, identifier une proie à ses traces, poser des pièges, dresser chiens et rapaces.',
  chant: 'Réciter des poèmes, chanter, jouer d’un instrument, apprendre ou composer des œuvres.',
  artisanat: 'Fabriquer ou réparer à la main : une roue de charrette, un radeau, allumer un feu par grand vent.',
  inspiration: 'Motiver les autres par l’exemple, le charisme ou les convictions, surtout une foule. Pas par les mots (voir Persuasion).',
  voyage: 'Estimer une distance, lire une carte, juger si des inconnus sur la route sont sûrs. Compétence du Guide.',
  intuition: 'Voir au-delà des apparences, deviner croyances et pensées cachées. Ne révèle pas les mensonges.',
  soins: 'Soulager, soigner blessés et malades : réduire une fracture, choisir herbes et baumes, bien diagnostiquer.',
  courtoisie: 'Bonnes manières et convenances des Peuples Libres : dire la formule juste, accueillir ou être accueilli.',
  art_guerre: 'Se repérer sur un champ de bataille, profiter du nombre, mener une troupe et garder l’ordre.',
  persuasion: 'Convaincre par le raisonnement et les mots un petit auditoire. Plus long, mais l’effet dure.',
  discretion: 'Agir sans se faire remarquer : se cacher, se déplacer en silence, suivre quelqu’un.',
  inspection: 'Examiner attentivement une petite zone : portes cachées, inscriptions, traces, un livre. Active, contrairement à la Vigilance.',
  exploration: 'S’orienter en terrain inconnu, affronter les intempéries, tracer un chemin, choisir le camp. Compétence de l’Éclaireur.',
  enigmes: 'Déduire, relier des indices, déchiffrer une énigme, répondre sans révéler tout ce qu’on sait.',
  connaissances: 'Érudition : savoirs, légendes, terres lointaines, généalogies. Tout ce qui demande un savoir.',
  arcs: 'Compétence de combat : toutes les armes de tir de la catégorie. Attaque contre le SR de Corps. Jamais favorite.',
  epees: 'Compétence de combat : épées et armes assimilées. Attaque contre le SR de Corps. Jamais favorite.',
  haches: 'Compétence de combat : haches et armes assimilées. Attaque contre le SR de Corps. Jamais favorite.',
  lances: 'Compétence de combat : lances et armes assimilées. Attaque contre le SR de Corps. Jamais favorite.',
};

export const AIDE_ATTRIBUT: Record<string, string> = {
  corps: 'Force, vigueur et agilité. Sert aux compétences de Corps, aux attaques et à l’Endurance (Endurance = Corps + base).',
  coeur: 'Courage, volonté et émotions. Sert aux compétences de Cœur et à l’Espoir (Espoir = Cœur + base).',
  esprit: 'Raisonnement, ruse et perception. Sert aux compétences d’Esprit et à la Parade (Parade = Esprit + base).',
};

// Autres libellés, indexés par leur texte (sans accents ni casse).
const AUTRES: Record<string, string> = {
  sr: 'Seuil de Réussite : le total des dés doit l’atteindre. Il vaut 20 moins la valeur de l’attribut.',
  valeur: 'Valeur de l’attribut : plus elle est haute, plus le SR est bas.',
  endurance: 'Endurance maximale : résistance aux blessures et à la fatigue du combat. À zéro, tu es hors de combat.',
  espoir: 'Espoir maximal : réserve à dépenser pour t’aider (Espoir = Cœur + base de culture).',
  parade: 'Parade : seuil que doit atteindre un adversaire pour te toucher (Esprit plus une base de culture).',
  'endurance actuelle': 'Endurance restante. Si elle tombe à ta Charge ou moins, tu es Épuisé.',
  'espoir actuel': 'Espoir restant. Si l’Ombre l’égale ou le dépasse, tu es Mélancolique.',
  charge: 'Poids de ce que tu portes (plus la Fatigue). Quand ton Endurance tombe à la Charge ou moins, tu es Épuisé.',
  fatigue: 'Fatigue accumulée (voyage, efforts) : s’ajoute à la Charge.',
  ombre: 'Corruption accumulée. Quand l’Ombre égale ou dépasse ton Espoir actuel, tu es Mélancolique.',
  sequelles: 'Séquelles : marques durables laissées par l’Ombre.',
  vaillance: 'Vaillance : valeur de courage du Héros (jusqu’à 6), liée à ses Récompenses.',
  sagesse: 'Sagesse : valeur de jugement du Héros (jusqu’à 6), liée à ses Vertus.',
  'points d aventure': 'Points d’Aventure : gagnés en jouant ; servent notamment à augmenter les compétences de combat.',
  'points de progression': 'Points de Progression : servent à augmenter les compétences communes.',
  'points de communaute': 'Points de Communauté : réserve commune de la Compagnie, dépensée aux phases de Communauté.',
  epuise: 'Épuisé : Endurance au niveau de la Charge ou moins. Les dés de Maîtrise qui montrent 1, 2 ou 3 comptent pour 0.',
  melancolique: 'Mélancolique : Ombre au niveau de l’Espoir actuel ou plus. Un Œil de Sauron sur le dé du Destin fait échouer l’action.',
  blesse: 'Blessé : tu risques de t’évanouir en combat et tu récupères l’Endurance plus lentement.',
};
export const aideLibelle = (lib: string): string => AUTRES[normaliser(lib).replace(/['’]/g, ' ')] ?? ''; // rappel d'un libellé (vide si inconnu)
