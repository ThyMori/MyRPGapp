// Plateau de dés (bas gauche de la table, façon Fantasy Grounds) : un dé touché = un jet tout de suite, boîte « Modificateur », et journal des jets.
import { ajouterJet, bornerModif, nettoyerJournal, type Jet } from '../table/journal'; // règles pures
import { FACES_DE, LIBELLE_DE, type TypeDe } from '../table/des'; // dés
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { byId } from './dom'; // éléments
import { brancherJets, lancerChoix, lancerRapide } from './lanceurDes'; // lanceur
import { NB_RACCOURCIS, lireJetPret, nettoyerRaccourcis } from '../table/raccourcis'; // jets prêts
import { showToast } from './toast'; // messages

const DES_PLATEAU: readonly TypeDe[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']; // dés du plateau
let modif = 0; // modificateur du prochain jet
let journal: Jet[] = []; // jets gardés

// Affiche le modificateur.
function afficherModif(): void {
  const v = byId('tb-modif-val'); // boîte
  v.textContent = String(modif); // valeur
  v.dataset.signe = modif > 0 ? 'plus' : modif < 0 ? 'moins' : ''; // couleur
}

// Redessine le journal (textContent seulement) et descend au dernier jet.
function afficherJournal(): void {
  const corps = byId('tb-journal-corps'); // zone
  corps.replaceChildren(...journal.map((j) => {
    const l = document.createElement('p'); l.className = 'tb-jet'; // une ligne par jet
    const nom = document.createElement('span'); nom.className = 'tb-jet-nom'; nom.textContent = j.texte; // « 2d6 + 3 »
    const tot = document.createElement('span'); tot.className = 'tb-jet-total'; tot.textContent = String(j.total); // total
    l.append(nom, tot);
    if (j.detail) { const d = document.createElement('span'); d.className = 'tb-jet-detail'; d.textContent = j.detail; l.append(d); } // détail
    return l;
  }));
  if (journal.length === 0) { const p = document.createElement('p'); p.className = 'tb-jet-vide'; p.textContent = 'Touche un dé du plateau pour lancer.'; corps.append(p); } // indice
  corps.scrollTop = corps.scrollHeight; // dernier jet visible
}

let raccourcis: string[] = []; // jets prêts, un par case (vide = '')

// Redessine la barre de raccourcis (numéros 1 à 8, comme les touches du clavier).
function afficherRaccourcis(): void {
  const barre = byId('tb-raccourcis'); // barre
  barre.replaceChildren(...raccourcis.map((t, i) => {
    const case_ = document.createElement('div'); case_.className = 'tb-rac'; // une case
    const num = document.createElement('span'); num.className = 'tb-rac-num'; num.textContent = String(i + 1); // numéro
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tb-rac-bouton'; // bouton
    b.textContent = t || '+'; // jet ou « + »
    b.title = t ? `Lancer ${t} (touche ${i + 1}) ; clic droit : changer` : 'Ajouter un jet prêt (ex. d20 + 3)'; // aide
    b.addEventListener('click', () => { if (t) lancerRaccourci(i); else changerRaccourci(i); }); // lance ou crée
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); changerRaccourci(i); }); // clic droit : change
    case_.append(num, b);
    return case_;
  }));
}

// Lance le jet de la case i.
function lancerRaccourci(i: number): void {
  const j = lireJetPret(raccourcis[i] ?? ''); // jet prêt
  if (j) lancerChoix(j.choix, j.modif); // lance
}

// Demande un nouveau jet pour la case i (vide : efface).
function changerRaccourci(i: number): void {
  const saisie = window.prompt('Jet prêt (ex. d20 + 3, 2d6 + d8 − 1). Vide : efface la case.', raccourcis[i] ?? ''); // dialogue natif
  if (saisie === null) return; // annulé
  if (saisie.trim() === '') raccourcis[i] = ''; // efface
  else {
    const j = lireJetPret(saisie); // lu
    if (!j) { showToast('Jet illisible : écris par exemple « d20 + 3 » ou « 2d6 ».', 'error'); return; } // refus
    raccourcis[i] = j.texte; // normalisé
  }
  saveJson('table.raccourcis', raccourcis); // gardé
  afficherRaccourcis(); // redessine
}

// Branche le plateau et le journal.
export function initPlateauDes(): void {
  journal = nettoyerJournal(loadJson('table.journal')); // jets gardés
  const rangee = byId('tb-plateau-des'); // dés
  for (const t of DES_PLATEAU) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tb-plateau-de'; b.dataset.faces = String(FACES_DE[t]); // un dé
    b.textContent = String(FACES_DE[t]); // « 20 »
    b.setAttribute('aria-label', `Lancer un ${LIBELLE_DE[t]}`); b.title = `Lancer un ${LIBELLE_DE[t]}`; // aide
    b.addEventListener('click', () => lancerRapide(t)); // jet tout de suite
    rangee.append(b);
  }
  byId('tb-modif-plus').addEventListener('click', () => { modif = bornerModif(modif + 1); afficherModif(); }); // +1
  byId('tb-modif-moins').addEventListener('click', () => { modif = bornerModif(modif - 1); afficherModif(); }); // −1
  byId('tb-modif-val').addEventListener('click', () => { modif = 0; afficherModif(); }); // un toucher remet à zéro
  const titre = byId('tb-journal-titre'); // en-tête repliable
  titre.addEventListener('click', () => { const ferme = byId('tb-journal').classList.toggle('tb-journal-ferme'); titre.setAttribute('aria-expanded', String(!ferme)); }); // plie / déplie
  brancherJets(() => { const m = modif; modif = 0; afficherModif(); return m; }, (j) => { journal = ajouterJet(journal, j); saveJson('table.journal', journal); afficherJournal(); }); // le jet lit le modificateur (remis à zéro) et se note
  raccourcis = nettoyerRaccourcis(loadJson('table.raccourcis')); // jets prêts
  afficherRaccourcis(); // barre du bas
  document.addEventListener('keydown', (e) => { // touches 1 à 8 : lancent la case
    const n = Number(e.key); // chiffre ?
    const cible = e.target as HTMLElement | null; // où l'on tape
    if (!Number.isInteger(n) || n < 1 || n > NB_RACCOURCIS || e.ctrlKey || e.metaKey || e.altKey) return; // pas un raccourci
    if (cible?.closest('input, textarea, select, [contenteditable], dialog[open]') || byId('screen-table').hidden) return; // on écrit, ou la table n'est pas là
    if (raccourcis[n - 1]) { e.preventDefault(); lancerRaccourci(n - 1); } // lance
  });
  afficherModif(); afficherJournal(); // état de départ
}
