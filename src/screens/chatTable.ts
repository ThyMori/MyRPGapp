// Chat de la table : fenêtre repliable en bas à droite, historique (paroles et jets de dés) et menu « qui parle ». Seul fichier qui touche au DOM du chat ; les données sont dans src/table/chat.ts.
import { pastillesDes, ajouterMessage, choixLocuteurs, locuteurDe, messageJet, messageTexte, type Locuteur, type MessageChat, type PastilleDe, type VerdictChat, type PersoTable } from '../table/chat'; // données du chat
import { redistribuerMJ, restreindreActeur } from '../table/acteurs'; // qui écrit @ pour qui
import { largeurChatBornee, LARGEUR_CHAT_MIN, modifierMessage, supprimerMessage, supprimerMessages, TEXTE_MAX } from '../table/chat'; // largeur de la fenêtre, modifier et supprimer
import { avecSymbole, prochaineScene, TOUCHES_LONELOG } from '../table/lonelog'; // notation Lonelog
import { brancherTeintes, creerMessage, pastille } from '../ui/messageChat'; // dessin d'un message
import { calculerSuivi, completer, elementsDe, versBalise, type Suivi } from '../table/suivi'; // suivi des balises
import { exporterSession } from './exportSessions'; // export d'une session
import { resumer, rngSur, type DeTire } from '../table/des'; // résumé d'un jet
import { AIDE_CHAT, analyserLigneDes, preparerJet } from '../table/ligneDes'; // ligne « d: »
import { modifsPosition } from '../table/combat'; // dés de position
import { COMBAT } from '../pj/anneauDonnees'; // compétences de combat
import type { ObjetJet } from '../table/jets'; // jets
import type { EtatTable } from '../table/etat'; // état de la table
import { byId } from '../ui/dom'; // recherche d'élément
import { boite, bouton as boutonDialogue, choisirAction, confirmer, saisirTexte, saisirTexteLong } from '../ui/dialogue'; // boîtes
import { showToast } from '../ui/toast'; // messages
import { cloturer, renommerCourante } from '../table/sessions'; // sessions
import { bibliotheque, surChangement, ficheDe, teinteDePerso } from '../state/pjAnneau'; // noms des personnages
import { adversaireDe, surChangementPnj } from '../state/pnjAnneau'; // adversaires posés
import { adapterActeur, etatCombat, instantaneRessources, ligneManche, ouvertureCombat, type ActeurCombat } from '../table/combatLonelog'; // combat et ressources

// Ce que la table fournit.
export interface FournituresChat {
  etat: EtatTable; // état de la table
  sauver: () => void; // sauvegarde différée
  lancerDes?: (des: DeTire[], fin: () => void) => void; // fait rouler ces dés dans le bac du chat puis appelle `fin` (absent : le résultat s'écrit tout de suite)
  surSessions?: () => void; // appelé quand les sessions changent (le menu « Sessions » se redessine)
}

// Ce que le chat rend à la table.
export interface ChatTable {
  ecrireResultat: (qui: Locuteur, lignes: readonly string[], total: number, des?: readonly PastilleDe[], verdict?: VerdictChat) => void; // écrit une étiquette de jet dite par ce locuteur (ex. une compétence de fiche)
  ecrireTexte: (qui: Locuteur, texte: string) => void; // écrit une parole dite par ce locuteur (un joueur depuis sa fenêtre)
  ecrirePrive: (qui: Locuteur, lignes: readonly string[], total: number, des?: readonly PastilleDe[]) => void; // écrit un jet que seul le MJ voit
  ouvrir: () => void; // déplie la fenêtre
  fermer: () => void; // replie la fenêtre
  ecrireJet: (jet: ObjetJet) => void; // écrit un jet de dés dans l'historique, sous le locuteur choisi
  ecrireLignes: (lignes: readonly string[]) => void; // écrit des lignes (oracles) dans l'historique, sous le locuteur choisi ; ouvre le chat
  questionSaisie: () => string; // la ligne en cours d'écriture si elle commence par « ? », sinon vide
  rafraichirQui: () => void; // remet à jour le menu « qui parle » (personnages posés ou retirés)
}

