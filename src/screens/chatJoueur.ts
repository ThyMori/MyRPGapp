// Chat et dés de la fenêtre joueur. Le joueur ne peut écrire ou jeter dans le chat qu'avec un PJ autorisé par le MJ.
// Dés « chat » : le jet est écrit dans le chat de la table (visible de tous). Dés « table » : le jet n'est montré qu'ici et au MJ.
import { BARRE_DES, NOM_DE, resumer, rngSur, tirerUn, type TypeChoix } from '../table/des'; // dés
import { pastillesDes, type MessageChat } from '../table/chat'; // chat
import type { MsgJoueur, PjJoueur } from '../table/ecranJoueur'; // protocole
import { brancherTeintes, creerMessage } from '../ui/messageChat'; // dessin d'un message
import { el } from '../ui/dom'; // éléments
import { loadJson, saveJson } from '../state/storage'; // stockage local

const CLE_PJ = 'joueur-pj'; // PJ choisi, gardé

// Ce que la fenêtre joueur offre au chat.
export interface ChatJoueur {
  panneau: HTMLElement; // panneau du chat (à droite)
  bouton: HTMLButtonElement; // bouton pour l'ouvrir
  des: HTMLElement; // outil dé posé sur la table (en bas à gauche)
  recevoir: (messages: MessageChat[], pj: PjJoueur[], actif: boolean) => void; // le MJ envoie le chat
  pjCourant: () => string | null; // PJ choisi (ou null)
}

// Un lanceur de dés : une rangée de dés et le nombre à jeter.
function creerLanceur(dest: 'chat' | 'table', pj: () => string | null, envoyer: (m: MsgJoueur) => void, montrer: (texte: string) => void, local?: (texte: string, des: { texte: string }[], total: number) => void): HTMLElement {
  const zone = el('div', 'joueur-lanceur'); // rangée
  const nombre = el('select', 'joueur-nombre'); nombre.setAttribute('aria-label', 'Nombre de dés'); // combien
  for (let i = 1; i <= 10; i++) nombre.append(new Option(`×${i}`, String(i))); // 1 à 10
  const boutons = BARRE_DES.map((t: TypeChoix) => {
    const b = el('button', 'btn joueur-de', NOM_DE[t]); b.type = 'button'; // un dé
    b.addEventListener('click', () => {
      const p = pj(); // PJ choisi
      if (dest === 'chat' && p === null) { montrer('Choisis un PJ pour jeter dans le chat.'); return; } // le chat exige un PJ
      const n = Number(nombre.value) || 1; // nombre de dés
      const des = Array.from({ length: n }, () => tirerUn(t, rngSur)); // le tirage
      const r = resumer(des); const pastilles = pastillesDes(des); // détail et pastilles
      envoyer({ t: 'jet', persoId: p, dest, lignes: r.lignes, total: r.total, des: pastilles }); // le MJ l'écrit (chat) ou le garde pour lui (table)
      local?.(`${n > 1 ? `${n} ` : ''}${NOM_DE[t]}`, pastilles, r.total); // et on le montre ici (table)
    });
    return b;
  });
  zone.append(nombre, ...boutons); // assemble
  return zone;
}

