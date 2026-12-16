// Fiche de personnage de L'Anneau Unique en grand : même disposition que la page 1 de la feuille officielle (identité, trois attributs avec leurs
// compétences, combat, récompenses et vertus, suivi de jeu, attirail de guerre). Tout est modifiable ; chaque changement est enregistré.
// La logique (SR, charge) est dans src/pj/anneau.ts ; ici, uniquement le DOM. Tout texte passe par textContent ou .value.
import { chargeAttirail, NOM_MAX, srAttribut, type FicheAnneau } from '../pj/anneau'; // fiche
import { ATTRIBUTS, COMBAT, COMPETENCES, CULTURES, GARANTS, VOCATIONS, type Attr } from '../pj/anneauDonnees'; // listes
import { el } from './dom'; // éléments

// Options : la fiche et la fonction qui l'enregistre.
export interface OptionsFiche { fiche: FicheAnneau; enregistrer: (f: FicheAnneau) => void }

// Ouvre la fiche en grand. Rend une promesse résolue à la fermeture.
export function ouvrirFiche(o: OptionsFiche): Promise<void> {
  return new Promise((fini) => {
    const f: FicheAnneau = o.fiche; // la fiche éditée (modifiée sur place puis enregistrée)
    const rafraichir: (() => void)[] = []; // recalculs des valeurs affichées
    let minuteur: number | undefined; // enregistrement différé
    // Enregistre (différé de 300 ms pour ne pas écrire à chaque touche).
    const changer = (): void => {
      f.modifie = Date.now(); // date
      window.clearTimeout(minuteur); // annule le précédent
      minuteur = window.setTimeout(() => o.enregistrer(f), 300); // programme
      for (const r of rafraichir) r(); // recalcule l'affichage
    };

    const d = el('dialog', 'visionneuse fiche'); // boîte plein écran
    const tete = el('div', 'visionneuse-tete'); // titre + fermer
    const titre = el('input', 'visionneuse-titre'); // nom du héros
    titre.type = 'text'; titre.maxLength = NOM_MAX; titre.value = f.nom; titre.setAttribute('aria-label', 'Nom du personnage');
    titre.addEventListener('input', () => { f.nom = titre.value.trim() === '' ? f.nom : titre.value.slice(0, NOM_MAX); changer(); }); // nom jamais vide
    titre.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); titre.blur(); } });
    const fermer = el('button', 'btn btn-primary', 'Fermer'); fermer.type = 'button'; fermer.autofocus = true; // le focus évite le champ du nom (pas de clavier à l'ouverture sur téléphone)
    fermer.addEventListener('click', () => d.close());
    tete.append(titre, fermer);
    const page = el('div', 'fiche-page'); // zone qui défile

    // Étiquette + champ texte.
    const texte = (nom: string, lire: () => string, ecrire: (v: string) => void, liste?: string[]): HTMLLabelElement => {
      const l = el('label', 'fiche-champ'); l.append(el('span', '', nom)); // étiquette
      const i = el('input', 'champ'); i.type = 'text'; i.maxLength = 200; i.value = lire(); // saisie
      if (liste) { const id = `dl-${Math.random().toString(36).slice(2, 8)}`; const dl = el('datalist', ''); dl.id = id; for (const x of liste) { const op = el('option', ''); op.value = x; dl.append(op); } i.setAttribute('list', id); l.append(dl); } // suggestions libres
      i.addEventListener('input', () => { ecrire(i.value); changer(); });
      l.append(i); return l;
    };
    // Étiquette + zone de texte longue.
    const zone = (nom: string, lire: () => string, ecrire: (v: string) => void, lignes = 4): HTMLLabelElement => {
      const l = el('label', 'fiche-champ'); l.append(el('span', '', nom));
      const t = el('textarea', 'champ'); t.rows = lignes; t.maxLength = 2000; t.value = lire();
      t.addEventListener('input', () => { ecrire(t.value); changer(); });
      l.append(t); return l;
    };
    // Étiquette + nombre entier.
    const nombre = (nom: string, lire: () => number, ecrire: (v: number) => void, min = 0, max = 99): HTMLLabelElement => {
      const l = el('label', 'fiche-champ fiche-nombre'); l.append(el('span', '', nom));
      const i = el('input', 'champ'); i.type = 'number'; i.inputMode = 'numeric'; i.min = String(min); i.max = String(max); i.value = String(lire());
      i.addEventListener('input', () => { const n = Math.round(Number(i.value)); if (Number.isFinite(n)) { ecrire(Math.min(max, Math.max(min, n))); changer(); } });
      l.append(i); return l;
    };
    // Valeur calculée (lecture seule).
    const calcule = (nom: string, lire: () => string, aide = ''): HTMLElement => {
      const b = el('div', 'fiche-champ fiche-calcule'); b.append(el('span', '', nom));
      const v = el('strong', '', lire()); if (aide) v.title = aide; b.append(v);
      rafraichir.push(() => { v.textContent = lire(); }); return b;
    };
    // Rangée de 6 losanges : toucher le n-ième met le rang à n ; retoucher le rang actuel l'abaisse d'un cran.
    const losanges = (lire: () => number, ecrire: (v: number) => void, nom: string): HTMLElement => {
      const r = el('div', 'fiche-rangs'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', `Rang de ${nom}`);
      const bs: HTMLButtonElement[] = [];
      const dessiner = (): void => bs.forEach((b, i) => { const plein = i < lire(); b.textContent = plein ? '◆' : '◇'; b.setAttribute('aria-pressed', String(plein)); });
      for (let n = 1; n <= 6; n++) {
        const b = el('button', 'fiche-losange'); b.type = 'button'; b.setAttribute('aria-label', `${nom} rang ${n}`);
        b.addEventListener('click', () => { ecrire(lire() === n ? n - 1 : n); dessiner(); changer(); });
        bs.push(b); r.append(b);
      }
      dessiner(); return r;
    };
    const bloc = (titreBloc: string, ...enfants: HTMLElement[]): HTMLElement => { const s = el('section', 'fiche-bloc'); s.append(el('h3', 'fiche-h', titreBloc), ...enfants); return s; }; // bloc titré

    // — Identité (en-tête de la feuille) —
    const culture = el('label', 'fiche-champ'); culture.append(el('span', '', 'Culture héroïque'));
    const choixCulture = el('select', 'champ'); const vide = el('option', '', '—'); vide.value = ''; choixCulture.append(vide);
    for (const c of CULTURES) { const op = el('option', '', c.nom); op.value = c.id; choixCulture.append(op); }
    choixCulture.value = f.culture; choixCulture.addEventListener('change', () => { f.culture = choixCulture.value; changer(); });
    culture.append(choixCulture);
    const identite = el('div', 'fiche-identite');
    identite.append(
      culture, texte('Avantage culturel', () => f.avantage, (v) => { f.avantage = v; }), texte('Vocation', () => f.vocation, (v) => { f.vocation = v; }, VOCATIONS.map((v) => v.nom)),
      texte('Âge', () => f.age, (v) => { f.age = v; }), texte('Garant', () => f.garant, (v) => { f.garant = v; }, GARANTS.map((g) => g.nom)), texte('Voie de l’Ombre', () => f.voieOmbre, (v) => { f.voieOmbre = v; }),
      texte('Niveau de vie', () => f.niveauVie, (v) => { f.niveauVie = v; }, ['Pauvre', 'Modeste', 'Courant', 'Prospère', 'Riche', 'Très riche']), nombre('Trésor', () => f.tresor, (v) => { f.tresor = v; }, 0, 99999),
      texte('Particularités', () => f.particularites, (v) => { f.particularites = v; }), texte('Défauts', () => f.defauts, (v) => { f.defauts = v; }),
    );

    // — Trois colonnes : attribut + dérivées + compétences —
    const derivees: Record<Attr, HTMLElement> = {
      corps: nombre('Endurance max', () => f.enduranceMax, (v) => { f.enduranceMax = v; }, 0, 200),
      coeur: nombre('Espoir max', () => f.espoirMax, (v) => { f.espoirMax = v; }, 0, 200),
      esprit: nombre('Parade', () => f.parade, (v) => { f.parade = v; }, 0, 50),
    };
    const colonnes = el('div', 'fiche-colonnes');
    for (const a of ATTRIBUTS) {
      const col = el('section', 'fiche-colonne');
      col.append(el('h3', 'fiche-h fiche-h-grand', a.nom));
      const haut = el('div', 'fiche-attribut');
      haut.append(nombre('Valeur', () => f.attributs[a.id], (v) => { f.attributs[a.id] = v; }, 0, 20), calcule('SR', () => String(srAttribut(f, a.id)), '20 − valeur (± Habileté)'), derivees[a.id]);
      col.append(haut);
      if (a.id === 'coeur') col.append(el('h4', 'fiche-h2', 'Compétences'));
      else col.append(el('h4', 'fiche-h2', ' '));
      for (const c of COMPETENCES.filter((x) => x.attr === a.id)) {
        const ligne = el('div', 'fiche-comp');
        const fav = el('input', 'fiche-fav'); fav.type = 'checkbox'; fav.checked = f.competences[c.id]?.favorite === true; fav.title = 'Compétence favorite'; fav.setAttribute('aria-label', `${c.nom} favorite`);
        fav.addEventListener('change', () => { const k = f.competences[c.id]; if (k) k.favorite = fav.checked; changer(); });
        const rang = (): number => f.competences[c.id]?.rang ?? 0;
        ligne.append(fav, el('span', 'fiche-comp-nom', c.nom), losanges(rang, (v) => { const k = f.competences[c.id]; if (k) k.rang = v; }, c.nom));
        col.append(ligne);
      }
      if (a.id === 'corps') { // compétences de combat sous la colonne du Corps, comme sur la feuille
        col.append(el('h4', 'fiche-h2', 'Compétences de combat'));
        for (const c of COMBAT) { const ligne = el('div', 'fiche-comp'); ligne.append(el('span', 'fiche-fav-vide', ''), el('span', 'fiche-comp-nom', c.nom), losanges(() => f.combat[c.id] ?? 0, (v) => { f.combat[c.id] = v; }, c.nom)); col.append(ligne); }
      }
      if (a.id === 'coeur') col.append(el('h4', 'fiche-h2', 'Récompenses'), nombre('Vaillance', () => f.vaillance, (v) => { f.vaillance = v; }, 0, 6), zone('Récompenses', () => f.recompenses, (v) => { f.recompenses = v; }, 5));
      if (a.id === 'esprit') col.append(el('h4', 'fiche-h2', 'Vertus'), nombre('Sagesse', () => f.sagesse, (v) => { f.sagesse = v; }, 0, 6), zone('Vertus', () => f.vertus, (v) => { f.vertus = v; }, 5));
      colonnes.append(col);
    }

    // — Colonne de droite : points, suivi, états, équipement de voyage —
    const suivi = el('div', 'fiche-suivi');
    const chargeTotale = (): number => chargeAttirail(f) + f.fatigue; // charge de l'attirail + fatigue
    const avis = el('p', 'fiche-avis'); // rappel des règles (Épuisé, Mélancolique)
    const majAvis = (): void => {
      const m: string[] = []; // alertes
      if (f.enduranceMax > 0 && f.enduranceActuelle <= chargeTotale()) m.push('Endurance ≤ Charge : Épuisé.');
      if (f.espoirMax > 0 && f.espoirActuel <= f.ombre) m.push('Espoir ≤ Ombre : Mélancolique.');
      avis.textContent = m.join(' '); avis.hidden = m.length === 0;
    };
    rafraichir.push(majAvis);
    suivi.append(
      el('h3', 'fiche-h', 'Suivi de jeu'),
      nombre("Points d'aventure", () => f.pointsAventure, (v) => { f.pointsAventure = v; }, 0, 9999), nombre('Points de progression', () => f.pointsProgression, (v) => { f.pointsProgression = v; }, 0, 9999), nombre('Points de Communauté', () => f.pointsCommunaute, (v) => { f.pointsCommunaute = v; }, 0, 99),
      nombre('Endurance actuelle', () => f.enduranceActuelle, (v) => { f.enduranceActuelle = v; }, 0, 200), calcule('Charge (attirail + fatigue)', () => String(chargeTotale()), 'Armes, armure, casque, bouclier + Fatigue'), nombre('Fatigue', () => f.fatigue, (v) => { f.fatigue = v; }, 0, 99),
      nombre('Espoir actuel', () => f.espoirActuel, (v) => { f.espoirActuel = v; }, 0, 200), nombre('Ombre', () => f.ombre, (v) => { f.ombre = v; }, 0, 99), texte('Séquelles', () => f.sequelles, (v) => { f.sequelles = v; }),
      avis,
    );
    const etats = el('div', 'fiche-etats'); etats.append(el('h4', 'fiche-h2', 'États'));
    const etat = (nom: string, lire: () => boolean, ecrire: (v: boolean) => void): HTMLLabelElement => { const l = el('label', 'fiche-etat'); const c = el('input', ''); c.type = 'checkbox'; c.checked = lire(); c.addEventListener('change', () => { ecrire(c.checked); changer(); }); l.append(c, document.createTextNode(` ${nom}`)); return l; };
    etats.append(etat('Épuisé', () => f.epuise, (v) => { f.epuise = v; }), etat('Mélancolique', () => f.melancolique, (v) => { f.melancolique = v; }), etat('Blessé', () => f.blesse, (v) => { f.blesse = v; }), texte('Blessure', () => f.blessure, (v) => { f.blessure = v; }));
    const droite = el('aside', 'fiche-droite'); droite.append(suivi, etats, zone('Équipement de voyage', () => f.equipement, (v) => { f.equipement = v; }, 6));

    // — Attirail de guerre —
    const armes = el('div', 'fiche-armes'); armes.append(...['Arme', 'Dégâts', 'Blessure', 'Charge', 'Notes'].map((t) => el('span', 'fiche-armes-tete', t)));
    f.armes.forEach((a, i) => {
      for (const [cle, lib, max] of [['nom', 'Arme', 60], ['degats', 'Dégâts', 12], ['blessure', 'Blessure', 12], ['charge', 'Charge', 12], ['notes', 'Notes', 120]] as const) {
        const c = el('input', 'champ'); c.type = 'text'; c.maxLength = max; c.value = a[cle]; c.setAttribute('aria-label', `${lib} (ligne ${i + 1})`);
        c.addEventListener('input', () => { a[cle] = c.value; changer(); }); armes.append(c);
      }
    });
    const protections = el('div', 'fiche-protections');
    const ligneProt = (nom: string, p: { nom: string; charge: string } & Record<string, string>, cle: 'protection' | 'parade', libelle: string): void => {
      const l = el('div', 'fiche-prot'); l.append(el('strong', '', nom));
      for (const [k, lib, max] of [['nom', 'Nom', 60], [cle, libelle, 12], ['charge', 'Charge', 12]] as const) {
        const c = el('input', 'champ'); c.type = 'text'; c.maxLength = max; c.value = p[k] ?? ''; c.placeholder = lib; c.setAttribute('aria-label', `${nom} : ${lib}`);
        c.addEventListener('input', () => { p[k] = c.value; changer(); }); l.append(c);
      }
      protections.append(l);
    };
    ligneProt('Armure', f.armure, 'protection', 'Protection'); ligneProt('Casque', f.casque, 'protection', 'Protection'); ligneProt('Bouclier', f.bouclier, 'parade', 'Parade');
    const attirail = el('div', 'fiche-attirail'); attirail.append(bloc('Attirail de guerre', armes), bloc('Protections', protections));

    // Disposition : colonnes + droite côte à côte sur grand écran (voir pj.css).
    const grille = el('div', 'fiche-grille'); grille.append(bloc('Identité', identite), colonnes, droite, attirail);
    page.append(grille);
    d.append(tete, page); document.body.append(d);
    for (const r of rafraichir) r(); // premier calcul
    d.addEventListener('close', () => { window.clearTimeout(minuteur); o.enregistrer(f); d.remove(); fini(); }); // enregistre à la fermeture
    d.showModal();
  });
}
