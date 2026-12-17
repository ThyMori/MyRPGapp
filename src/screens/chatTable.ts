// Chat de la table : fenêtre repliable en bas à droite, historique (paroles et jets de dés) et menu « qui parle ». Seul fichier qui touche au DOM du chat ; les données sont dans src/table/chat.ts.
import { pastillesDes, ajouterMessage, choixLocuteurs, heureMessage, locuteurDe, messageJet, messageTexte, type Locuteur, type MessageChat, type PastilleDe, type VerdictChat, type PersoTable } from '../table/chat'; // données du chat
import { teinte } from '../table/jetons'; // teinte propre à un personnage
import { resumer } from '../table/des'; // résumé d'un jet
import type { ObjetJet } from '../table/jets'; // jets
import type { EtatTable } from '../table/etat'; // état de la table
import { byId } from '../ui/dom'; // recherche d'élément
import { bibliotheque, surChangement } from '../state/pjAnneau'; // noms des personnages

// Ce que la table fournit.
export interface FournituresChat {
  etat: EtatTable; // état de la table
  sauver: () => void; // sauvegarde différée
}

// Ce que le chat rend à la table.
export interface ChatTable {
  ecrireResultat: (qui: Locuteur, lignes: readonly string[], total: number, des?: readonly PastilleDe[], verdict?: VerdictChat) => void; // écrit une étiquette de jet dite par ce locuteur (ex. une compétence de fiche)
  ouvrir: () => void; // déplie la fenêtre
  fermer: () => void; // replie la fenêtre
  ecrireJet: (jet: ObjetJet) => void; // écrit un jet de dés dans l'historique, sous le locuteur choisi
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
  let nonLus = 0; // messages arrivés fenêtre fermée
  let signature = ''; // contenu actuel du menu (pour ne le refaire que s'il change)

  // Les personnages posés sur la table (fiches et jetons), une fois chacun, avec leur nom dans la bibliothèque.
  const persos = (): PersoTable[] => {
    const ids = [...etat.fiches.map((o) => o.persoId), ...etat.jetons.map((o) => o.persoId)];
    return ids.map((persoId) => ({ persoId, nom: bibliotheque().fiches.find((x) => x.id === persoId)?.nom ?? '' }));
  };

  // Reconstruit le menu « qui parle » s'il a changé, en gardant le choix si possible.
  const rafraichirQui = (): void => {
    const choix = choixLocuteurs(persos());
    const sig = choix.map((c) => `${c.cle}\u0000${c.etiquette}`).join('\u0001');
    if (sig !== signature) {
      signature = sig;
      qui.replaceChildren(...choix.map((c) => { const o = document.createElement('option'); o.value = c.cle; o.textContent = c.etiquette; return o; })); // textContent : jamais de HTML
    }
    qui.value = locuteurDe(chat.quiCle, persos()).cle; // un personnage retiré de la table : retour au MJ
  };

  // Dessine un message à la fin de la liste.
  const dessiner = (m: MessageChat): void => {
    const ligne = document.createElement('div'); ligne.className = `chat-msg chat-${m.qui.type}${m.jet ? ' chat-jet' : ''}`;
    if (m.qui.type === 'perso' && m.qui.persoId) ligne.style.setProperty('--teinte', String(teinte(m.qui.persoId))); // couleur du personnage
    const tete = document.createElement('div'); tete.className = 'chat-tete';
    const nom = document.createElement('span'); nom.className = 'chat-nom'; nom.textContent = m.qui.nom;
    const heure = document.createElement('span'); heure.className = 'chat-heure'; heure.textContent = heureMessage(m.t);
    tete.append(nom, heure); ligne.append(tete);
    if (m.jet) {
      if (m.jet.verdict) ligne.classList.add('chat-auto');
      for (const l of m.jet.lignes) { const d = document.createElement('div'); d.className = 'chat-detail'; d.textContent = l; ligne.append(d); }
      if (m.jet.des) { // une pastille par dé
        const zone = document.createElement('div'); zone.className = 'chat-des';
        for (const p of m.jet.des) { const b = document.createElement('span'); b.className = `chat-de${p.genre === 'destin' ? ' destin' : ''}${p.ecarte ? ' ecarte' : ''}`; b.textContent = p.texte; zone.append(b); }
        ligne.append(zone);
      }
      if (m.jet.verdict) { const v = document.createElement('div'); v.className = `chat-verdict ${m.jet.verdict.ok ? 'ok' : 'bad'}`; v.textContent = m.jet.verdict.texte; ligne.append(v); }
      const t = document.createElement('div'); t.className = 'chat-total'; t.textContent = `Total : ${m.jet.total}`; ligne.append(t);
    } else {
      const c = document.createElement('div'); c.className = 'chat-corps'; c.textContent = m.texte; ligne.append(c);
    }
    liste.append(ligne);
  };
  const enBas = (): void => { liste.scrollTop = liste.scrollHeight; };
  const toutDessiner = (): void => { liste.replaceChildren(); for (const m of chat.messages) dessiner(m); enBas(); };

  // Ajoute un message à l'historique et à l'écran.
  const poser = (m: MessageChat): void => {
    const avant = chat.messages.length;
    chat.messages = ajouterMessage(chat.messages, m);
    dessiner(m);
    if (chat.messages.length === avant) liste.firstElementChild?.remove(); // plafond atteint : le plus ancien disparaît aussi de l'écran
    enBas(); // toujours descendre au dernier message (pour ne rien rater)
    requestAnimationFrame(enBas); // et après la mise en page (étiquettes de dés plus hautes)
    if (!chat.ouvert) { nonLus++; majBadge(); }
    f.sauver();
  };

  const majBadge = (): void => { badge.textContent = nonLus > 99 ? '99+' : String(nonLus); badge.hidden = nonLus === 0; bouton.setAttribute('aria-label', nonLus > 0 ? `Ouvrir le chat (${nonLus} non lu${nonLus > 1 ? 's' : ''})` : 'Ouvrir le chat'); };
  const afficherEtat = (): void => {
    racine.classList.toggle('ouvert', chat.ouvert);
    byId('app').classList.toggle('chat-ouvert', chat.ouvert); // la barre de dés et les boutons font de la place
    fenetre.hidden = !chat.ouvert;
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

  // Envoi d'une parole (Entrée ou bouton).
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const m = messageTexte(crypto.randomUUID(), Date.now(), locuteurDe(chat.quiCle, persos()).locuteur, saisie.value);
    if (!m) return; // rien d'écrit
    saisie.value = ''; poser(m); saisie.focus();
  });

  surChangement(() => rafraichirQui()); // un personnage renommé ou supprimé
  toutDessiner(); afficherEtat(); majBadge(); rafraichirQui();

  return {
    ecrireResultat: (q, lignes, total, des, verdict) => poser(messageJet(crypto.randomUUID(), Date.now(), q, lignes, total, des, verdict)),
    ouvrir: () => { if (!chat.ouvert) ouvrir(true); },
    fermer: () => { if (chat.ouvert) ouvrir(false); },
    ecrireJet: (jet) => { const r = resumer(jet.des, jet.modif, jet.mode); poser(messageJet(crypto.randomUUID(), Date.now(), locuteurDe(chat.quiCle, persos()).locuteur, r.lignes, r.total, pastillesDes(jet.des))); },
    rafraichirQui,
  };
}
