// Écran « Oracles » : tous les oracles rangés par thème, avec recherche. On ouvre un oracle, on le lance (dés de l'application
// ou dés réels, selon le mode du menu ⚙), et le résultat peut être ajouté au carnet Lonelog.
import { captureOuiNon, captureTable } from '../lonelog/capture'; // lignes proposées au carnet
import { DE_DEPART, PROBABILITES, chercher, entreeDe, lireEntrees, parThemes, resoudreOuiNon, sanitizeOraclesPerso, tailleDe, type Oracle } from '../oracles/oracles'; // oracles
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { obtenirDe } from '../ui/d100'; // dé lancé par l'app ou tapé
import { byId } from '../ui/dom'; // éléments
import { openDialog } from '../ui/dialogs'; // fenêtres
import { onScreenShown, showScreen } from '../ui/nav'; // navigation
import { diceMode } from '../ui/prefs'; // mode des dés
import { showToast } from '../ui/toast'; // messages
import { proposerCapture } from './lonelog'; // propose d'ajouter au carnet

let perso: Oracle[] = []; // oracles créés par l'utilisateur
let ouvert: Oracle | null = null; // oracle ouvert (null = la liste)
let question = ''; // question tapée pour le Oui/Non
let probaId: string = 'incertain'; // probabilité choisie
let resultat: { titre: string; detail: string } | null = null; // dernier tirage de l'oracle ouvert
let supprimerArme = false; // un premier appui sur « Supprimer » a eu lieu

// Tous les oracles (départ puis les siens), pour la boîte de choses et la table.
export function oraclesListe(): Oracle[] {
  return tous(); // catalogue complet
}

// Ouvre l'oracle d'identifiant `id` (l'appelant affiche ensuite l'écran). Rend faux s'il n'existe plus.
export function oracleOuvrir(id: string): boolean {
  const o = tous().find((x) => x.id === id); // l'oracle
  if (!o) return false; // supprimé
  ouvert = o; // oracle courant
  resultat = null; // pas de tirage affiché
  supprimerArme = false; // pas de suppression en attente
  return true;
}

// Un oracle est-il ouvert ? (utilisé par le bouton Retour)
export function isOracleOpen(): boolean {
  return ouvert !== null; // état courant
}

// Ferme l'oracle et revient à la liste.
export function closeOracle(): void {
  ouvert = null; // plus d'oracle ouvert
  resultat = null; // plus de tirage affiché
  afficher(); // redessine
}

// Crée un élément avec du texte (toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, texte?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (texte !== undefined) e.textContent = texte; // texte sûr
  if (classe) e.className = classe; // classe CSS
  return e;
}

// Tous les oracles (départ puis les siens).
function tous(): Oracle[] {
  return [...DE_DEPART, ...perso]; // catalogue complet
}

// Libellé du dé d'un oracle (« d100 », « d12 »).
function libelleDe(o: Oracle): string {
  return `d${tailleDe(o)}`; // dé de l'oracle
}

// ───────────── Lancer ─────────────

// Lance l'oracle ouvert, affiche le résultat et propose de l'ajouter au carnet.
async function lancer(o: Oracle): Promise<void> {
  const taille = tailleDe(o); // faces du dé
  const de = await obtenirDe(`${o.nom}`, taille); // dé de l'app ou tapé
  if (de === null || ouvert !== o) return; // annulé, ou on a quitté l'oracle entre-temps
  if (o.type === 'oui-non') {
    const p = PROBABILITES.find((x) => x.id === probaId) ?? PROBABILITES[2]; // probabilité choisie
    const r = resoudreOuiNon(de, p.seuil); // réponse
    resultat = { titre: r.texte, detail: `d100 = ${de} · ${p.libelle} (Oui jusqu'à ${p.seuil})` }; // affichage
    proposerCapture(captureOuiNon(question, r.texte, de, p.libelle)); // propose le carnet
  } else {
    const e = entreeDe(o, de) ?? '?'; // entrée tirée
    resultat = { titre: e, detail: `${libelleDe(o)} = ${de}` }; // affichage
    proposerCapture(captureTable(o.nom.replace(/\s*\(.*\)$/, ''), taille, de, e)); // propose le carnet (nom sans la précision entre parenthèses)
  }
  dessinerDetail(); // montre le résultat
}

