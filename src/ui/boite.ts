// La « boîte de choses » : le menu de gauche est un classeur où tout est rangé. Chaque section (Personnages, Fiche personnage,
// Carnets, Oracles) se déplie en sous-menu. Toucher une ligne l'ouvre en gros plan ; la glisser sur la table la pose (consultable en zoomant).
import { carnetOuvrir } from '../screens/lonelog'; // carnets
import { oracleOuvrir } from '../screens/oracles'; // oracles
import { brpBasculerPnj, brpListe, brpOuvrir } from '../screens/brp'; // fiches BRP
import { characterBasculerPnj, characterOuvrir } from '../screens/characters'; // fiches de l'Anneau Unique
import { eclairerTable, entreesPerso, entreesPieces, poserChoseEcran, surLaTable, tableVisible, type Chose } from '../screens/table'; // dépôt sur la table
import { loadJson, saveJson } from '../state/storage'; // mémoire locale
import { byId, all } from './dom'; // éléments
import { closeDrawer, currentScreen, showScreen } from './nav'; // navigation
import { showToast } from './toast'; // messages
import { ouvrirFenetre } from './fenetres'; // fenêtres flottantes
import { COTE_PORTRAIT, carreCentral, clePortrait, nettoyerPortraits, type Portraits } from '../table/portraits'; // portraits
import type { ScreenId } from '../state/settings'; // écrans

// Une ligne de la boîte.
interface Rangee {
  portrait?: string; // clé du portrait (jeu:identifiant), pour les personnages
  cle: string; // identité stable (pour savoir si la liste a changé)
  titre: string; // nom
  sous: string; // petite ligne
  ouvrir: () => void; // gros plan
  chose: Chose; // ce qu'on dépose sur la table
  pnj?: { est: boolean; basculer: () => void }; // pastille PJ / PNJ (fiches de personnage seulement)
}

// Une section dépliable : l'entrée du menu à laquelle elle se rattache, et ses lignes.
interface Section {
  ecran: ScreenId; // entrée du menu (data-screen)
  vide: string; // phrase quand il n'y a rien
  rangees: () => Rangee[]; // lignes à afficher
}

const TITRES: Partial<Record<ScreenId, string>> = { characters: 'Personnage', fiche: 'Personnage BRP', perso: 'Fiche personnage', lonelog: 'Carnet', oracles: 'Oracle' }; // titres des fenêtres

// Ouvre un écran « en gros plan » ; si on vient de la table, Retour y ramène.
// Depuis la table : fenêtre flottante par-dessus la table (la table reste visible). Ailleurs : plein écran.
function gros(ecran: ScreenId): void {
  if (currentScreen() === 'table') { ouvrirFenetre(ecran, TITRES[ecran] ?? 'Fenêtre'); return; } // fenêtre flottante
  showScreen(ecran, null); // plein écran
}

const SECTIONS: Section[] = [
  { // fiches de l'Anneau Unique
    ecran: 'characters', vide: 'Aucune fiche : crée-en une.',
    rangees: () => entreesPerso().filter((e) => e.jeu === 'tor' && !e.copie).map((e) => ({
      cle: `tor:${e.persoId}:${e.nom}:${e.pnj}`, portrait: clePortrait('tor', e.persoId), titre: e.nom, sous: e.sous, chose: { sorte: 'perso', e },
      ouvrir: () => { if (characterOuvrir(e.persoId)) gros('characters'); },
      pnj: { est: e.pnj, basculer: () => { characterBasculerPnj(e.persoId); } },
    })),
  },
  { // fiches BRP
    ecran: 'perso', vide: 'Aucune fiche : crée-en une dans « Personnages BRP ».',
    rangees: () => entreesPerso().filter((e) => e.jeu === 'brp' && !e.copie).map((e) => ({
      cle: `brp:${e.persoId}:${e.nom}:${e.pnj}`, portrait: clePortrait('brp', e.persoId), titre: e.nom, sous: e.sous, chose: { sorte: 'perso', e },
      ouvrir: () => { const c = brpListe().find((x) => x.id === e.persoId); if (c) { brpOuvrir(c); gros('fiche'); } },
      pnj: { est: e.pnj, basculer: () => { brpBasculerPnj(e.persoId); } },
    })),
  },
  { // carnets Lonelog
    ecran: 'lonelog', vide: 'Aucun carnet : crées-en un.',
    rangees: () => entreesPieces().filter((e) => e.source === 'carnet').map((e) => ({
      cle: `carnet:${e.refId}:${e.nom}`, titre: e.nom, sous: e.sous, chose: { sorte: 'piece', e },
      ouvrir: () => { if (carnetOuvrir(e.refId)) gros('lonelog'); },
    })),
  },
  { // oracles
    ecran: 'oracles', vide: 'Aucun oracle.',
    rangees: () => entreesPieces().filter((e) => e.source === 'oracle').map((e) => ({
      cle: `oracle:${e.refId}:${e.nom}`, titre: e.nom, sous: e.sous, chose: { sorte: 'piece', e },
      ouvrir: () => { if (oracleOuvrir(e.refId)) gros('oracles'); },
    })),
  },
];