// Monte le chat et les dés.
export function creerChatJoueur(envoyer: (m: MsgJoueur) => void): ChatJoueur {
  let pjs: PjJoueur[] = []; // PJ autorisés
  let choix: string | null = (() => { const v = loadJson(CLE_PJ); return typeof v === 'string' ? v : null; })(); // PJ choisi
  const pjCourant = (): string | null => (choix !== null && pjs.some((p) => p.id === choix) ? choix : null); // choisi et toujours autorisé
  brancherTeintes((q) => pjs.find((p) => p.id === q.persoId)?.teinte); // couleur des PJ

  // ---- Panneau du chat ----
  const panneau = el('div', 'joueur-chat'); panneau.hidden = true; // fermé au départ
  const tete = el('div', 'joueur-chat-tete'); // en-tête
  const qui = el('select', 'joueur-chat-qui'); qui.setAttribute('aria-label', 'Parler en tant que'); // choix du PJ
  tete.append(el('strong', '', 'Chat'), qui);
  const liste = el('div', 'chat-liste'); // messages
  const avis = el('p', 'joueur-chat-avis'); // explication quand on ne peut pas écrire
  const bac = el('div', 'joueur-chat-bac'); // dernier message d'aide
  const form = el('form', 'joueur-chat-saisie'); form.autocomplete = 'off'; // saisie
  const texte = el('input', 'champ'); texte.type = 'text'; texte.maxLength = 2000; texte.placeholder = 'Ce que dit ton personnage…'; // zone de texte
  const envoi = el('button', 'btn btn-primary', 'Envoyer'); envoi.type = 'submit'; // envoi
  form.append(texte, envoi);
  const aide = (t: string): void => { bac.textContent = t; window.setTimeout(() => { if (bac.textContent === t) bac.textContent = ''; }, 3500); }; // message passager
  const lanceurChat = creerLanceur('chat', pjCourant, envoyer, aide); // dés du chat
  panneau.append(tete, liste, avis, bac, lanceurChat, form);
  const bouton = el('button', 'btn', 'Chat'); bouton.type = 'button'; bouton.addEventListener('click', () => { panneau.hidden = !panneau.hidden; if (!panneau.hidden) liste.scrollTop = liste.scrollHeight; }); // ouvre ou ferme
  qui.addEventListener('change', () => { choix = qui.value === '' ? null : qui.value; void saveJson(CLE_PJ, choix); majEtat(); }); // PJ choisi
  form.addEventListener('submit', (e) => {
    e.preventDefault(); // pas de rechargement
    const p = pjCourant(); const t = texte.value.trim(); // PJ et texte
    if (p === null || t === '') return; // rien à envoyer
    envoyer({ t: 'dit', persoId: p, texte: t }); texte.value = ''; // le MJ l'écrit dans le chat
  });
  let actifChat = true; // le MJ montre-t-il le chat ?
  const majEtat = (): void => {
    const p = pjCourant(); // PJ choisi
    texte.disabled = p === null || !actifChat; envoi.disabled = texte.disabled; // écrire exige un PJ
    for (const b of lanceurChat.querySelectorAll('button')) b.disabled = texte.disabled; // jeter dans le chat aussi
    avis.hidden = p !== null && actifChat; // explication
    avis.textContent = !actifChat ? 'Le MJ a coupé le chat.' : pjs.length === 0 ? "Le MJ n'a autorisé aucun PJ : tu peux lire le chat, pas écrire." : 'Choisis ton PJ pour écrire.'; // texte
  };

  // ---- Outil dé posé sur la table (le jet n'est vu que de toi et du MJ) ----
  const des = el('div', 'joueur-des'); // zone en bas à gauche
  const plateau = el('div', 'joueur-plateau'); // derniers jets
  const ouvrirDes = el('button', 'btn', 'Dés'); ouvrirDes.type = 'button'; // ouvre l'outil
  const corps = el('div', 'joueur-des-corps'); corps.hidden = true; // contenu
  const local = (nom: string, pastilles: { texte: string }[], total: number): void => {
    const ligne = el('div', 'joueur-jet'); // un jet
    ligne.append(el('span', 'joueur-jet-nom', nom)); // nom
    for (const p of pastilles) ligne.append(el('span', 'chat-de', p.texte)); // pastilles
    ligne.append(el('strong', 'chat-total', `= ${total}`)); // total
    plateau.prepend(ligne); while (plateau.children.length > 4) plateau.lastElementChild?.remove(); // les 4 derniers
  };
  corps.append(creerLanceur('table', pjCourant, envoyer, aide, local), plateau);
  ouvrirDes.addEventListener('click', () => { corps.hidden = !corps.hidden; });
  des.append(ouvrirDes, corps);

  const recevoir = (messages: MessageChat[], liste2: PjJoueur[], actif: boolean): void => {
    pjs = liste2; actifChat = actif; // mémorise
    qui.replaceChildren(new Option('— choisir un PJ —', '')); for (const p of pjs) qui.append(new Option(p.nom, p.id)); // PJ autorisés (texte sûr)
    qui.value = pjCourant() ?? ''; // le choix actuel
    const enBas = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 60; // on suivait le bas ?
    liste.replaceChildren(); messages.forEach((m, i) => liste.append(creerMessage(m, false, undefined, i > 0 ? messages[i - 1] : undefined))); // redessine
    if (enBas) liste.scrollTop = liste.scrollHeight; // reste en bas
    majEtat(); // boutons
  };
  majEtat();
  return { panneau, bouton, des, recevoir, pjCourant };
}
