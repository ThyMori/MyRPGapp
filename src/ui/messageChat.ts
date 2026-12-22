// Dessin d'un message du chat (parole, ligne Lonelog ou jet de dés) : partagé par le chat et par la lecture d'une session archivée. Le texte passe toujours par textContent.
import { heureMessage, memeLocuteur, nomSansDoublon, type Locuteur, type MessageChat } from '../table/chat'; // messages
import { analyserTexte, type Balise, type LigneLonelog } from '../table/lonelog'; // notation Lonelog
import { teinteDePerso } from '../state/pjAnneau'; // couleur d'un personnage

// La couleur d'un locuteur (celle de son jeton sur la table) : fournie par la table.
let teinteDe: (qui: Locuteur) => number | undefined = () => undefined;
export function brancherTeintes(f: (qui: Locuteur) => number | undefined): void { teinteDe = f; }

// Une balise [N:Jonah|amical] en pastille ; une horloge ou une piste porte une jauge.
export function pastille(b: Balise): HTMLElement {
  const el = document.createElement('span');
  el.className = `ll-balise ll-g-${b.genre.toLowerCase().replace(/[^a-z0-9]/g, '')}${b.reference ? ' ll-ref' : ''}`; // classe sûre
  el.title = b.brut; // texte d'origine
  const g = document.createElement('span'); g.className = 'll-genre'; g.textContent = `${b.reference ? '↗ ' : ''}${b.genre}`;
  const n = document.createElement('span'); n.className = 'll-nom'; n.textContent = b.nom;
  el.append(g, n);
  if (b.champs.length > 0) { const c = document.createElement('span'); c.className = 'll-champs'; c.textContent = b.champs.join(' · '); el.append(c); }
  if (b.progression) {
    const p = b.progression, j = document.createElement('span'); j.className = 'll-jauge'; j.style.setProperty('--p', String(Math.max(0, Math.min(1, p.actuel / p.total))));
    const t = document.createElement('span'); t.className = 'll-prog'; t.textContent = `${p.actuel}/${p.total}`;
    el.append(j, t);
  }
  return el;
}

// Une ligne Lonelog : symbole dans la marge, puis le texte et ses balises.
function ligneLonelog(l: LigneLonelog, proprio?: { nom: string; teinte: number; pnj: boolean }): HTMLElement {
  const d = document.createElement('div'); d.className = `ll-ligne ll-${l.type}${l.ton ? ` ton-${l.ton}` : ''}`;
  if (l.symbole) {
    const sy = document.createElement('span'); sy.className = 'll-sym'; sy.textContent = l.symbole; d.append(sy);
    if (proprio && l.type === 'action' && (l.acteur === undefined || (proprio.pnj && nomSansDoublon(l.acteur) === proprio.nom))) { sy.textContent = `@(${proprio.nom})`; sy.classList.add('ll-sym-perso'); sy.style.color = `hsl(${proprio.teinte} 55% 72%)`; } // « @ » d'un personnage : son nom, dans sa couleur (comme si le MJ avait écrit @(Nom))
  }
  const corps = document.createElement('span'); corps.className = 'll-corps';
  for (const seg of l.segments) {
    if ('balise' in seg) corps.append(pastille(seg.balise));
    else corps.append(document.createTextNode(seg.texte)); // jamais de HTML
  }
  d.append(corps);
  return d;
}

