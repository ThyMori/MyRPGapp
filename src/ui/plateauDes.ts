// Plateau de dés (bas gauche de la table, façon Fantasy Grounds) : un dé touché = un jet tout de suite, boîte « Modificateur », et journal des jets.
import { ajouterJet, bornerModif, nettoyerJournal, type Jet } from '../table/journal'; // règles pures
import { FACES_DE, LIBELLE_DE, type TypeDe } from '../table/des'; // dés
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { byId } from './dom'; // éléments
import { brancherJets, lancerRapide } from './lanceurDes'; // lanceur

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
  afficherModif(); afficherJournal(); // état de départ
}
