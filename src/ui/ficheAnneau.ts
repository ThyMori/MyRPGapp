// Fiche de personnage de L'Anneau Unique : la page 1 de la feuille officielle, redessinée en HTML/CSS/SVG (aucune image de la feuille n'est copiée).
// Une « feuille » de 1100 × 851 unités, mise à l'échelle de l'écran (boutons − / +), avec des zones à remplir en écriture manuscrite bleue.
// SR et charge sont calculés mais restent modifiables à la main. Chaque changement est enregistré. Tout texte passe par textContent ou .value.
import { chargeAttirail, NOM_MAX, srAttribut, type FicheAnneau } from '../pj/anneau'; // fiche
import { ATTRIBUTS, COMBAT, COMPETENCES, CULTURES, type Attr } from '../pj/anneauDonnees'; // listes
import { AIDE_ATTRIBUT, AIDE_COMPETENCE, aideLibelle } from '../pj/anneauAides'; // rappels des libellés
import { accorderTexte, type Genre } from '../pj/genre'; // accord au féminin
import { aideDe, basculer, choixDe, elements, normaliser, precisionsDe, racine, type ChampChoix } from '../pj/anneauChoix'; // listes à choix
import { el } from './dom'; // éléments
import { lancerCompetence } from './lancerFiche'; // jet d'une compétence dans le chat de la table

const L = 1100; // largeur de la feuille (unités)
const H = 851; // hauteur de la feuille

// Options : la fiche et la fonction qui l'enregistre.
export interface OptionsFiche { fiche: FicheAnneau; enregistrer: (f: FicheAnneau) => void }

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG
// Ce que rend creerFeuille : la feuille (à placer dans une boîte ou sur la table), son démarrage et sa fermeture.
export interface FeuilleAnneau { feuille: HTMLElement; demarrer: () => void; fermer: (garder?: boolean) => void }
// Options de la feuille : la fiche, son enregistrement, et l'échelle à l'écran (pour garder les bulles lisibles).
export interface OptionsFeuille { fiche: FicheAnneau; enregistrer: (f: FicheAnneau) => void; echelle: () => number; verrou?: boolean } // verrou : feuille posée sur la table (seuls Endurance/Espoir actuels et les états se changent)

// Ce qui reste modifiable sur la table : les boutons − / +, les cases d'état et la blessure.
const LIBRES = ['Épuisé', 'Mélancolique', 'Blessé', 'Blessure']; // noms accessibles des champs libres