// Le message dessiné (dans le mode demandé : Lonelog ou chat libre).
export function creerMessage(m: MessageChat, lonelog: boolean, menu?: (m: MessageChat) => void, precedent?: MessageChat): HTMLElement {
  const seulesActions = lonelog && !m.jet && (m.qui.type === 'perso' || m.qui.type === 'pnj') && analyserTexte(m.texte).every((l) => l.type === 'action'); // le nom est déjà après le @ : pas d'en-tête
  const suite = precedent !== undefined && !m.jet && memeLocuteur(precedent.qui, m.qui); // même locuteur que le message d'avant : pas de nom ni d'heure
  const bouton = (): HTMLElement => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chat-msg-menu'; b.textContent = '⋯'; b.title = 'Modifier ou supprimer ce message'; b.setAttribute('aria-label', 'Modifier ou supprimer ce message'); b.addEventListener('click', () => menu?.(m)); return b; }; // menu du message (absent à la lecture d'une archive)
  const lignes = lonelog && !m.jet ? analyserTexte(m.texte) : []; // lignes reconnues (mode Lonelog)
  const reconnu = lignes.some((l) => l.type !== 'texte'); // au moins un symbole Lonelog
  const ligne = document.createElement('div'); ligne.className = `chat-msg chat-${m.qui.type}${m.jet ? ' chat-jet' : ''}${m.prive ? ' chat-prive' : ''}${suite || seulesActions ? ' chat-suite' : ''}${reconnu ? ' chat-ll' : ''}${lignes.length === 1 && lignes[0].type === 'scene' ? ' chat-ll-scene' : ''}`;
  const teinte = (m.qui.type === 'perso' || m.qui.type === 'pnj') ? (teinteDe(m.qui) ?? (m.qui.persoId ? teinteDePerso(m.qui.persoId) : undefined)) : undefined; // couleur du personnage (celle de son jeton)
  if (teinte !== undefined) ligne.style.setProperty('--teinte', String(teinte));
  if (ligne.classList.contains('chat-ll-scene')) { ligne.append(ligneLonelog(lignes[0])); if (menu) ligne.append(bouton()); return ligne; } // une scène est un séparateur : pas d'en-tête
  const proprio = teinte !== undefined ? { nom: nomSansDoublon(m.qui.nom), teinte, pnj: m.qui.type === 'pnj' } : undefined; // pour afficher le nom derrière un @
  const tete = document.createElement('div'); tete.className = 'chat-tete';
  const nom = document.createElement('span'); nom.className = 'chat-nom'; nom.textContent = nomSansDoublon(m.qui.nom); if (teinte !== undefined) nom.style.color = `hsl(${teinte} 55% 72%)`;
  const heure = document.createElement('span'); heure.className = 'chat-heure'; heure.textContent = heureMessage(m.t);
  tete.append(nom, heure);
  if (m.prive) { const pv = document.createElement('span'); pv.className = 'chat-heure chat-modifie'; pv.textContent = '(table joueur : toi seul)'; tete.append(pv); } // jet fait sur la table des joueurs
  if (m.modifie) { const mo = document.createElement('span'); mo.className = 'chat-heure chat-modifie'; mo.textContent = '(modifié)'; tete.append(mo); }
  if (menu) tete.append(bouton());
  if (!suite && !seulesActions) ligne.append(tete); else if (menu) ligne.append(bouton()); // une suite n'a pas d'en-tête (le menu ⋯ reste accessible)
  if (m.jet) {
    if (lonelog) { const sy = document.createElement('span'); sy.className = 'll-sym'; sy.textContent = 'd:'; tete.insertBefore(sy, heure); } // un jet est une ligne d:
    if (m.jet.verdict) ligne.classList.add('chat-auto');
    for (const l of m.jet.lignes) { const d = document.createElement('div'); d.className = 'chat-detail'; d.textContent = l; ligne.append(d); }
    if (m.jet.des) { // une pastille par dé
      const zone = document.createElement('div'); zone.className = 'chat-des';
      for (const p of m.jet.des) { const b = document.createElement('span'); b.className = `chat-de${p.genre === 'destin' ? ' destin' : ''}${p.ecarte ? ' ecarte' : ''}`; b.textContent = p.texte; zone.append(b); }
      ligne.append(zone);
    }
    if (m.jet.verdict) { const v = document.createElement('div'); v.className = `chat-verdict ${m.jet.verdict.ok ? 'ok' : 'bad'}`; v.textContent = lonelog ? `-> ${m.jet.verdict.texte}` : m.jet.verdict.texte; ligne.append(v); }
    const t = document.createElement('div'); t.className = 'chat-total'; t.textContent = `Total : ${m.jet.total}`; ligne.append(t);
  } else if (reconnu) {
    for (const l of lignes) ligne.append(ligneLonelog(l, proprio)); // lignes Lonelog mises en forme
  } else {
    const c = document.createElement('div'); c.className = 'chat-corps'; c.textContent = m.texte; ligne.append(c);
  }
  return ligne;
}