// ───────────── Détail ─────────────

// Dessine l'oracle ouvert.
function dessinerDetail(): void {
  const o = ouvert; // oracle ouvert
  if (!o) return; // rien à dessiner
  const corps = byId('or-corps'); // zone
  const haut = corps.scrollTop; // position avant
  corps.replaceChildren(); // vide
  byId('or-mode').textContent = diceMode() === 'app' ? "Dés lancés par l'application" : 'Dés réels : tu tapes le résultat'; // mode courant
  corps.append(el('h3', o.nom, 'or-titre'), el('p', `${o.theme} · ${libelleDe(o)}`, 'brp-aide'), el('p', o.description || '—'));

  if (o.type === 'oui-non') {
    const q = el('input', undefined, 'arch-search'); // question
    q.placeholder = 'Ta question (facultatif)'; // indice
    q.value = question; // valeur actuelle
    q.maxLength = 200; // limite
    q.setAttribute('aria-label', 'Ta question'); // nom pour les lecteurs d'écran
    q.addEventListener('input', () => { question = q.value; }); // mémorise
    const lab = el('label', undefined, 'll-champ'); // probabilité
    const sel = el('select'); // liste
    for (const p of PROBABILITES) sel.append(new Option(`${p.libelle} (${p.seuil} %)`, p.id)); // une option par probabilité
    sel.value = probaId; // choix actuel
    sel.addEventListener('change', () => { probaId = sel.value; }); // mémorise
    lab.append(el('span', 'Probabilité du Oui'), sel);
    corps.append(q, lab);
  }
  const b = el('button', diceMode() === 'app' ? `Lancer le ${libelleDe(o)}` : `J'ai lancé mon ${libelleDe(o)}…`, 'btn btn-primary or-lancer'); // bouton
  b.type = 'button'; // pas un envoi de formulaire
  b.addEventListener('click', () => void lancer(o)); // lance
  corps.append(b);

  if (resultat) {
    const r = el('div', undefined, 'or-resultat'); // carte du résultat
    r.setAttribute('role', 'status'); // annoncé aux lecteurs d'écran
    r.append(el('strong', resultat.titre, 'or-resultat-titre'), el('span', resultat.detail, 'or-resultat-detail'));
    corps.append(r);
  }

  if (o.type === 'table') {
    const det = el('details', undefined, 'or-table'); // table dépliable
    det.append(el('summary', `Voir la table (${o.entrees.length} entrées)`));
    const ol = el('ol'); // liste numérotée
    for (const e of o.entrees) ol.append(el('li', e)); // une entrée par ligne
    det.append(ol);
    corps.append(det);
  }

  if (o.perso) {
    const s = el('button', supprimerArme ? 'Confirmer la suppression ?' : 'Supprimer cet oracle', 'btn'); // suppression en deux appuis
    s.type = 'button'; // pas un envoi de formulaire
    s.addEventListener('click', () => {
      if (!supprimerArme) { supprimerArme = true; dessinerDetail(); return; } // premier appui : demande confirmation
      perso = perso.filter((x) => x.id !== o.id); // retire
      enregistrer(); // écrit
      supprimerArme = false; // remis à zéro
      closeOracle(); // retour à la liste
      showToast('Oracle supprimé.', 'ok'); // prévient
    });
    corps.append(s);
  }
  corps.scrollTop = haut; // même position après
}

// ───────────── Liste ─────────────