// Branche le chat.
export function initChat(f: FournituresChat): ChatTable {
  const { etat } = f;
  const chat = etat.chat;
  const racine = byId('chat'); // conteneur
  const bouton = byId<HTMLButtonElement>('chat-bouton'); // bouton replié
  const badge = byId('chat-badge'); // messages non lus
  const fenetre = byId('chat-fenetre'); // fenêtre dépliée
  const liste = byId('chat-liste'); // historique
  const qui = byId<HTMLSelectElement>('chat-qui'); // menu « qui parle »
  const saisie = byId<HTMLInputElement>('chat-texte'); // zone d'écriture
  const formulaire = byId<HTMLFormElement>('chat-saisie'); // formulaire d'envoi
  const modeBouton = byId<HTMLButtonElement>('chat-mode'); // interrupteur Lonelog / chat libre
  const touches = byId('chat-touches'); // rangée de symboles Lonelog
  const poignee = document.createElement('div'); poignee.className = 'chat-poignee'; poignee.tabIndex = 0; poignee.setAttribute('role', 'separator'); poignee.setAttribute('aria-orientation', 'vertical'); poignee.setAttribute('aria-label', 'Largeur du chat (glisser, ou flèches gauche et droite)'); poignee.title = 'Glisser pour changer la largeur du chat';
  fenetre.append(poignee);
  const panneauSuivi = byId('chat-suivi'); // panneau Suivi
  const suiviBouton = byId<HTMLButtonElement>('chat-suivi-bouton'); // bouton Suivi
  const suggestions = byId('chat-suggestions'); // complétion des balises
  const titre = byId('chat-titre'); // titre : la session en cours
  let nonLus = 0; // messages arrivés fenêtre fermée
  let signature = ''; // contenu actuel du menu (pour ne le refaire que s'il change)

  // Les personnages posés sur la table (fiches et jetons), une fois chacun, avec leur nom dans la bibliothèque.
  const persos = (): PersoTable[] => {
    const ids = [...etat.fiches.map((o) => o.persoId), ...etat.jetons.map((o) => o.persoId)];
    return ids.map((persoId) => ({ persoId, nom: bibliotheque().fiches.find((x) => x.id === persoId)?.nom ?? '' }));
  };

  // Les adversaires et PNJ posés sur la table, une entrée par photocopie (« Orque #2 »).
  const nomAdv = (o: { copieId: string }): { nom: string; fiche: ReturnType<typeof adversaireDe> } => { const fiche = adversaireDe(o.copieId); return { fiche, nom: fiche ? (fiche.numero && !fiche.nom.endsWith(`#${fiche.numero}`) ? `${fiche.nom} #${fiche.numero}` : fiche.nom) : '' }; };
  // La couleur d'un locuteur = celle de son jeton sur la table (PJ : sa fiche ; PNJ : sa fiche d'adversaire).
  brancherTeintes((qui) => {
    if (!qui.persoId) return undefined;
    if (qui.type === 'perso') return teinteDePerso(qui.persoId);
    const copie = etat.adversaires.find((o) => o.id === qui.persoId)?.copieId; if (copie === undefined) return undefined;
    return ficheDe(copie) ? teinteDePerso(copie) : (adversaireDe(copie)?.teinte ?? teinteDePerso(copie));
  });
  const pnjs = (): PersoTable[] => etat.adversaires.map((o) => ({ persoId: o.id, nom: nomAdv(o).nom }));

  // Reconstruit le menu « qui parle » s'il a changé, en gardant le choix si possible.
  const rafraichirQui = (): void => {
    const choix = choixLocuteurs(persos(), pnjs());
    const sig = choix.map((c) => `${c.cle}\u0000${c.etiquette}`).join('\u0001');
    if (sig !== signature) {
      signature = sig;
      qui.replaceChildren(...choix.map((c) => { const o = document.createElement('option'); o.value = c.cle; o.textContent = c.etiquette; return o; })); // textContent : jamais de HTML
    }
    qui.value = locuteurDe(chat.quiCle, persos(), pnjs()).cle; // un personnage retiré de la table : retour au MJ
  };

  // Sélection multiple : messages cochés (par id), actifs seulement en mode « Choisir ».
  const choisis = new Set<string>();
  // Dessine un message à la fin de la liste.
  const dessiner = (m: MessageChat): void => { const i = chat.messages.indexOf(m); const el = creerMessage(m, chat.lonelog, (x) => { void menuMessage(x); }, i > 0 ? chat.messages[i - 1] : undefined); el.dataset.id = m.id; if (choisis.has(m.id)) el.classList.add('chat-choisi'); liste.append(el); }; // le nom n'est pas répété pour deux messages de suite du même locuteur
  const enBas = (): void => { liste.scrollTop = liste.scrollHeight; };
  const toutDessiner = (): void => { liste.replaceChildren(); for (const m of chat.messages) dessiner(m); enBas(); };

  // Ajoute un message à l'historique et à l'écran.
  const poser = (m: MessageChat): void => {
    if (chat.messages.length === 0 && chat.session.debut === 0) chat.session = { ...chat.session, debut: m.t }; // la session commence au premier message
    const avant = chat.messages.length;
    chat.messages = ajouterMessage(chat.messages, m);
    dessiner(m);
    if (chat.messages.length === avant) liste.firstElementChild?.remove(); // plafond atteint : le plus ancien disparaît aussi de l'écran
    enBas(); // toujours descendre au dernier message (pour ne rien rater)
    requestAnimationFrame(enBas); // et après la mise en page (étiquettes de dés plus hautes)
    if (!chat.ouvert) { nonLus++; majBadge(); }
    if (suiviOuvert) dessinerSuivi(); f.sauver(); f.surSessions?.(); // le compte de la session en cours est dans le menu Sessions
  };

  const majBadge = (): void => { badge.textContent = nonLus > 99 ? '99+' : String(nonLus); badge.hidden = nonLus === 0; bouton.setAttribute('aria-label', nonLus > 0 ? `Ouvrir le chat (${nonLus} non lu${nonLus > 1 ? 's' : ''})` : 'Ouvrir le chat'); };
  // Largeur choisie (ordinateur et tablette) : la variable CSS pilote la fenêtre, la barre de dés et les boutons. Téléphone : largeur imposée par la feuille de style.
  const etroit = window.matchMedia('(max-width: 699px)');
  const appliquerLargeur = (): void => {
    const app = byId('app');
    if (chat.largeur > 0 && !etroit.matches) app.style.setProperty('--chat-largeur', `${largeurChatBornee(chat.largeur, window.innerWidth)}px`);
    else app.style.removeProperty('--chat-largeur');
    poignee.hidden = etroit.matches;
  };
  const afficherEtat = (): void => {
    racine.classList.toggle('ouvert', chat.ouvert);
    byId('app').classList.toggle('chat-ouvert', chat.ouvert); // la barre de dés et les boutons font de la place
    fenetre.hidden = !chat.ouvert;
    modeBouton.setAttribute('aria-pressed', String(chat.lonelog)); // interrupteur
    appliquerLargeur();
    titre.textContent = chat.session.titre; // la session en cours
    touches.hidden = !chat.lonelog; // les symboles ne servent qu'en mode Lonelog
    bouton.setAttribute('aria-expanded', String(chat.ouvert));
  };
  const ouvrir = (oui: boolean): void => {
    chat.ouvert = oui; afficherEtat();
    if (oui) { nonLus = 0; majBadge(); rafraichirQui(); enBas(); requestAnimationFrame(enBas); }
    f.sauver();
  };
  bouton.addEventListener('click', () => ouvrir(!chat.ouvert));
  byId('chat-fermer').addEventListener('click', () => ouvrir(false));
  qui.addEventListener('change', () => { chat.quiCle = qui.value; f.sauver(); }); // le choix est gardé avec la table
  qui.addEventListener('focus', rafraichirQui); // personnages posés depuis la dernière fois
  qui.addEventListener('pointerdown', rafraichirQui);
  fenetre.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ouvrir(false); bouton.focus(); } }); // Échap referme

  // Une ligne « d: » : les dés sont lancés (bac) et le résultat s'écrit. Rend false si la ligne est mal écrite (message montré, ligne gardée).
  const lancerLigne = (texte: string, loc: Locuteur): boolean => {
    const a = analyserLigneDes(texte.trim().replace(/^d:\s*/i, ''));
    if ('erreur' in a) { showToast(a.erreur, 'error'); return false; }
    const fiche = loc.type === 'perso' && loc.persoId ? ficheDe(loc.persoId) : undefined;
    const x = etat.combat && loc.type === 'perso' ? etat.combat.combattants.find((c) => c.genre === 'pj' && c.ref === loc.persoId) : undefined; // le Héros dans le combat en cours
    const j = preparerJet(a, { rng: rngSur, reglages: etat.des.reglages, ...(fiche ? { fiche } : {}), position: (id) => (x && COMBAT.some((k) => k.id === id) ? modifsPosition(x, undefined) : { des: 0, notes: [] }) });
    if ('erreur' in j) { showToast(j.erreur, 'error'); return false; }
    const fin = (): void => poser(messageJet(crypto.randomUUID(), Date.now(), loc, j.lignes, j.total, j.pastilles, j.verdict));
    if (j.des.length === 0 || !f.lancerDes) fin(); else f.lancerDes(j.des, fin);
    return true;
  };

  // Envoi d'une parole (Entrée ou bouton).
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const loc = locuteurDe(chat.quiCle, persos(), pnjs()).locuteur;
    if (chat.lonelog && /^\s*d:\s*\S/i.test(saisie.value) && !saisie.value.includes('->')) { // « d: 1d12+2d6 », « d: voyage +1D » : lancer direct
      if (lancerLigne(saisie.value, loc)) { saisie.value = ''; proposer(); }
      saisie.focus(); return;
    }
    const joueurs = choixLocuteurs(persos(), pnjs()).map((c) => c.locuteur).filter((l) => l.type === 'perso'); // les personnages qui peuvent parler
    let morceaux: { qui: Locuteur; texte: string }[] = [{ qui: loc, texte: saisie.value }];
    if (chat.lonelog && loc.type === 'mj') morceaux = redistribuerMJ(saisie.value, joueurs).map((x) => ({ qui: x.qui ?? loc, texte: x.texte })); // le MJ qui écrit @(Perso) : même rendu que si le personnage parlait
    else if (chat.lonelog && loc.type === 'perso') { const r = restreindreActeur(saisie.value, loc, joueurs); if ('erreur' in r) { showToast(r.erreur, 'error'); return; } morceaux = [{ qui: loc, texte: r.texte }]; } // un personnage n'agit que pour lui
    else if (chat.lonelog && loc.type === 'pnj') morceaux = [{ qui: loc, texte: adapterActeur(saisie.value, loc.nom) }]; // un PNJ qui agit : @(Nom)
    const msgs = morceaux.map((x) => messageTexte(crypto.randomUUID(), Date.now(), x.qui, x.texte)).filter((x): x is MessageChat => x !== null);
    if (msgs.length === 0) return; // rien d'écrit
    saisie.value = ''; for (const m of msgs) poser(m); saisie.focus();
  });

  // Poignée : glisser (souris, doigt, stylet) ou flèches du clavier ; la largeur est gardée avec la table.
  const regler = (l: number, fin: boolean): void => { chat.largeur = largeurChatBornee(l, window.innerWidth); appliquerLargeur(); if (fin) f.sauver(); };
  poignee.addEventListener('pointerdown', (e) => {
    e.preventDefault(); poignee.setPointerCapture(e.pointerId); poignee.classList.add('actif');
    const bouge = (ev: PointerEvent): void => regler(window.innerWidth - ev.clientX, false); // la fenêtre est collée au bord droit
    const fini = (): void => { poignee.classList.remove('actif'); poignee.removeEventListener('pointermove', bouge); poignee.removeEventListener('pointerup', fini); poignee.removeEventListener('pointercancel', fini); regler(chat.largeur || fenetre.getBoundingClientRect().width, true); };
    poignee.addEventListener('pointermove', bouge); poignee.addEventListener('pointerup', fini); poignee.addEventListener('pointercancel', fini);
  });
  poignee.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    const actuelle = chat.largeur || Math.max(LARGEUR_CHAT_MIN, fenetre.getBoundingClientRect().width);
    regler(actuelle + (e.key === 'ArrowLeft' ? 24 : -24), true); // gauche = plus large
  });
  poignee.addEventListener('dblclick', () => { chat.largeur = 0; appliquerLargeur(); f.sauver(); }); // double clic : largeur d'origine
  etroit.addEventListener('change', appliquerLargeur);
  window.addEventListener('resize', appliquerLargeur);

  // Suivi : l'état courant des balises, relu dans le journal (sessions archivées puis session en cours).
  let suiviCache: { cle: string; suivi: Suivi } | null = null;
  let versionMessages = 0; // monte à chaque message modifié ou supprimé (le suivi est alors recalculé)
  const suiviActuel = (): Suivi => {
    const cle = `${versionMessages}:${chat.sessions.length}:${chat.sessions[chat.sessions.length - 1]?.id ?? ''}:${chat.messages.length}:${chat.messages[chat.messages.length - 1]?.id ?? ''}`;
    if (suiviCache?.cle !== cle) suiviCache = { cle, suivi: calculerSuivi([...chat.sessions.flatMap((x) => x.messages), ...chat.messages].map((m) => m.texte)) };
    return suiviCache.suivi;
  };
  const GROUPES_SUIVI: readonly { titre: string; genres: string[] }[] = [
    { titre: 'Horloges, pistes et compteurs', genres: ['Horloge', 'Piste', 'Compteur', 'E'] },
    { titre: 'Fils conducteurs', genres: ['Fil'] },
    { titre: 'Personnages joueurs', genres: ['PJ'] },
    { titre: 'PNJ', genres: ['N'] },
    { titre: 'Lieux', genres: ['L'] },
    { titre: 'Adversaires', genres: ['F'] },
    { titre: 'Inventaire et richesse', genres: ['Inv', 'Wealth'] },
  ];
  let suiviOuvert = false;
  const dessinerSuivi = (): void => {
    panneauSuivi.replaceChildren();
    const suivi = suiviActuel();
    let vide = true;
    for (const g of GROUPES_SUIVI) {
      const els = elementsDe(suivi, ...g.genres);
      if (els.length === 0) continue;
      vide = false;
      const zone = document.createElement('div'); zone.className = 'chat-suivi-groupe';
      const h = document.createElement('h3'); h.textContent = g.titre; zone.append(h);
      for (const e of els) { const p = pastille(versBalise(e)); if (e.ferme) p.classList.add('ll-ferme'); zone.append(p); }
      panneauSuivi.append(zone);
    }
    if (vide) { const p = document.createElement('p'); p.textContent = 'Rien à suivre pour l\'instant. Écris des balises, par exemple [N:Jonah|amical] ou [Horloge:Alerte 2/6].'; panneauSuivi.append(p); }
  };
  const reglerSuivi = (ouvert: boolean): void => { suiviOuvert = ouvert; panneauSuivi.hidden = !ouvert; suiviBouton.setAttribute('aria-pressed', String(ouvert)); if (ouvert) dessinerSuivi(); };
  suiviBouton.addEventListener('click', () => reglerSuivi(!suiviOuvert));

  // Complétion : dans un crochet ouvert, propose les genres puis les noms déjà vus.
  // Modifier ou supprimer un message de la session en cours (les archives se relisent seulement).
  const menuMessage = async (m: MessageChat): Promise<void> => {
    const entrees = m.jet ? ['Supprimer'] : ['Modifier', 'Supprimer']; // un jet de dés ne se réécrit pas
    const a = await choisirAction('Ce message', entrees);
    if (a === null) return;
    const action = entrees[a];
    if (action === 'Modifier') {
      const n = await saisirTexteLong('Modifier le message', m.texte, TEXTE_MAX);
      if (n === null) return;
      chat.messages = modifierMessage(chat.messages, m.id, n, Date.now());
    } else if (action === 'Supprimer') {
      if (!(await confirmer('Supprimer ce message ?', 'Il disparaît du journal (le Suivi se met à jour). C\'est définitif.', 'Supprimer'))) return;
      chat.messages = supprimerMessage(chat.messages, m.id);
    }
    const haut = liste.scrollTop; versionMessages++; toutDessiner(); liste.scrollTop = haut; if (suiviOuvert) dessinerSuivi(); f.sauver(); f.surSessions?.();
  };


  // Mode « Choisir » : toucher des messages pour les cocher, puis les supprimer d'un coup.
  const choixBouton = byId<HTMLButtonElement>('chat-choisir');
  const choixBarre = byId('chat-choix');
  const choixCompte = byId('chat-choix-compte');
  const choixSuppr = byId<HTMLButtonElement>('chat-choix-suppr');
  let choixActif = false;
  const majChoix = (): void => {
    choixCompte.textContent = choisis.size === 0 ? 'Touche les messages à supprimer' : `${choisis.size} choisi${choisis.size > 1 ? 's' : ''}`;
    choixSuppr.disabled = choisis.size === 0;
    for (const el of Array.from(liste.children) as HTMLElement[]) el.classList.toggle('chat-choisi', choisis.has(el.dataset.id ?? ''));
  };
  const reglerChoix = (actif: boolean): void => {
    choixActif = actif; choisis.clear();
    choixBarre.hidden = !actif; liste.classList.toggle('choix', actif); choixBouton.setAttribute('aria-pressed', String(actif));
    majChoix();
  };
  choixBouton.addEventListener('click', () => reglerChoix(!choixActif));
  byId('chat-choix-fin').addEventListener('click', () => reglerChoix(false));
  byId('chat-choix-tout').addEventListener('click', () => { if (choisis.size === chat.messages.length) choisis.clear(); else for (const m of chat.messages) choisis.add(m.id); majChoix(); });
  liste.addEventListener('click', (e) => { // en mode Choisir, un clic sur un message le coche ou le décoche
    if (!choixActif) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('.chat-msg'); const id = el?.dataset.id;
    if (!id) return;
    e.preventDefault(); e.stopPropagation();
    if (choisis.has(id)) choisis.delete(id); else choisis.add(id);
    majChoix();
  }, true);
  choixSuppr.addEventListener('click', () => {
    void (async () => {
      const n = choisis.size; if (n === 0) return;
      if (!(await confirmer(n > 1 ? `Supprimer ces ${n} messages ?` : 'Supprimer ce message ?', 'Ils disparaissent du journal (le Suivi se met à jour). C\'est définitif.', 'Supprimer'))) return;
      chat.messages = supprimerMessages(chat.messages, new Set(choisis));
      reglerChoix(false);
      const haut = liste.scrollTop; versionMessages++; toutDessiner(); liste.scrollTop = haut; if (suiviOuvert) dessinerSuivi(); f.sauver(); f.surSessions?.();
      showToast(n > 1 ? `${n} messages supprimés.` : 'Message supprimé.', 'ok');
    })();
  });

  // Les noms des acteurs présents (personnages et PNJ posés, puis ceux déjà balisés dans le journal), pour compléter après @.
  const nomsActeurs = (): string[] => [...persos().map((p) => p.nom), ...pnjs().map((p) => p.nom), ...elementsDe(suiviActuel(), 'PJ', 'N', 'F').filter((e) => !e.ferme).map((e) => e.nom)].map((n) => n.trim()).filter((n) => n !== '');
  const proposer = (): void => {
    suggestions.replaceChildren();
    const pos = saisie.selectionStart ?? saisie.value.length;
    const c = chat.lonelog ? completer(saisie.value, pos, suiviActuel(), locuteurDe(chat.quiCle, persos(), pnjs()).locuteur.type === 'mj' ? nomsActeurs() : []) : null;
    suggestions.hidden = !c;
    if (!c) return;
    if (c.indice) { const i = document.createElement('span'); i.className = 'chat-suggestion-indice'; i.textContent = c.indice; suggestions.append(i); }
    for (const prop of c.propositions) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chat-suggestion'; b.textContent = prop.libelle;
      if (prop.aide) { b.title = prop.aide; b.setAttribute('aria-label', `${prop.libelle} : ${prop.aide}`); } // infobulle d'aide
      b.addEventListener('pointerdown', (e) => e.preventDefault()); // garde le focus dans la zone d'écriture
      b.addEventListener('click', () => { const v = saisie.value.slice(0, c.debut) + prop.texte + saisie.value.slice(pos); saisie.value = v; const cur = c.debut + prop.texte.length; saisie.focus(); saisie.setSelectionRange(cur, cur); proposer(); });
      suggestions.append(b);
    }
  };
  saisie.addEventListener('input', proposer); saisie.addEventListener('click', proposer); saisie.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') proposer(); });

  // Combat branché sur la table : les acteurs sont les personnages et adversaires posés, avec leur Endurance du moment.
  const MJ_LOC: Locuteur = { type: 'mj', nom: 'MJ' };
  const ecrireLigne = (texte: string): void => { const m = messageTexte(crypto.randomUUID(), Date.now(), MJ_LOC, texte); if (m) poser(m); };
  const acteurs = (): ActeurCombat[] => {
    const res: ActeurCombat[] = [];
    for (const p of persos().filter((x, i, a) => a.findIndex((y) => y.persoId === x.persoId) === i)) {
      const fiche = bibliotheque().fiches.find((x) => x.id === p.persoId);
      if (fiche) res.push({ genre: 'pj', nom: p.nom || 'Sans nom', endurance: fiche.enduranceActuelle, moral: { nom: 'Espoir', valeur: fiche.espoirActuel } });
    }
    for (const o of etat.adversaires) {
      const { fiche, nom } = nomAdv(o);
      if (fiche) res.push({ genre: 'adversaire', nom, endurance: fiche.enduranceActuelle, moral: { nom: fiche.moral === 'haine' ? 'Haine' : 'Détermination', valeur: fiche.moralActuel } });
    }
    return res;
  };
  const menuCombat = async (): Promise<void> => {
    const textes = chat.messages.map((m) => m.texte);
    const { actif, manche } = etatCombat(textes);
    const liste = acteurs();
    if (!actif) {
      if (liste.length === 0) { showToast('Aucun personnage ni adversaire posé sur la table : [COMBAT] seul est écrit.', 'ok'); }
      for (const l of ouvertureCombat(liste)) ecrireLigne(l);
      ecrireLigne('Rd1');
      return;
    }
    const a = await choisirAction(`Combat, manche ${manche}`, [`Manche ${manche + 1} (liste des acteurs)`, 'Fermer le combat']);
    if (a === 0) ecrireLigne(ligneManche(manche + 1, liste));
    else if (a === 1) ecrireLigne('[/COMBAT]');
  };

  // Menu de la session : clôturer (archive), renommer, vider.
  byId('chat-menu').addEventListener('click', () => {
    void (async () => {
      const a = await choisirAction(`Session « ${chat.session.titre} »`, ['Clôturer la session (l\'archiver)', 'Renommer la session', 'Vider le chat (sans archive)', 'Exporter la session (Markdown)', 'Exporter la session (carnet papier)', 'Combat…', 'Instantané des ressources']);
      if (a === 0) {
        if (chat.messages.length === 0) { showToast('La session est vide : rien à archiver.', 'ok'); return; }
        const r = cloturer(chat.session, chat.messages, chat.sessions, crypto.randomUUID(), Date.now());
        const ancien = chat.session.titre;
        chat.session = r.courante; chat.messages = r.messages; chat.sessions = r.archives; nonLus = 0;
        toutDessiner(); afficherEtat(); majBadge(); f.sauver(); f.surSessions?.();
        showToast(`« ${ancien} » archivée. Elle est dans le menu Sessions. Nouvelle : ${chat.session.titre}.`, 'ok');
      } else if (a === 1) {
        const n = await saisirTexte('Renommer la session', chat.session.titre);
        if (n !== null) { chat.session = renommerCourante(chat.session, n); afficherEtat(); f.sauver(); f.surSessions?.(); }
      } else if (a === 2 && (await confirmer('Vider le chat ?', 'Tous les messages de la session en cours seront effacés, sans archive. C\'est définitif.', 'Vider'))) {
        chat.messages = []; nonLus = 0; toutDessiner(); majBadge(); f.sauver(); f.surSessions?.();
      } else if (a === 3 || a === 4) {
        if (chat.messages.length === 0) showToast('La session est vide : rien à exporter.', 'ok');
        else exporterSession([{ titre: chat.session.titre, debut: chat.session.debut, fin: Date.now(), messages: chat.messages }], chat.session.titre, a === 3 ? 'markdown' : 'carnet');
      } else if (a === 5) await menuCombat();
      else if (a === 6) {
        const lignes = instantaneRessources(suiviActuel());
        if (lignes.length === 0) showToast('Aucune ressource suivie : écris par exemple [Inv:Torche|4].', 'ok');
        else { for (const l of lignes) ecrireLigne(l); showToast('Instantané des ressources écrit.', 'ok'); }
      }
    })();
  });

  // Interrupteur Lonelog / chat libre : l'historique est redessiné, rien n'est perdu.
  modeBouton.addEventListener('click', () => { chat.lonelog = !chat.lonelog; afficherEtat(); toutDessiner(); f.sauver(); });

  // Bouton « ? » : les règles de saisie du chat.
  byId('chat-aide').addEventListener('click', () => {
    const { d, corps, pied } = boite('Écrire dans le chat');
    for (const sec of AIDE_CHAT) {
      const h = document.createElement('h3'); h.textContent = sec.titre; corps.append(h);
      for (const l of sec.lignes) { const p = document.createElement('p'); p.textContent = l; corps.append(p); } // textContent : jamais de HTML
    }
    pied.append(boutonDialogue('Fermer', true, () => d.close()));
    d.showModal();
  });

  // Rangée de touches : symboles, crochets, note méta, scène suivante.
  const inserer = (nouveau: string, curseur: number): void => { saisie.value = nouveau; saisie.focus(); saisie.setSelectionRange(curseur, curseur); proposer(); }; // puis propose la suite (noms, balises)
  const ajouterTouche = (libelle: string, aide: string, agir: () => void): void => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chat-touche'; b.textContent = libelle; b.title = aide; b.setAttribute('aria-label', aide);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // garde le focus (et le clavier) dans la zone d'écriture
    b.addEventListener('click', agir); touches.append(b);
  };
  for (const t of TOUCHES_LONELOG) ajouterTouche(t.symbole, t.aide, () => { const v = avecSymbole(saisie.value, t.symbole); inserer(v, v.length); });
  ajouterTouche('[ ]', 'Balise : type, nom, détails. Touche-la pour voir les types de balise.', () => { const a = saisie.selectionStart ?? saisie.value.length, z = saisie.selectionEnd ?? a; inserer(`${saisie.value.slice(0, a)}[${saisie.value.slice(a, z)}]${saisie.value.slice(z)}`, a + 1 + (z - a)); });
  ajouterTouche('( )', 'Note méta hors fiction', () => { const v = saisie.value.trim() === '' ? '()' : `(${saisie.value.trim()})`; inserer(v, saisie.value.trim() === '' ? 1 : v.length - 1); });
  ajouterTouche('S', 'Nouvelle scène : S1 *lieu*', () => { const id = prochaineScene(chat.messages.map((m) => m.texte)); inserer(`${id} **`, id.length + 2); });

  surChangement(() => rafraichirQui()); surChangementPnj(() => rafraichirQui()); // un personnage renommé ou supprimé
  toutDessiner(); afficherEtat(); majBadge(); rafraichirQui();

  return {
    ecrireResultat: (q, lignes, total, des, verdict) => poser(messageJet(crypto.randomUUID(), Date.now(), q, lignes, total, des, verdict)),
    ecrireTexte: (q, texte) => { const m = messageTexte(crypto.randomUUID(), Date.now(), q, texte); if (m) poser(m); },
    ecrirePrive: (q, lignes, total, des) => poser({ ...messageJet(crypto.randomUUID(), Date.now(), q, lignes, total, des), prive: true }),
    ouvrir: () => { if (!chat.ouvert) ouvrir(true); },
    fermer: () => { if (chat.ouvert) ouvrir(false); },
    ecrireJet: (jet) => { const r = resumer(jet.des, jet.modif, jet.mode); poser(messageJet(crypto.randomUUID(), Date.now(), locuteurDe(chat.quiCle, persos(), pnjs()).locuteur, r.lignes, r.total, pastillesDes(jet.des))); },
    ecrireLignes: (lignes) => {
      const loc = locuteurDe(chat.quiCle, persos(), pnjs()).locuteur;
      for (const l of lignes) { const m = messageTexte(crypto.randomUUID(), Date.now(), loc, l); if (m) poser(m); }
      if (!chat.ouvert) ouvrir(true);
    },
    questionSaisie: () => (saisie.value.trim().startsWith('?') ? saisie.value.trim() : ''),
    rafraichirQui,
  };
}