// Crée un élément avec du texte (toujours en textContent, jamais d'innerHTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); // nouvel élément
  if (classe) e.className = classe; // classe CSS
  if (texte !== undefined) e.textContent = texte; // texte sûr
  return e;
}

const replies = new Map<ScreenId, boolean>(); // section dépliée ou non
let signatures = new Map<ScreenId, string>(); // ce qui est affiché, section par section
const zones = new Map<ScreenId, HTMLElement>(); // contenu de chaque sous-menu

// Mémorise l'état plié / déplié.
function sauverPlis(): void {
  saveJson('boite.plis', Object.fromEntries([...replies].map(([k, v]) => [k, v]))); // écrit
}

// Glisser-déposer d'une ligne vers la table (souris ou doigt, n'importe où sur la ligne). Un simple toucher ouvre en gros plan.
// Sur téléphone, le tiroir se referme dès que la chose est saisie : elle reste en main jusqu'au dépôt.
export function brancherGlisse(ligne: HTMLElement, r: Rangee): void {
  ligne.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return; // clic gauche seulement
    if ((ev.target as HTMLElement).closest('.boite-pnj')) return; // la pastille a son propre clic
    ev.preventDefault(); // pas de sélection
    ev.stopPropagation(); // la table ne bouge pas
    ligne.setPointerCapture(ev.pointerId); // suit le pointeur partout
    const fantome = el('div', 'tb-pj-fantome', r.titre); // étiquette qui suit le doigt
    document.body.append(fantome); // au-dessus de tout
    const x0 = ev.clientX; const y0 = ev.clientY; // départ
    let parcouru = 0; // distance maximale
    let sur = false; // au-dessus de la table
    let ferme = false; // le tiroir a déjà été refermé pour ce glisser
    const suivre = (m: PointerEvent): void => {
      parcouru = Math.max(parcouru, Math.hypot(m.clientX - x0, m.clientY - y0)); // distance
      if (!ferme && parcouru > 8) { ferme = true; closeDrawer(); } // téléphone : le tiroir libère la table
      fantome.style.left = `${m.clientX}px`; // sous le pointeur
      fantome.style.top = `${m.clientY}px`; // idem
      sur = surLaTable(m.clientX, m.clientY); // sur la table ?
      eclairerTable(sur && parcouru > 8); // la table s'éclaire
    };
    suivre(ev); // première place
    const fini = (f: PointerEvent): void => {
      if (f.pointerId !== ev.pointerId) return; // pas notre doigt
      ligne.removeEventListener('pointermove', suivre); // retire
      ligne.removeEventListener('pointerup', fini); // retire
      ligne.removeEventListener('pointercancel', fini); // retire
      fantome.remove(); // disparaît
      eclairerTable(false); // plus d'éclairage
      if (f.type !== 'pointerup') return; // interrompu : rien
      if (parcouru <= 8) { r.ouvrir(); return; } // simple toucher : gros plan
      if (!tableVisible()) { showToast('Ouvre la Table de jeu pour y poser cette chose.', 'error'); return; } // pas de table sous la main
      if (!sur) { showToast('Lâche la chose sur la table.', 'error'); return; } // lâchée ailleurs
      poserChoseEcran(r.chose, f.clientX, f.clientY); // pose là
    };
    ligne.addEventListener('pointermove', suivre); // suit
    ligne.addEventListener('pointerup', fini); // lâché
    ligne.addEventListener('pointercancel', fini); // interrompu
  });
  ligne.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.ouvrir(); } // clavier : gros plan
  });
}