// Dessine la liste (classée par thème, filtrée par la recherche).
function dessinerListe(): void {
  const zone = byId('or-list'); // zone
  zone.replaceChildren(); // vide
  const trouves = chercher(tous(), byId<HTMLInputElement>('or-search').value); // oracles retenus
  if (!trouves.length) { zone.append(el('p', 'Aucun oracle ne correspond à cette recherche.', 'arch-vide')); return; } // rien trouvé
  for (const g of parThemes(trouves)) {
    zone.append(el('h3', g.theme)); // titre du thème
    const ul = el('ul', undefined, 'arch-items'); // oracles du thème
    for (const o of g.oracles) {
      const li = el('li'); // ligne
      const b = el('button', undefined, 'arch-item'); // bouton d'ouverture
      b.type = 'button'; // pas un envoi de formulaire
      b.append(el('span', o.nom, 'arch-item-titre'), el('span', `${libelleDe(o)}${o.perso ? ' · à moi' : ''}${o.description ? ` · ${o.description.length > 70 ? `${o.description.slice(0, 70)}…` : o.description}` : ''}`, 'arch-item-src')); // nom et résumé
      b.addEventListener('click', () => { ouvert = o; resultat = null; supprimerArme = false; afficher(); }); // ouvre
      li.append(b);
      ul.append(li);
    }
    zone.append(ul);
  }
}

// Redessine la liste ou le détail, selon l'état.
function afficher(): void {
  byId('or-list-view').hidden = ouvert !== null; // liste visible si rien d'ouvert
  byId('or-detail').hidden = ouvert === null; // détail visible si un oracle est ouvert
  if (ouvert) dessinerDetail(); else dessinerListe(); // le bon des deux
}

// ───────────── Créer un oracle ─────────────

// Enregistre les oracles de l'utilisateur.
function enregistrer(): void {
  if (!saveJson('oracles.perso', perso)) showToast("Impossible d'enregistrer : le stockage de l'appareil est plein ou bloqué.", 'error'); // dit quoi faire
}

// Ouvre la fenêtre de création.
function ouvrirCreation(): void {
  byId('or-themes').replaceChildren(...[...new Set(tous().map((o) => o.theme))].map((t) => new Option(t))); // thèmes existants proposés
  for (const id of ['or-new-theme', 'or-new-nom', 'or-new-desc', 'or-new-entrees']) byId<HTMLInputElement>(id).value = ''; // champs vidés
  byId('or-new-err').textContent = ''; // pas d'erreur
  openDialog('dialog-or-new'); // fenêtre
}

// Crée l'oracle tapé.
function creer(): void {
  const nom = byId<HTMLInputElement>('or-new-nom').value.trim(); // nom
  const entrees = lireEntrees(byId<HTMLTextAreaElement>('or-new-entrees').value); // entrées
  if (!nom) { byId('or-new-err').textContent = 'Donne un nom à l\'oracle.'; return; } // refuse sans nom
  if (entrees.length < 2) { byId('or-new-err').textContent = 'Il faut au moins deux entrées, une par ligne.'; return; } // refuse trop court
  const nouveau = sanitizeOraclesPerso([{ id: `perso-${Date.now().toString(36)}`, nom, theme: byId<HTMLInputElement>('or-new-theme').value, description: byId<HTMLInputElement>('or-new-desc').value, entrees }]); // remis en ordre
  if (!nouveau.length) { byId('or-new-err').textContent = 'Oracle invalide.'; return; } // sécurité
  perso = [...perso, ...nouveau]; // ajoute
  enregistrer(); // écrit
  byId<HTMLDialogElement>('dialog-or-new').close(); // ferme
  ouvert = nouveau[0]; // l'ouvre
  resultat = null; // pas de tirage
  afficher(); // dessine
  showToast(`Oracle « ${nouveau[0].nom} » créé (${libelleDe(nouveau[0])}).`, 'ok'); // prévient
}

// ───────────── Démarrage ─────────────

// Branche l'écran.
export function initOracles(): void {
  perso = sanitizeOraclesPerso(loadJson('oracles.perso')); // oracles de l'utilisateur
  byId('or-search').addEventListener('input', dessinerListe); // recherche en direct
  byId('btn-or-back').addEventListener('click', closeOracle); // retour à la liste
  byId('btn-or-carnet').addEventListener('click', () => showScreen('lonelog')); // retour au carnet
  byId('btn-or-new').addEventListener('click', ouvrirCreation); // nouvel oracle
  byId('btn-or-new-ok').addEventListener('click', creer); // crée
  onScreenShown('oracles', afficher); // dessine quand l'écran apparaît
}
