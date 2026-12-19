// Fiche d'adversaire / PNJ de L'Anneau Unique, ouverte en grand : une feuille de papier, écriture manuscrite bleue, mêmes couleurs que la fiche de PJ.
// Les intitulés sont les nôtres (aucun texte du livre) ; chaque changement est enregistré tout de suite.
import { LIGNES_ATTAQUES, type FicheAdversaire } from '../pj/adversaire'; // données
import { el } from './dom'; // éléments

export interface OptionsAdversaire { fiche: FicheAdversaire; enregistrer: (f: FicheAdversaire) => void }
const LIBRES = ['Endurance actuelle', 'Moral actuelle']; // seuls champs modifiables sur une fiche posée sur la table (avec les boutons − et +)

// La feuille d'adversaire (DOM), partagée par la fiche en grand et la fiche posée sur la table. `verrou` : tout est verrouillé sauf Endurance et moral actuels.
export interface FeuilleAdversaire { feuille: HTMLElement; fermer: () => void }
export function creerFeuilleAdversaire(o: OptionsAdversaire & { verrou?: boolean }): FeuilleAdversaire {
  const f = structuredClone(o.fiche); // copie de travail
  const sauver = (): void => { f.modifie = Date.now(); o.enregistrer(f); }; // enregistre à chaque changement
  const feuille = el('div', 'fa-feuille');


    // — Petits outils de saisie —
    const libelle = (t: string, classe = 'fp-lib'): HTMLElement => el('span', classe, t); // intitulé imprimé
    const texte = (v: string, nom: string, ecrire: (s: string) => void, classe = 'fp-champ', max = 120): HTMLInputElement => { // ligne manuscrite
      const i = el('input', classe); i.type = 'text'; i.maxLength = max; i.value = v; i.setAttribute('aria-label', nom); i.spellcheck = false;
      i.addEventListener('input', () => { ecrire(i.value); sauver(); }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); return i;
    };
    const nombre = (v: number, nom: string, ecrire: (n: number) => void, max = 999): HTMLInputElement => { // nombre entier, centré
      const i = el('input', 'fp-champ fa-num'); i.type = 'text'; i.inputMode = 'numeric'; i.maxLength = 3; i.value = String(v); i.setAttribute('aria-label', nom);
      i.addEventListener('input', () => { const n = Math.round(Number(i.value)); if (i.value.trim() !== '' && Number.isFinite(n)) { ecrire(Math.min(max, Math.max(0, n))); sauver(); } });
      i.addEventListener('blur', () => { i.value = i.value.trim() === '' ? '0' : String(Math.min(max, Math.max(0, Math.round(Number(i.value)) || 0))); }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); return i;
    };
    const zone = (v: string, nom: string, ecrire: (s: string) => void, lignes: number): HTMLTextAreaElement => { // zone lignée
      const t = el('textarea', 'fp-zone fa-zone'); t.maxLength = 2000; t.value = v; t.rows = lignes; t.setAttribute('aria-label', nom); t.spellcheck = false;
      t.addEventListener('input', () => { ecrire(t.value); sauver(); }); return t;
    };
    // Valeur actuelle / maximale avec − et + (touche = ±1) : Endurance, Haine ou Détermination.
    const jauge = (titre: () => string, lire: () => number, ecrire: (n: number) => void, max: () => number, ecrireMax: (n: number) => void, nom: string): HTMLElement => {
      const c = el('div', 'fa-jauge'); const t = libelle(titre(), 'fp-lib-rouge fa-titre-jauge');
      const act = nombre(lire(), `${nom} actuelle`, ecrire); const mx = nombre(max(), `${nom} maximale`, ecrireMax);
      const pas = (s: number): HTMLButtonElement => { const b = el('button', 'fp-pas fa-pas', s < 0 ? '−' : '+'); b.type = 'button'; b.setAttribute('aria-label', `${s < 0 ? 'Moins' : 'Plus'} ${nom}`); b.addEventListener('click', () => { const n = Math.min(Math.max(0, lire() + s), 999); ecrire(n); act.value = String(n); sauver(); }); return b; };
      const ligne = el('div', 'fa-ligne-jauge'); ligne.append(pas(-1), act, libelle('/', 'fp-lib'), mx, pas(1)); c.append(t, ligne);
      c.dataset.titre = nom; (c as HTMLElement & { maj?: () => void }).maj = () => { t.textContent = titre(); }; return c;
    };

    // — Cadre du nom et de la famille —
    const cadre = el('div', 'fp-nom-cadre fa-nom'); cadre.append(libelle('NOM', 'fp-lib fp-lib-rouge'), texte(f.nom, 'Nom', (s) => { if (s.trim() !== '') f.nom = s.slice(0, 60); }, 'fp-champ fp-nom', 60));
    const famille = el('div', 'fa-bloc'); famille.append(libelle('Sorte d’adversaire'), texte(f.famille, 'Sorte d’adversaire', (s) => { f.famille = s; }, 'fp-champ', 60));
    const traits = el('div', 'fa-bloc fa-large'); traits.append(libelle('Particularités'), texte(f.traits, 'Particularités', (s) => { f.traits = s; }, 'fp-champ', 120));
    const niveau = el('div', 'fa-niveau'); const losange = el('div', 'fp-losange fa-losange'); losange.setAttribute('aria-hidden', 'true');
    niveau.append(libelle('NIVEAU D’ATTRIBUT', 'fp-lib fp-lib-gras'), losange, nombre(f.niveau, 'Niveau d’attribut', (n) => { f.niveau = n; }, 99)); // le nombre se superpose au losange (CSS)
    const entete = el('div', 'fa-entete'); const col = el('div', 'fa-col'); col.append(famille, traits); entete.append(col, niveau);

    // — Caractéristiques —
    const moral = (): string => (f.moral === 'haine' ? 'HAINE' : 'DÉTERMINATION'); // intitulé du moral
    const endu = jauge(() => 'ENDURANCE', () => f.enduranceActuelle, (n) => { f.enduranceActuelle = n; }, () => f.endurance, (n) => { f.endurance = n; }, 'Endurance');
    const mor = jauge(moral, () => f.moralActuel, (n) => { f.moralActuel = n; }, () => f.moralMax, (n) => { f.moralMax = n; }, 'Moral');
    const bascule = el('button', 'btn fa-bascule', f.moral === 'haine' ? 'Haine' : 'Détermination'); bascule.type = 'button'; bascule.title = 'Haine (serviteurs de l’Ombre) ou Détermination (autres adversaires)';
    bascule.addEventListener('click', () => { f.moral = f.moral === 'haine' ? 'determination' : 'haine'; bascule.textContent = f.moral === 'haine' ? 'Haine' : 'Détermination'; (mor as HTMLElement & { maj?: () => void }).maj?.(); sauver(); });
    const simple = (titre: string, champ: HTMLElement): HTMLElement => { const c = el('div', 'fa-jauge'); c.append(libelle(titre, 'fp-lib-rouge fa-titre-jauge'), champ); return c; };
    const stats = el('div', 'fa-stats');
    stats.append(endu, simple('PUISSANCE', nombre(f.puissance, 'Puissance', (n) => { f.puissance = n; }, 99)), (() => { const c = el('div', 'fa-moral'); c.append(mor, bascule); return c; })(),
      simple('PARADE', texte(f.parade, 'Parade', (s) => { f.parade = s; }, 'fp-champ fa-num', 12)), simple('ARMURE', texte(f.armure, 'Armure', (s) => { f.armure = s; }, 'fp-champ fa-num', 12)));

    // — Compétences de combat —
    const combat = el('div', 'fa-combat'); combat.append(libelle('COMPÉTENCES DE COMBAT', 'fp-lib-rouge'));
    const grille = el('div', 'fa-attaques'); for (const t of ['Arme', 'Niveau', 'Dégâts', 'Blessure', 'Propriété']) grille.append(libelle(t, 'fp-lib fa-entete-col'));
    for (let i = 0; i < LIGNES_ATTAQUES; i++) {
      const a = f.attaques[i]; if (!a) continue;
      grille.append(texte(a.arme, `Arme ${i + 1}`, (s) => { a.arme = s; }, 'fp-champ', 40), nombre(a.niveau, `Niveau de l’arme ${i + 1}`, (n) => { a.niveau = n; }, 99), texte(a.degats, `Dégâts ${i + 1}`, (s) => { a.degats = s; }, 'fp-champ fa-num', 6), texte(a.blessure, `Blessure ${i + 1}`, (s) => { a.blessure = s; }, 'fp-champ fa-num', 8), texte(a.note, `Propriété ${i + 1}`, (s) => { a.note = s; }, 'fp-champ', 40));
    }
    combat.append(grille);
    const cap = el('div', 'fa-bloc'); cap.append(libelle('CAPACITÉS REDOUTABLES', 'fp-lib-rouge'), zone(f.capacites, 'Capacités redoutables', (s) => { f.capacites = s; }, 5));
    const notes = el('div', 'fa-bloc'); notes.append(libelle('NOTES DU GARDIEN', 'fp-lib-rouge'), zone(f.notes, 'Notes', (s) => { f.notes = s; }, 4));
    feuille.append(cadre, entete, stats, combat, cap, notes);
  if (o.verrou) for (const e of feuille.querySelectorAll<HTMLElement>('input, textarea, button')) if (!e.classList.contains('fp-pas') && !LIBRES.includes(e.getAttribute('aria-label') ?? '')) e.inert = true; // fiche posée : on ne touche qu'aux points de vie et au moral
  return { feuille, fermer: () => undefined };
}

// Ouvre la fiche en grand. Rend une promesse résolue à la fermeture.
export function ouvrirAdversaire(o: OptionsAdversaire): Promise<void> {
  return new Promise((fini) => {
    const m = creerFeuilleAdversaire(o); // la feuille, modifiable
    const d = el('dialog', 'visionneuse fiche-pdf'); // plein écran, comme la fiche de PJ
    const tete = el('div', 'visionneuse-tete');
    const fermer = el('button', 'btn btn-primary', 'Fermer'); fermer.type = 'button'; fermer.autofocus = true; fermer.addEventListener('click', () => d.close());
    tete.append(el('strong', 'fiche-barre-titre', 'Adversaire — L’Anneau Unique'), fermer);
    const defile = el('div', 'fiche-defile'); defile.append(m.feuille); d.append(tete, defile);
    document.body.append(d);
    d.addEventListener('close', () => { m.fermer(); d.remove(); fini(); });
    d.showModal();
  });
}