// Dessine une section si son contenu a changé.
function dessiner(s: Section, force = false): void {
  const zone = zones.get(s.ecran);
  if (!zone) return; // pas montée
  const rangees = s.rangees(); // lignes
  const sig = rangees.map((r) => r.cle).join('|'); // empreinte
  if (!force && signatures.get(s.ecran) === sig) return; // rien n'a changé
  signatures.set(s.ecran, sig); // retenue
  zone.replaceChildren(); // vide
  if (!rangees.length) { zone.append(el('p', 'tb-pj-vide', s.vide)); return; } // rien à ranger
  for (const r of rangees) {
    const ligne = el('div', 'tb-pj-ligne boite-ligne'); // une ligne par chose
    ligne.tabIndex = 0; // au clavier aussi
    ligne.setAttribute('role', 'button'); // rôle
    const poignee = el('span', 'tb-pj-poignee', '⠿'); // repère de glisser
    poignee.setAttribute('aria-hidden', 'true'); // décoratif
    const texte = el('span', 'tb-pj-texte'); // nom et sous-titre
    texte.append(el('strong', undefined, r.titre), el('small', undefined, r.sous)); // textes bruts
    ligne.append(poignee, texte); // assemblé
    if (r.pnj) {
      const p = el('button', 'boite-pnj', r.pnj.est ? 'PNJ' : 'PJ'); // pastille
      p.type = 'button'; // pas un envoi de formulaire
      p.setAttribute('aria-pressed', String(r.pnj.est)); // état
      p.title = r.pnj.est ? 'PNJ : chaque glissement sur la table en fait une photocopie. Toucher pour en faire un PJ.' : 'PJ : une seule carte sur la table. Toucher pour en faire un PNJ (photocopié à chaque glissement).'; // aide
      const bascule = r.pnj.basculer; // action
      p.addEventListener('click', (e) => { e.stopPropagation(); bascule(); dessiner(s, true); }); // bascule et redessine
      ligne.append(p); // pastille
    }
    ligne.title = `Toucher : ouvrir. Glisser sur la table : poser « ${r.titre} ».`; // aide
    brancherGlisse(ligne, r); // glisser-déposer
    zone.append(ligne); // ajouté
  }
}

// Les personnages joueurs (ni PNJ ni photocopie), en rangées prêtes à ouvrir ou à poser.
function rangeesJoueurs(): Rangee[] {
  return SECTIONS.filter((s) => s.ecran === 'characters' || s.ecran === 'perso').flatMap((s) => s.rangees()).filter((r) => r.pnj?.est === false); // PJ seulement
}

let signaturePortraits = ''; // portraits affichés
let images: Portraits = nettoyerPortraits(loadJson('table.portraits')); // images des médaillons

// Choisit une image, la découpe au carré central, la réduit (128 px, JPEG) et la garde pour ce personnage.
function choisirImage(cle: string): void {
  const champ = document.createElement('input'); champ.type = 'file'; champ.accept = 'image/*'; // sélecteur de fichier
  champ.addEventListener('change', () => {
    const f = champ.files?.[0]; if (!f) return; // rien choisi
    void createImageBitmap(f).then((b) => {
      const c = carreCentral(b.width, b.height); // carré central
      const toile = document.createElement('canvas'); toile.width = COTE_PORTRAIT; toile.height = COTE_PORTRAIT; // petite toile
      toile.getContext('2d')?.drawImage(b, c.x, c.y, c.c, c.c, 0, 0, COTE_PORTRAIT, COTE_PORTRAIT); // découpe et réduit
      b.close(); // libère
      images = { ...images, [cle]: toile.toDataURL('image/jpeg', 0.82) }; // gardé
      saveJson('table.portraits', images); // sur l'appareil
      signaturePortraits = ''; majPortraits(); // redessine
    }).catch(() => showToast("Cette image n'a pas pu être lue.", 'error')); // illisible
  });
  champ.click(); // ouvre le sélecteur
}

// Initiales d'un nom (deux lettres au plus).
function initiales(nom: string): string {
  return nom.trim().split(/\s+/).slice(0, 2).map((m) => m.charAt(0).toUpperCase()).join('') || '?'; // « Cedric Finalrest » → « CF »
}

// Teinte stable d'après le nom (0 à 359).
function teinteDe(nom: string): number {
  let h = 0; for (const c of nom) h = (h * 31 + c.codePointAt(0)!) % 360; // petit hachage
  return h;
}