// Construit la feuille de la fiche (1100 × 851 unités). Elle n'est pas attachée : l'appelant la place, puis appelle demarrer().
export function creerFeuille(o: OptionsFeuille): FeuilleAnneau {
    const f: FicheAnneau = o.fiche; // la fiche éditée (modifiée sur place puis enregistrée)
    const rafraichir: (() => void)[] = []; // recalculs des valeurs affichées
    let minuteur: number | undefined; // enregistrement différé
    const changer = (): void => {
      f.modifie = Date.now(); // date
      window.clearTimeout(minuteur); // annule le précédent
      minuteur = window.setTimeout(() => o.enregistrer(f), 300); // programme (300 ms : pas d'écriture à chaque touche)
      for (const r of rafraichir) r(); // recalcule l'affichage
    };
    const ac = new AbortController(); // retire les écouteurs du document à la fermeture
    const ech = (): number => o.echelle(); // échelle actuelle de la feuille à l'écran
    const feuille = el('div', 'fiche-feuille'); // la feuille (1100 × 851), réduite par transform
    feuille.style.width = `${L}px`; feuille.style.height = `${H}px`;
    // Entrée valide la case en cours (on quitte le champ) ; dans une zone multiligne : Ctrl/Cmd + Entrée valide, Entrée va à la ligne.
    feuille.addEventListener('keydown', (e) => {
      const c = e.target;
      if (e.key !== 'Enter') return;
      if (c instanceof HTMLInputElement || (c instanceof HTMLTextAreaElement && (e.ctrlKey || e.metaKey))) { e.preventDefault(); (c as HTMLElement).blur(); }
    });

    // Ajuste la taille de l'écriture pour que tout rentre (une ligne : largeur ; zone : hauteur), avec un minimum lisible.
    const ajusteurs: (() => void)[] = []; // un ajusteur par champ
    const adapter = (e: HTMLInputElement | HTMLTextAreaElement, min = 11): void => {
      const fn = (): void => {
        const base = Number(e.dataset.base ?? (e.dataset.base = String(Number.parseFloat(getComputedStyle(e).fontSize) || 20))); // taille de départ
        const zoneTexte = e instanceof HTMLTextAreaElement; // zone ou ligne
        let t = base; // taille essayée
        const trop = (): boolean => (zoneTexte ? e.scrollHeight > e.clientHeight + 1 : e.scrollWidth > e.clientWidth + 1);
        for (;;) {
          e.style.fontSize = `${t}px`; if (zoneTexte) e.style.setProperty('--lh', `${Math.max(14, Math.round(t * 1.2))}px`); // interligne qui suit la taille
          if (!trop() || t <= min) break; t -= 1; // on réduit tant que ça dépasse
        }
      };
      e.addEventListener('input', fn); ajusteurs.push(fn);
    };

    // — Outils de placement (coordonnées de la feuille) —
    const poser = <T extends HTMLElement | SVGElement>(e: T, x: number, y: number, w?: number, h?: number): T => {
      e.style.position = 'absolute'; e.style.left = `${x}px`; e.style.top = `${y}px`; if (w !== undefined) e.style.width = `${w}px`; if (h !== undefined) e.style.height = `${h}px`; feuille.append(e); return e;
    };
    const texteImprime = (t: string, x: number, y: number, classe = 'fp-lib', w?: number): HTMLElement => poser(el('span', classe, t), x, y, w); // libellé imprimé
    // Bulles et menus gardent leur taille à l'écran quel que soit le zoom de la feuille (ils annulent l'échelle de la feuille).
    const contreEchelle = (e: HTMLElement): void => { e.style.transformOrigin = '0 0'; e.style.transform = `scale(${1 / ech()})`; };
    // Rappel de règle sur un libellé : infobulle au survol (PC) et petite bulle au toucher (tactile).
    let bulle: HTMLElement | null = null; // bulle ouverte
    const fermerBulle = (): void => { bulle?.remove(); bulle = null; };
    document.addEventListener('pointerdown', (e) => { if (bulle && !(e.target instanceof HTMLElement && e.target.classList.contains('fp-aide'))) fermerBulle(); }, { capture: true, signal: ac.signal });
    const aide = (e: HTMLElement, texte: string): HTMLElement => {
      if (texte === '') return e;
      e.classList.add('fp-aide'); e.title = texte; e.tabIndex = 0; e.setAttribute('role', 'button');
      const montrer = (): void => {
        const ouverte = bulle?.dataset.pour === texte; fermerBulle(); if (ouverte) return; // retoucher ferme
        const larg = 320; // largeur à l'écran, en pixels (indépendante du zoom de la feuille)
        const x = Math.max(4, Math.min(parseFloat(e.style.left) || 0, L - larg / ech())); const y = (parseFloat(e.style.top) || 0) + 22; // sous le libellé, dans la feuille
        const b = poser(el('div', 'fp-bulle', texte), x, y, larg); b.dataset.pour = texte; bulle = b; contreEchelle(b);
      };
      e.addEventListener('click', montrer); e.addEventListener('keydown', (k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); k.stopPropagation(); montrer(); } });
      return e;
    };
    // Nom d'une compétence : toucher = lancer ses dés dans le chat de la table ; l'infobulle garde le rappel de règle.
    // Le jet n'est possible que si la feuille prend au moins 75 % de la table en largeur ou en hauteur (fiche en grand, ou fiche posée assez zoomée) ; sinon le toucher montre seulement le rappel de règle.
    const assezGrande = (): boolean => {
      if (!o.verrou) return true; // fiche ouverte en grand : plein écran
      const t = document.getElementById('table'); if (!t) return true;
      const r = feuille.getBoundingClientRect(), z = t.getBoundingClientRect();
      if (z.width > z.height && (r.width >= 0.97 * z.width || r.height >= 0.97 * z.height)) return true; // paysage : cadrée en plein écran
      return r.width * r.height >= z.width * z.height * 0.75; // la surface de la feuille à l'écran atteint au moins 75 % de celle de la table
    };
    const jet = (e: HTMLElement, id: string, texte: string): HTMLElement => {
      aide(e, texte || 'Compétence'); e.title = `${texte}${texte ? '\n' : ''}Plein écran : toucher lance les dés`; // l'aide garde la bulle de règle
      const marquer = (): void => { e.classList.toggle('fp-jet', assezGrande()); };
      e.addEventListener('pointerenter', marquer); e.addEventListener('pointerdown', marquer, true);
      e.addEventListener('click', (c) => { if (!assezGrande()) return; c.stopImmediatePropagation(); fermerBulle(); lancerCompetence(f, id); }, true); // plein écran : lance au lieu de la bulle
      e.addEventListener('keydown', (k) => { if ((k.key === 'Enter' || k.key === ' ') && assezGrande()) { k.preventDefault(); k.stopImmediatePropagation(); fermerBulle(); lancerCompetence(f, id); } }, true);
      return e;
    };
    const trait = (x: number, y: number, w: number, h: number): void => { poser(el('div', 'fp-trait'), x, y, w, h); }; // trait rouge plein
    // Champ texte manuscrit sur une ligne soulignée.
    const champ = (x: number, y: number, w: number, lire: () => string, ecrire: (v: string) => void, nom: string, max = 80): HTMLInputElement => {
      const i = el('input', 'fp-champ'); i.type = 'text'; i.maxLength = max; i.value = lire(); i.setAttribute('aria-label', nom); i.spellcheck = false;
      i.addEventListener('input', () => { ecrire(i.value); changer(); }); adapter(i); return poser(i, x, y, w, 24);
    };
    // Zone de texte manuscrite sur plusieurs lignes (lignes de la feuille en fond).
    const zone = (x: number, y: number, w: number, h: number, lire: () => string, ecrire: (v: string) => void, nom: string): HTMLTextAreaElement => {
      const t = el('textarea', 'fp-zone'); t.maxLength = 2000; t.value = lire(); t.setAttribute('aria-label', nom); t.spellcheck = false;
      t.addEventListener('input', () => { ecrire(t.value); changer(); }); adapter(t); return poser(t, x, y, w, h);
    };
    // Champ numérique (entier) : pas de flèches, lu comme un nombre.
    const nombre = (x: number, y: number, w: number, h: number, lire: () => number | string, ecrire: (v: number) => void, nom: string, max = 999, classe = 'fp-champ fp-num'): HTMLInputElement => {
      const i = el('input', classe); i.type = 'text'; i.inputMode = 'numeric'; i.maxLength = 4; i.value = String(lire()); i.setAttribute('aria-label', nom);
      i.addEventListener('input', () => { const n = Math.round(Number(i.value.replace(',', '.'))); if (i.value.trim() !== '' && Number.isFinite(n)) { ecrire(Math.min(max, Math.max(-99, n))); changer(); } else if (i.value.trim() === '') { ecrire(0); changer(); } });
      i.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const n = Math.min(max, Math.max(0, (Math.round(Number(i.value.replace(',', '.'))) || 0) + (e.key === 'ArrowUp' ? 1 : -1))); i.value = String(n); ecrire(n); changer(); } }); // ↑ ↓ : ±1 au clavier
      i.addEventListener('blur', () => { i.value = String(lire()); }); adapter(i, 9); return poser(i, x, y, w, h);
    };
    // Losange (cadre pivoté) autour d'un champ numérique placé en son centre.
    const losange = (cx: number, cy: number, c: number, _nom: string, el2: HTMLInputElement | null): void => {
      const forme = poser(el('div', 'fp-losange'), cx - c / 2, cy - c / 2, c, c); forme.setAttribute('aria-hidden', 'true'); // côté c : la pointe va à c × 0,7 du centre
      if (el2) { feuille.append(el2); el2.style.left = `${cx - c * 0.36}px`; el2.style.top = `${cy - 13}px`; el2.style.width = `${c * 0.72}px`; el2.style.height = '26px'; }
    };
    // Case à cocher carrée.
    const caseCoche = (x: number, y: number, lire: () => boolean, ecrire: (v: boolean) => void, nom: string): void => {
      const b = el('input', 'fp-case'); b.type = 'checkbox'; b.checked = lire(); b.setAttribute('aria-label', nom);
      b.addEventListener('change', () => { ecrire(b.checked); changer(); }); poser(b, x, y, 18, 18);
    };
    // Croix tracée au stylo : deux traits légèrement tremblés, différents selon le rang (n) pour ne pas être identiques.
    const croixManuscrite = (n: number): SVGSVGElement => {
      const s2 = document.createElementNS(NS, 'svg'); s2.setAttribute('class', 'fp-croix'); s2.setAttribute('viewBox', '0 0 20 20'); s2.setAttribute('aria-hidden', 'true'); // dessin décoratif
      const t = [[1, -1, 2, 1], [-1, 1, -2, 2], [2, 1, -1, -1], [-1, -2, 1, 1], [1, 2, -2, -1], [-2, 0, 1, 2]][(n - 1) % 6] as number[]; // petits décalages propres à chaque croix
      const a = document.createElementNS(NS, 'path'); a.setAttribute('d', `M${3 + t[0]!} ${3 + t[1]!} Q10 ${9 + t[2]!} ${17 + t[3]!} ${17 + t[0]!}`); // premier trait, légèrement courbe
      const b2 = document.createElementNS(NS, 'path'); b2.setAttribute('d', `M${17 + t[1]!} ${2 + t[2]!} Q${11 + t[3]!} 11 ${3 + t[0]!} ${18 + t[1]!}`); // second trait, croisé
      s2.append(a, b2); return s2; // la croix est dans le bouton, visible seulement quand le rang est atteint
    };
    // Six losanges de rang : toucher le n-ième met le rang à n ; retoucher le rang actuel l'abaisse d'un cran.
    const rangs = (x: number, y: number, lire: () => number, ecrire: (v: number) => void, nom: string): void => {
      const r = poser(el('div', 'fp-rangs'), x, y, 6 * 21, 21); r.setAttribute('role', 'group'); r.setAttribute('aria-label', `Rang de ${nom}`);
      const bs: HTMLButtonElement[] = [];
      const dessiner = (): void => bs.forEach((b, i) => { const plein = i < lire(); b.classList.toggle('plein', plein); b.setAttribute('aria-pressed', String(plein)); });
      for (let n = 1; n <= 6; n++) {
        const b = el('button', 'fp-rang'); b.type = 'button'; b.setAttribute('aria-label', `${nom} rang ${n}`); b.append(el('i', ''), croixManuscrite(n));
        b.addEventListener('click', () => { ecrire(lire() === n ? n - 1 : n); dessiner(); changer(); }); bs.push(b); r.append(b);
      }
      dessiner();
    };

    // — Papier, bandeau du haut, cadre du nom —
    const bandeau = (x: number, w: number): void => { // bandeau orné rouge (motif répété)
      const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'fp-bandeau'); s.setAttribute('width', String(w)); s.setAttribute('height', '44');
      const m = document.createElementNS(NS, 'pattern'); const idm = `m${x}`; m.setAttribute('id', idm); m.setAttribute('width', '22'); m.setAttribute('height', '22'); m.setAttribute('patternUnits', 'userSpaceOnUse');
      for (const dd of ['M3 3h16v16H3z', 'M3 3l16 16M19 3L3 19']) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', dd); m.append(p); }
      const r = document.createElementNS(NS, 'rect'); r.setAttribute('width', String(w)); r.setAttribute('height', '44'); r.setAttribute('fill', `url(#${idm})`);
      const defs = document.createElementNS(NS, 'defs'); defs.append(m); s.append(defs, r); poser(s, x, 36);
    };
    bandeau(0, 372); bandeau(728, 372);
    poser(el('div', 'fp-nom-cadre'), 366, 22, 370, 68);
    texteImprime('NOM', 535, 28, 'fp-lib fp-lib-rouge');
    const nom = champ(380, 44, 342, () => f.nom, (v) => { if (v.trim() !== '') f.nom = v.slice(0, NOM_MAX); }, 'Nom du personnage', NOM_MAX); nom.classList.add('fp-nom');
    nom.addEventListener('blur', () => { nom.value = f.nom; }); // jamais vide
    // Genre du personnage : bouton ♂ / ♀ dans le cadre du nom ; il accorde les textes déjà écrits (culture, vocation, particularités, défauts).
    const genreBtn = poser(el('button', 'fp-genre'), 698, 22, 34, 22); genreBtn.type = 'button';
    const majGenre = (): void => { const g0 = f.genre ?? 'm'; genreBtn.textContent = { m: '♂', f: '♀', n: '⚥' }[g0]; genreBtn.title = { m: 'Masculin : touche pour passer au féminin', f: 'Féminin : touche pour passer au non genré (Érudit·e)', n: 'Non genré : touche pour passer au masculin' }[g0]; genreBtn.setAttribute('aria-label', 'Genre du personnage'); };
    majGenre();
    genreBtn.addEventListener('click', () => {
      const g: Genre = { m: 'f', f: 'n', n: 'm' }[f.genre ?? 'm'] as Genre; f.genre = g; majGenre(); // bascule m → f → n → m
      f.culture = accorderTexte(f.culture, g); f.vocation = accorderTexte(f.vocation, g); f.particularites = accorderTexte(f.particularites, g); f.defauts = accorderTexte(f.defauts, g); // textes accordés (saisies libres intactes)
      for (const [lib, val] of [['Culture héroïque', f.culture], ['Vocation', f.vocation], ['Particularités', f.particularites], ['Défauts', f.defauts]] as const) { // champs de la feuille remis à jour
        const i = feuille.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${lib}"]`); if (i) { i.value = val; i.dispatchEvent(new Event('input')); }
      }
      changer();
    });

    // — En-tête —
    const decalageLib = (lib: string): number => Math.ceil(lib.length * 4.4 + 5); // place prise par le libellé imprimé (petit : 8,5 px)
    const ligneChamp = (lib: string, x: number, y: number, w: number, lire: () => string, ecrire: (v: string) => void): void => { texteImprime(lib, x, y + 11, 'fp-lib fp-lib-petit'); const c = champ(x, y, w, lire, ecrire, lib); c.style.paddingLeft = `${decalageLib(lib)}px`; }; // libellé sur la ligne, écriture à sa droite
    // Champ à choix : saisie libre + bouton ▾ qui ouvre la liste (nom + rappel de règle) ; le texte libre reste enregistré tel quel.
    let menuOuvert: HTMLElement | null = null; // menu actuellement ouvert
    const fermerMenu = (): void => { menuOuvert?.remove(); menuOuvert = null; };
    document.addEventListener('pointerdown', (e) => { if (menuOuvert && e.target instanceof Node && !menuOuvert.contains(e.target) && !(e.target instanceof HTMLElement && e.target.classList.contains('fp-fleche'))) fermerMenu(); }, { capture: true, signal: ac.signal }); // toucher ailleurs ferme
    const CHEVRON = 'M1.5 3.5 6 8l4.5-4.5'; // petit chevron (tracé SVG 12 × 12)
    // haut : si donné, le champ est une zone de plusieurs lignes (le libellé sert d'alinéa de la première ligne).
    const ligneChoix = (lib: string, x: number, y: number, w: number, type: ChampChoix, lire: () => string, ecrire: (v: string) => void, multiple = false, apres?: (nom: string) => void, haut?: number): void => {
      texteImprime(lib, x, y + 11, 'fp-lib fp-lib-petit'); // libellé discret, petit
      let c: HTMLInputElement | HTMLTextAreaElement; // le champ
      if (haut === undefined) { c = champ(x, y, w, lire, ecrire, lib); c.style.paddingLeft = `${decalageLib(lib)}px`; }
      else {
        c = zone(x, y, w, haut, lire, ecrire, lib); c.style.fontSize = '18px'; c.style.setProperty('--lh', '20px'); c.style.textIndent = `${decalageLib(lib)}px`; // départ 17 px sur lignes de 20
        c.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); c.blur(); } }); // pas de retour à la ligne : on valide
      }
      c.style.paddingRight = '20px'; // la place du chevron
      const liste = (): ReturnType<typeof choixDe> => choixDe(type, f.voieOmbre, f.genre ?? 'm'); // choix du moment (Défauts selon la voie)
      const infobulle = (): void => { c.title = aideDe(liste(), lire(), multiple); }; // rappel de règle au survol
      infobulle(); c.addEventListener('input', infobulle);
      const b = poser(el('button', 'fp-fleche'), x + w - 20, y, 20, 24); b.type = 'button'; b.setAttribute('aria-label', `Choisir : ${lib}`); // chevron collé à droite, sur la ligne du champ
      const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 12 12'); sv.setAttribute('width', '11'); sv.setAttribute('height', '11'); const tr = document.createElementNS(NS, 'path'); tr.setAttribute('d', CHEVRON); sv.append(tr); b.append(sv);
      const appliquer = (v: string): void => { c.value = v; ecrire(v); changer(); c.dispatchEvent(new Event('input')); }; // met à jour champ, fiche et taille de police
      const menuPrecision = (m: HTMLElement, nom: string, pr: { question: string; choix: string[] }): void => { // 2e étape : préciser (ex. sorte d'ennemi)
        m.replaceChildren(el('p', 'fp-question', `${nom} : ${pr.question}`));
        for (const q of pr.choix) {
          const o = el('button', 'fp-option'); o.type = 'button'; o.append(el('strong', '', q));
          o.addEventListener('click', () => { appliquer(basculer(lire(), `${nom} (${q})`)); fermerMenu(); }); m.append(o);
        }
      };
      b.addEventListener('click', () => {
        if (menuOuvert) { fermerMenu(); return; }
        const m = poser(el('div', 'fp-menu'), Math.min(x, L - 360 / ech()), y + (haut ?? 24) + 3, 350); contreEchelle(m); m.setAttribute('role', 'listbox'); menuOuvert = m; // menu sous le champ, dans la feuille
        for (const ch of liste()) {
          const o = el('button', 'fp-option'); o.type = 'button'; o.title = ch.aide; o.setAttribute('role', 'option');
          const actif = (): boolean => elements(lire()).some((e) => normaliser(racine(e)) === normaliser(ch.nom)); o.classList.toggle('actif', actif()); // ✓ si déjà écrit
          o.append(el('strong', '', ch.nom), el('span', '', ch.aide));
          o.addEventListener('click', () => {
            if (multiple) {
              const pr = precisionsDe(ch.nom);
              if (pr && !actif()) { menuPrecision(m, ch.nom, pr); return; } // à préciser avant d'ajouter
              appliquer(basculer(lire(), ch.nom)); o.classList.toggle('actif', actif()); return; // reste ouvert pour en choisir plusieurs
            }
            appliquer(ch.nom); apres?.(ch.nom); fermerMenu();
          });
          m.append(o);
        }
      });
    };
    const remplir = (nom: string): void => { // choisir une culture propose son avantage et son niveau de vie si ces cases sont vides
      const cu = CULTURES.find((k) => normaliser(k.nom) === normaliser(nom)); if (!cu) return;
      for (const [vide, champ_, val, ecrire] of [[f.avantage, 'avantage', cu.trait ? `${cu.avantage}, ${cu.trait.nom}` : cu.avantage, (v: string) => { f.avantage = v; }], [f.niveauVie, 'niveauVie', cu.niveauVie as string, (v: string) => { f.niveauVie = v; }]] as const) {
        if (vide.trim() !== '') continue; ecrire(val); const i = feuille.querySelector<HTMLInputElement>(`input[aria-label="${champ_ === 'avantage' ? 'Avantage culturel' : 'Niveau de vie'}"]`); if (i) { i.value = val; i.dispatchEvent(new Event('input')); }
      }
      changer();
    };
    ligneChoix('Culture héroïque', 40, 90, 240, 'culture', () => f.culture, (v) => { f.culture = v; }, false, remplir);
    ligneChoix('Avantage culturel', 40, 112, 240, 'avantage', () => f.avantage, (v) => { f.avantage = v; }, true, undefined, 38); // plusieurs possibles : avantage + trait de la culture
    ligneChoix('Vocation', 40, 150, 240, 'vocation', () => f.vocation, (v) => { f.vocation = v; });
    ligneChamp('Âge', 295, 90, 54, () => f.age, (v) => { f.age = v; });
    ligneChoix('Niveau de vie', 355, 90, 142, 'niveauVie', () => f.niveauVie, (v) => { f.niveauVie = v; });
    texteImprime('Trésor', 507, 88); poser(el('div', 'fp-carre'), 505, 104, 36, 36);
    nombre(505, 108, 36, 28, () => f.tresor, (v) => { f.tresor = Math.max(0, v); }, 'Trésor', 99999);
    ligneChoix('Garant', 295, 116, 202, 'garant', () => f.garant, (v) => { f.garant = v; });
    ligneChoix('Voie de l’Ombre', 295, 150, 246, 'voieOmbre', () => f.voieOmbre, (v) => { f.voieOmbre = v; });
    ligneChoix('Particularités', 557, 86, 250, 'particularites', () => f.particularites, (v) => { f.particularites = v; }, true, undefined, 40); // deux lignes, la police se réduit s'il y en a plus
    ligneChoix('Défauts', 557, 128, 250, 'defauts', () => f.defauts, (v) => { f.defauts = v; }, true, undefined, 38);
    poser(el('div', 'fp-boite'), 828, 92, 232, 170); // zone du portrait : notes libres
    zone(832, 96, 224, 162, () => f.notes, (v) => { f.notes = v; }, 'Portrait et notes');

    // — Colonnes Corps, Cœur, Esprit —
    const X0: Record<Attr, number> = { corps: 30, coeur: 295, esprit: 558 }; // bord gauche de chaque colonne
    const derivee: Record<Attr, { lib: string; lire: () => number; ecrire: (v: number) => void }> = {
      corps: { lib: 'ENDURANCE', lire: () => f.enduranceMax, ecrire: (v) => { f.enduranceMax = Math.max(0, v); } },
      coeur: { lib: 'ESPOIR', lire: () => f.espoirMax, ecrire: (v) => { f.espoirMax = Math.max(0, v); } },
      esprit: { lib: 'PARADE', lire: () => f.parade, ecrire: (v) => { f.parade = Math.max(0, v); } },
    };
    for (const a of ATTRIBUTS) {
      const x = X0[a.id];
      aide(texteImprime(a.nom.toUpperCase(), x + 60, 172, 'fp-titre fp-titre-grand'), AIDE_ATTRIBUT[a.id] ?? ''); // titre de la colonne
      // grand losange du SR, losanges Valeur (haut) et dérivée (bas)
      const sr = nombre(0, 0, 0, 0, () => srAttribut(f, a.id), (v) => { f.srAjust[a.id] = v - (20 - f.attributs[a.id]); }, `SR ${a.nom}`, 40, 'fp-champ fp-num fp-num-sr');
      losange(x + 105, 255, 100, 'SR', sr); sr.style.left = `${x + 80}px`; sr.style.top = `${242}px`; sr.style.width = '50px'; sr.style.height = '28px';
      aide(texteImprime('SR', x + 62, 283, 'fp-lib fp-lib-gras'), aideLibelle('SR'));
      const val = nombre(0, 0, 0, 0, () => f.attributs[a.id], (v) => { f.attributs[a.id] = Math.max(0, v); }, `Valeur ${a.nom}`, 20);
      losange(x + 185, 236, 48, 'Valeur', val); aide(texteImprime('VALEUR', x + 219, 230, 'fp-lib fp-lib-gras fp-valeur'), aideLibelle('VALEUR'));
      const dv = derivee[a.id];
      const der = nombre(0, 0, 0, 0, dv.lire, dv.ecrire, dv.lib, 200);
      losange(x + 185, 292, 48, dv.lib, der); aide(texteImprime(dv.lib, x + 168, 320, 'fp-lib fp-lib-gras'), aideLibelle(dv.lib));
      rafraichir.push(() => { sr.value = String(srAttribut(f, a.id)); });
      // compétences communes de la colonne
      COMPETENCES.filter((c) => c.attr === a.id).forEach((c, i) => {
        const y = 357 + i * 25;
        caseCoche(x + 12, y + 1, () => f.competences[c.id]?.favorite === true, (v) => { const k = f.competences[c.id]; if (k) k.favorite = v; }, `${c.nom} favorite`);
        jet(texteImprime(c.nom, x + 36, y + 2, 'fp-lib fp-lib-comp'), c.id, AIDE_COMPETENCE[c.id] ?? ''); trait(x + 33, y + 20, 92, 1);
        rangs(x + 125, y - 1, () => f.competences[c.id]?.rang ?? 0, (v) => { const k = f.competences[c.id]; if (k) k.rang = v; }, c.nom);
      });
    }
    texteImprime('COMPÉTENCES', 340, 330, 'fp-titre'); trait(300, 340, 36, 1); trait(480, 340, 60, 1);
    trait(30, 340, 255, 2); trait(558, 340, 250, 2); // séparations sous les attributs
    for (const x of [287, 550, 812]) trait(x, 182, 2, 482); // traits verticaux
    // compétences de combat (sous le Corps)
    trait(30, 515, 255, 2); texteImprime('COMPÉTENCES DE COMBAT', 52, 524, 'fp-titre');
    COMBAT.forEach((c, i) => {
      const y = 556 + i * 25; jet(texteImprime(c.nom, 40, y + 3, 'fp-lib fp-lib-comp'), c.id, AIDE_COMPETENCE[c.id] ?? ''); trait(36, y + 22, 92, 1);
      rangs(155, y, () => f.combat[c.id] ?? 0, (v) => { f.combat[c.id] = v; }, c.nom);
    });
    // récompenses et vertus
    trait(295, 515, 255, 2); texteImprime('RÉCOMPENSES', 302, 524, 'fp-titre'); aide(texteImprime('VAILLANCE', 470, 520, 'fp-lib fp-lib-gras'), aideLibelle('VAILLANCE'));
    const vai = nombre(0, 0, 0, 0, () => f.vaillance, (v) => { f.vaillance = Math.min(6, Math.max(0, v)); }, 'Vaillance', 6); losange(517, 551, 34, 'Vaillance', vai);
    zone(302, 566, 240, 92, () => f.recompenses, (v) => { f.recompenses = v; }, 'Récompenses');
    trait(558, 515, 250, 2); texteImprime('VERTUS', 565, 524, 'fp-titre'); aide(texteImprime('SAGESSE', 735, 520, 'fp-lib fp-lib-gras'), aideLibelle('SAGESSE'));
    const sag = nombre(0, 0, 0, 0, () => f.sagesse, (v) => { f.sagesse = Math.min(6, Math.max(0, v)); }, 'Sagesse', 6); losange(780, 551, 34, 'Sagesse', sag);
    zone(565, 566, 240, 92, () => f.vertus, (v) => { f.vertus = v; }, 'Vertus');

    // — Colonne de droite —
    const paquets: [string, number, () => number, (v: number) => void][] = [
      ["points d'aventure", 835, () => f.pointsAventure, (v) => { f.pointsAventure = Math.max(0, v); }],
      ['points de progression', 920, () => f.pointsProgression, (v) => { f.pointsProgression = Math.max(0, v); }],
      ['points de communauté', 1003, () => f.pointsCommunaute, (v) => { f.pointsCommunaute = Math.max(0, v); }],
    ];
    for (const [lib, cx, lire, ecrire] of paquets) {
      aide(texteImprime(lib, cx - 18, 280, 'fp-titre fp-titre-petit', 78), aideLibelle(lib));
      const n = nombre(0, 0, 0, 0, lire, ecrire, lib, 9999); losange(cx + 22, 338, 56, lib, n);
    }
    aide(texteImprime('ENDURANCE ACTUELLE', 838, 372, 'fp-titre fp-titre-petit', 100), aideLibelle('ENDURANCE ACTUELLE')); aide(texteImprime('ESPOIR ACTUEL', 950, 372, 'fp-titre fp-titre-petit', 100), aideLibelle('ESPOIR ACTUEL'));
    // Valeurs actuelles en grand, avec − / + juste sous le losange (un toucher = ±1, appui long = répétition ; de 0 au maximum).
    const pas = (cx: number, y: number, lire: () => number, ecrire: (v: number) => void, max: () => number, saisie: HTMLInputElement, nom: string): void => {
      const regler = (d: number): void => { const m = max(); const v = Math.min(m > 0 ? m : 999, Math.max(0, lire() + d)); ecrire(v); saisie.value = String(v); changer(); };
      for (const [d, sym, dx] of [[-1, '−', -33], [1, '+', 3]] as const) {
        const bt = poser(el('button', 'fp-pas', sym), cx + dx, y, 30, 30); bt.type = 'button'; bt.setAttribute('aria-label', `${d < 0 ? 'Diminuer' : 'Augmenter'} : ${nom}`);
        let delai: number | undefined; let boucle: number | undefined; // appui long : répète
        const stop = (): void => { window.clearTimeout(delai); window.clearInterval(boucle); };
        bt.addEventListener('pointerdown', (e) => { e.preventDefault(); stop(); regler(d); delai = window.setTimeout(() => { boucle = window.setInterval(() => regler(d), 90); }, 450); });
        for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) bt.addEventListener(ev, stop);
        bt.addEventListener('click', (e) => { if (e.detail === 0) regler(d); }); // clavier (Entrée, Espace)
        bt.addEventListener('contextmenu', (e) => e.preventDefault()); // pas de menu à l'appui long
      }
    };
    const grandes = (cx: number, lire: () => number, ecrire: (v: number) => void, max: () => number, nom: string): void => { // un losange de valeur actuelle avec son maximum et ses boutons
      const i = nombre(0, 0, 0, 0, lire, ecrire, nom, 200, 'fp-champ fp-num fp-num-grand'); losange(cx, 450, 90, nom, i);
      i.style.top = `${450 - 22}px`; i.style.height = '38px'; // un peu plus haut pour la grande police
      const mx = poser(el('span', 'fp-max'), cx - 22, 466, 44); mx.setAttribute('aria-hidden', 'true'); // « / 12 » imprimé sous la valeur
      const maj = (): void => { mx.textContent = max() > 0 ? `/ ${max()}` : ''; }; rafraichir.push(maj); maj();
      pas(cx, 518, lire, ecrire, max, i, nom);
    };
    grandes(886, () => f.enduranceActuelle, (v) => { f.enduranceActuelle = Math.max(0, v); }, () => f.enduranceMax, 'Endurance actuelle');
    grandes(996, () => f.espoirActuel, (v) => { f.espoirActuel = Math.max(0, v); }, () => f.espoirMax, 'Espoir actuel');
    aide(texteImprime('CHARGE', 906, 400, 'fp-lib fp-lib-gras'), aideLibelle('CHARGE')); aide(texteImprime('FATIGUE', 904, 497, 'fp-lib fp-lib-gras'), aideLibelle('FATIGUE'));
    const charge = nombre(0, 0, 0, 0, () => (f.chargeManuelle !== '' ? f.chargeManuelle : chargeAttirail(f) + f.fatigue), () => { /* voir plus bas */ }, 'Charge', 999);
    charge.title = 'Calculée (armes, armure, casque, bouclier + fatigue) ; tape un nombre pour la fixer, vide pour revenir au calcul';
    charge.addEventListener('input', () => { f.chargeManuelle = charge.value.trim() === '' ? '' : String(Math.max(0, Math.round(Number(charge.value)) || 0)); changer(); });
    charge.addEventListener('blur', () => { charge.value = String(f.chargeManuelle !== '' ? f.chargeManuelle : chargeAttirail(f) + f.fatigue); });
    losange(922, 432, 36, 'Charge', charge);
    rafraichir.push(() => { if (f.chargeManuelle === '' && document.activeElement !== charge) charge.value = String(chargeAttirail(f) + f.fatigue); });
    const fat = nombre(0, 0, 0, 0, () => f.fatigue, (v) => { f.fatigue = Math.max(0, v); }, 'Fatigue', 99); losange(922, 476, 36, 'Fatigue', fat);
    aide(texteImprime('OMBRE', 1022, 400, 'fp-lib fp-lib-gras'), aideLibelle('OMBRE')); aide(texteImprime('SÉQUELLES', 1010, 497, 'fp-lib fp-lib-gras'), aideLibelle('SÉQUELLES'));
    const om = nombre(0, 0, 0, 0, () => f.ombre, (v) => { f.ombre = Math.max(0, v); }, 'Ombre', 99); losange(1036, 432, 36, 'Ombre', om);
    const seq = champ(0, 0, 10, () => f.sequelles, (v) => { f.sequelles = v; }, 'Séquelles', 6); seq.classList.add('fp-sans-trait'); losange(1036, 476, 36, 'Séquelles', seq);
    trait(820, 560, 240, 2); texteImprime('ÉTATS', 915, 566, 'fp-titre');
    caseCoche(835, 593, () => f.epuise, (v) => { f.epuise = v; }, 'Épuisé'); const lEp = aide(texteImprime('Épuisé', 859, 594, 'fp-lib fp-lib-comp'), aideLibelle('Épuisé'));
    caseCoche(835, 617, () => f.melancolique, (v) => { f.melancolique = v; }, 'Mélancolique'); const lMe = aide(texteImprime('Mélancolique', 859, 618, 'fp-lib fp-lib-comp'), aideLibelle('Mélancolique'));
    rafraichir.push(() => { // un ⚠ rouge quand la règle s'applique (Endurance ≤ Charge, Espoir ≤ Ombre), au lieu d'un texte
      const ep = f.enduranceMax > 0 && f.enduranceActuelle <= (f.chargeManuelle !== '' ? Number(f.chargeManuelle) : chargeAttirail(f) + f.fatigue);
      const me = f.espoirMax > 0 && f.espoirActuel <= f.ombre;
      lEp.textContent = ep ? 'Épuisé ⚠' : 'Épuisé'; lEp.classList.toggle('fp-alerte', ep); lEp.title = aideLibelle('Épuisé') + (ep ? ' (Endurance ≤ Charge : à cocher)' : '');
      lMe.textContent = me ? 'Mélancolique ⚠' : 'Mélancolique'; lMe.classList.toggle('fp-alerte', me); lMe.title = aideLibelle('Mélancolique') + (me ? ' (Espoir ≤ Ombre : à cocher)' : '');
    });
    caseCoche(835, 641, () => f.blesse, (v) => { f.blesse = v; }, 'Blessé'); aide(texteImprime('Blessé', 859, 642, 'fp-lib fp-lib-comp'), aideLibelle('Blessé'));
    texteImprime('Blessure', 948, 594, 'fp-lib fp-lib-ital'); poser(el('div', 'fp-boite'), 944, 612, 116, 40); champ(948, 619, 108, () => f.blessure, (v) => { f.blessure = v; }, 'Blessure', 40);
    trait(820, 668, 240, 2); texteImprime('ÉQUIPEMENT DE VOYAGE', 850, 676, 'fp-titre');
    zone(832, 702, 228, 100, () => f.equipement, (v) => { f.equipement = v; }, 'Équipement de voyage');

    // — Attirail de guerre, armure, casque, bouclier —
    trait(30, 664, 778, 2); texteImprime('ATTIRAIL DE GUERRE', 40, 676, 'fp-titre');
    const COL = [40, 252, 293, 338, 376]; const LARG = [205, 38, 42, 34, 168]; // colonnes (arme, dégâts, blessure, charge, notes)
    ['Dégâts', 'Blessure', 'Charge', 'Notes'].forEach((t, i) => texteImprime(t, COL[i + 1] ?? 0, 678, 'fp-lib fp-lib-gras'));
    f.armes.forEach((a, i) => {
      const y = 698 + i * 24;
      (['nom', 'degats', 'blessure', 'charge', 'notes'] as const).forEach((cle, k) => { const c = champ(COL[k] ?? 0, y, LARG[k] ?? 40, () => a[cle], (v) => { a[cle] = v; }, `${cle} de l'arme ${i + 1}`, k === 4 ? 120 : k === 0 ? 60 : 12); c.classList.add('fp-petit'); });
    });
    trait(555, 664, 2, 160);
    texteImprime('ARMURE', 565, 676, 'fp-lib fp-lib-gras'); texteImprime('Protection', 700, 676, 'fp-lib'); texteImprime('Charge', 762, 676, 'fp-lib');
    const protec = (y: number, lib: string, p: { nom: string; charge: string } & Record<string, string>, cle: string, libCle?: string): void => {
      if (lib !== 'ARMURE') texteImprime(lib, 565, y - 12, 'fp-lib fp-lib-gras');
      if (libCle) { texteImprime(libCle, 706, y - 12, 'fp-lib'); texteImprime('Charge', 762, y - 12, 'fp-lib'); }
      const n = champ(565, y, 142, () => p.nom, (v) => { p.nom = v; }, `${lib} : nom`, 60); n.classList.add('fp-petit');
      const c1 = champ(712, y, 42, () => p[cle] ?? '', (v) => { p[cle] = v; }, `${lib} : ${cle}`, 12); c1.classList.add('fp-petit');
      const c2 = champ(760, y, 42, () => p.charge, (v) => { p.charge = v; }, `${lib} : charge`, 12); c2.classList.add('fp-petit');
    };
    protec(698, 'ARMURE', f.armure, 'protection'); protec(742, 'Casque', f.casque, 'protection'); protec(790, 'BOUCLIER', f.bouclier, 'parade', 'Parade');

    // Ornement du bas.
    poser(el('div', 'fp-pied'), 30, 826, 1040, 2);
    for (const r of rafraichir) r(); // premier calcul
    return {
      feuille,
      demarrer: () => { if (o.verrou) for (const e of feuille.querySelectorAll<HTMLElement>('input, textarea, button, select')) if (!e.classList.contains('fp-pas') && !LIBRES.includes(e.getAttribute('aria-label') ?? '')) e.inert = true; /* tout le reste est en lecture seule sur la table */ for (const a of ajusteurs) a(); for (const r of rafraichir) r(); }, // tailles ajustées et valeurs calculées (feuille attachée)
      fermer: (garder = true) => { window.clearTimeout(minuteur); if (garder) o.enregistrer(f); fermerMenu(); fermerBulle(); ac.abort(); }, // enregistre, ferme menus et bulles, retire les écouteurs
    };
}