// Les médaillons des joueurs en haut de la table : toucher = gros plan, glisser = poser la fiche sur la table.
function majPortraits(): void {
  const zone = document.getElementById('tb-portraits'); // zone (absente avant le montage)
  if (!zone) return;
  const rangees = rangeesJoueurs(); // PJ
  const sig = rangees.map((r) => `${r.cle}${r.portrait && images[r.portrait] ? '+' : ''}`).join('|'); // empreinte (l'image compte)
  if (sig === signaturePortraits) return; // rien n'a changé
  signaturePortraits = sig; // retenue
  zone.replaceChildren(...rangees.map((r) => {
    const b = el('div', 'tb-portrait'); // médaillon
    b.tabIndex = 0; b.setAttribute('role', 'button'); // clavier
    b.style.setProperty('--tb-teinte', String(teinteDe(r.titre))); // couleur propre au personnage
    b.title = `${r.titre} : toucher pour ouvrir, glisser sur la table pour poser la fiche, clic droit ou double-clic pour choisir son image`; // aide
    const img = r.portrait ? images[r.portrait] : undefined; // image choisie ?
    const rond = el('span', 'tb-portrait-rond', img ? '' : initiales(r.titre)); // rond (initiales sans image)
    if (img) rond.style.backgroundImage = `url(${img})`; // image du personnage
    b.append(rond, el('span', 'tb-portrait-nom', r.titre)); // rond et nom
    const cle = r.portrait; // clé
    if (cle) { b.addEventListener('contextmenu', (e) => { e.preventDefault(); choisirImage(cle); }); b.addEventListener('dblclick', () => choisirImage(cle)); } // choisir l'image
    brancherGlisse(b, r); // même geste que la boîte
    return b;
  }));
}

// Redessine toutes les sections qui ont changé.
export function majBoite(): void {
  for (const s of SECTIONS) dessiner(s); // une par une
  majPortraits(); // médaillons de la table
}

// Monte les sous-menus sous leurs entrées du menu de gauche.
export function initBoite(): void {
  const lus = loadJson('boite.plis'); // plis mémorisés
  const plis = typeof lus === 'object' && lus !== null ? (lus as Record<string, unknown>) : {}; // objet sûr
  for (const s of SECTIONS) {
    const bouton = all<HTMLElement>('.nav-item').find((b) => b.dataset.screen === s.ecran); // entrée du menu
    const li = bouton?.closest('li'); // sa ligne
    if (!bouton || !li) continue; // absente
    replies.set(s.ecran, typeof plis[s.ecran] === 'boolean' ? plis[s.ecran] === true : s.ecran === 'oracles'); // plié si le dernier état l'était (les oracles, nombreux, le sont au départ)
    const tete = el('div', 'nav-ligne'); // entrée + chevron
    li.insertBefore(tete, bouton); // la tête prend la place de l'entrée
    const chevron = el('button', 'nav-plie'); // chevron plier / déplier
    chevron.type = 'button'; // pas un envoi de formulaire
    chevron.setAttribute('aria-label', `Déplier ou replier « ${bouton.textContent?.trim() ?? ''} »`); // nom
    tete.append(bouton, chevron); // assemblé
    const sous = el('div', 'nav-sous-liste'); // contenu
    sous.setAttribute('role', 'group'); // groupe
    li.append(sous); // sous l'entrée
    zones.set(s.ecran, sous); // retenu
    const regler = (): void => {
      const plie = replies.get(s.ecran) === true; // plié ?
      sous.hidden = plie; // montre ou cache
      chevron.textContent = plie ? '▸' : '▾'; // flèche
      chevron.setAttribute('aria-expanded', String(!plie)); // état
    };
    chevron.addEventListener('click', () => { replies.set(s.ecran, !(replies.get(s.ecran) === true)); regler(); sauverPlis(); if (replies.get(s.ecran) !== true) dessiner(s, true); }); // plie / déplie
    regler(); // état de départ
  }
  signatures = new Map(); // tout est à dessiner
  majBoite(); // première fois
  window.setInterval(() => { if (document.visibilityState === 'visible') majBoite(); }, 1500); // suit les créations et suppressions faites dans les écrans
  byId('sidebar').addEventListener('pointerenter', majBoite); // à jour dès qu'on regarde la boîte
}