// Ouvre la fiche en grand. Rend une promesse résolue à la fermeture.
export function ouvrirFiche(o: OptionsFiche): Promise<void> {
  return new Promise((fini) => {
    // — Cadre de la boîte : barre du haut (zoom, fermer) + zone qui défile —
    const d = el('dialog', 'visionneuse fiche-pdf'); // plein écran
    const tete = el('div', 'visionneuse-tete');
    const titreBarre = el('strong', 'fiche-barre-titre', 'Fiche — L’Anneau Unique'); // rappel
    const moins = el('button', 'btn', '−'); moins.type = 'button'; moins.setAttribute('aria-label', 'Réduire la fiche');
    const plus = el('button', 'btn', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Agrandir la fiche');
    const ajuster = el('button', 'btn', 'Ajuster'); ajuster.type = 'button';
    const fermer = el('button', 'btn btn-primary', 'Fermer'); fermer.type = 'button'; fermer.autofocus = true; // le focus évite les champs (pas de clavier à l'ouverture)
    fermer.addEventListener('click', () => d.close());
    tete.append(titreBarre, moins, plus, ajuster, fermer);
    const zoneDefile = el('div', 'fiche-defile'); // zone qui défile (en x et en y)
    const cadre = el('div', 'fiche-cadre'); // taille réelle de la feuille mise à l'échelle
    let echelle = 1; // échelle courante de la feuille dans la boîte
    const m = creerFeuille({ fiche: o.fiche, enregistrer: o.enregistrer, echelle: () => echelle }); // la feuille
    const feuille = m.feuille;
    cadre.append(feuille); zoneDefile.append(cadre); d.append(tete, zoneDefile);

    const regler = (e: number): void => { echelle = Math.min(2.5, Math.max(0.3, e)); feuille.style.transform = `scale(${echelle})`; cadre.style.width = `${L * echelle}px`; cadre.style.height = `${H * echelle}px`; };
    const ajusterLargeur = (): void => regler(Math.max(0.5, (zoneDefile.clientWidth - 16) / L)); // largeur de l'écran (0,5 au minimum : on fait défiler sur téléphone)
    moins.addEventListener('click', () => regler(echelle / 1.25)); plus.addEventListener('click', () => regler(echelle * 1.25)); ajuster.addEventListener('click', ajusterLargeur);
    document.body.append(d);
    d.addEventListener('close', () => { m.fermer(); d.remove(); fini(); });
    d.showModal();
    ajusterLargeur();
    m.demarrer(); // tailles de départ ajustées au contenu et valeurs calculées
  });
}