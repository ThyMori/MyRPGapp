// Assistant de création d'un personnage de L'Anneau Unique : suit les étapes de création du livre (culture, attributs, vocation, compétences,
// expérience, particularités, nom, équipement, vertu et récompense). Les règles et les calculs sont dans src/pj/ ; ici, uniquement le DOM.
import { creerFiche, choixVides, coutRangs, manque, pointsRestants, rangMax, rangsDeDepart, attributsChoisis, type ChoixCreation } from '../pj/anneauCreation'; // création
import {
  armePermise, ARMES, ARMURES, ATTRIBUTS, BOUCLIERS, COMBAT, COMPETENCES, culturePar, CULTURES, ENNEMIS, GARANTS, HEAUME, NIVEAUX_VIE, nomCompetence, POINTS_EXPERIENCE, RECOMPENSES, VERTUS, vocationPar, VOCATIONS,
  type Attr,
} from '../pj/anneauDonnees'; // listes
import type { FicheAnneau } from '../pj/anneau'; // fiche
import { el } from './dom'; // éléments

// Les étapes dans l'ordre : identifiant, titre.
const ETAPES: { id: string; titre: string }[] = [
  { id: 'culture', titre: '1. Culture héroïque' }, { id: 'attributs', titre: '2. Attributs' }, { id: 'vocation', titre: '3. Vocation' }, { id: 'competences', titre: '4. Compétences de départ' },
  { id: 'experience', titre: '5. Expérience acquise' }, { id: 'particularites', titre: '6. Particularités' }, { id: 'identite', titre: '7. Nom et âge' }, { id: 'equipement', titre: '8. Équipement' },
  { id: 'vertu', titre: '9. Vertu et récompense' }, { id: 'resume', titre: '10. Résumé' },
];

// Ouvre l'assistant. Rend la fiche créée, ou null si on abandonne.
export function ouvrirAssistant(nouvelId: () => string): Promise<FicheAnneau | null> {
  return new Promise((fini) => {
    const c: ChoixCreation = choixVides(); // les choix faits
    let etape = 0; // étape affichée
    let resultat: FicheAnneau | null = null; // fiche créée

    const d = el('dialog', 'visionneuse assistant'); // plein écran
    const tete = el('div', 'visionneuse-tete'); // en-tête
    const titre = el('h2', 'assistant-titre'); // titre de l'étape
    const annuler = el('button', 'btn', 'Abandonner'); annuler.type = 'button'; annuler.addEventListener('click', () => d.close());
    tete.append(titre, annuler);
    const corps = el('div', 'assistant-corps'); // contenu de l'étape
    const pied = el('div', 'assistant-pied'); // boutons
    const alerte = el('p', 'assistant-manque'); // ce qui manque
    const precedent = el('button', 'btn', 'Précédent'); precedent.type = 'button';
    const suivant = el('button', 'btn btn-primary', 'Suivant'); suivant.type = 'button';
    pied.append(alerte, precedent, suivant);
    d.append(tete, corps, pied); document.body.append(d);

    // Une carte de choix (bouton) avec titre, détail et état choisi.
    const carte = (titreC: string, detail: string, choisi: boolean, clic: () => void): HTMLButtonElement => {
      const b = el('button', 'assistant-carte' + (choisi ? ' choisi' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(choisi));
      b.append(el('strong', '', titreC)); if (detail) b.append(el('span', '', detail));
      b.addEventListener('click', clic); return b;
    };
    // Une petite pastille de choix (court libellé).
    const pastille = (texte: string, choisi: boolean, clic: () => void, desactive = false): HTMLButtonElement => {
      const b = el('button', 'assistant-pastille' + (choisi ? ' choisi' : ''), texte); b.type = 'button'; b.setAttribute('aria-pressed', String(choisi)); b.disabled = desactive; b.addEventListener('click', clic); return b;
    };
    const aide = (t: string): HTMLElement => el('p', 'assistant-aide', t); // paragraphe d'aide
    const sous = (t: string): HTMLElement => el('h3', 'fiche-h2', t); // sous-titre
    const ligne = (...x: HTMLElement[]): HTMLElement => { const r = el('div', 'assistant-ligne'); r.append(...x); return r; }; // rangée de pastilles

    // Bascule d'une valeur dans une liste bornée.
    const basculer = (liste: string[], v: string, max: number): string[] => (liste.includes(v) ? liste.filter((x) => x !== v) : liste.length < max ? [...liste, v] : [...liste.slice(1), v]);

    // — Étapes —
    const etapeCulture = (): void => {
      corps.append(aide('Le choix le plus important : la culture donne ton avantage, tes attributs possibles, tes compétences de départ et ton niveau de vie.'));
      for (const cu of CULTURES) corps.append(carte(cu.nom, `${cu.avantage} — ${cu.resume} (Niveau de vie : ${cu.niveauVie}, aventurier ${cu.age}.)`, c.culture === cu.id, () => {
        if (c.culture !== cu.id) { Object.assign(c, choixVides(), { culture: cu.id, nom: c.nom, age: c.age }); } // changer de culture repart de zéro
        rendre();
      }));
    };
    const etapeAttributs = (): void => {
      const cu = culturePar(c.culture); if (!cu) return;
      corps.append(aide('Choisis un des six sets, ou lance le dé de Maîtrise (un d6 : le résultat désigne la ligne).'));
      const de = el('button', 'btn', '🎲 Lancer le dé'); de.type = 'button';
      de.addEventListener('click', () => { c.jeuAttributs = Math.floor(Math.random() * 6); rendre(); });
      corps.append(de);
      cu.attributs.forEach((s, i) => corps.append(carte(`Dé ${i + 1}`, `Corps ${s[0]} · Cœur ${s[1]} · Esprit ${s[2]}`, c.jeuAttributs === i, () => { c.jeuAttributs = i; rendre(); })));
      if (c.culture === 'rodeur') {
        corps.append(sous('Rois des Hommes : +1 à un attribut'));
        corps.append(ligne(...ATTRIBUTS.map((a) => pastille(a.nom, c.bonusRodeur === a.id, () => { c.bonusRodeur = a.id; rendre(); }))));
      }
      if (c.jeuAttributs >= 0) {
        const a = attributsChoisis(c);
        corps.append(sous('Valeurs obtenues'), aide(`Corps ${a.corps} (SR ${20 - a.corps}) · Cœur ${a.coeur} (SR ${20 - a.coeur}) · Esprit ${a.esprit} (SR ${20 - a.esprit}). Endurance ${a.corps + cu.base.endurance}, Espoir ${a.coeur + cu.base.espoir}, Parade ${a.esprit + cu.base.parade}.`));
      }
    };
    const etapeVocation = (): void => {
      corps.append(aide('Ce qui t’a poussé à partir à l’aventure : elle donne deux compétences favorites, une particularité et ta Voie de l’Ombre.'));
      for (const v of VOCATIONS) corps.append(carte(v.nom, `Favorites possibles : ${v.favorites.map(nomCompetence).join(', ')}. Particularité : ${v.particularite}. Voie de l’Ombre : ${v.voie}.`, c.vocation === v.id, () => {
        if (c.vocation !== v.id) { c.vocation = v.id; c.favorisVocation = []; c.ennemi = ''; } rendre();
      }));
      const v = vocationPar(c.vocation);
      if (v) {
        corps.append(sous('Choisis 2 compétences favorites'));
        corps.append(ligne(...v.favorites.map((k) => pastille(nomCompetence(k), c.favorisVocation.includes(k), () => { c.favorisVocation = basculer(c.favorisVocation, k, 2); rendre(); }))));
        if (v.ennemi) { corps.append(sous('Ennemi de prédilection')); corps.append(ligne(...ENNEMIS.map((e) => pastille(e, c.ennemi === e, () => { c.ennemi = e; rendre(); })))); }
      }
    };
    const etapeCompetences = (): void => {
      const cu = culturePar(c.culture); if (!cu) return;
      corps.append(aide('Les rangs de départ de ta culture sont reportés d’office. Il reste à choisir :'));
      corps.append(sous('Une compétence favorite de ta culture'));
      corps.append(ligne(...cu.favorites.map((k) => pastille(nomCompetence(k), c.favoriCulture === k, () => { c.favoriCulture = k; rendre(); }))));
      corps.append(sous(`Compétence de combat au rang ${cu.combat.rang}`));
      corps.append(ligne(...cu.combat.choix.map((k) => pastille(nomCompetence(k), c.combatCulture === k, () => { c.combatCulture = k; if (c.combatLibre === k) c.combatLibre = ''; rendre(); }))));
      corps.append(sous('Une autre compétence de combat au rang 1'));
      corps.append(ligne(...COMBAT.map((k) => pastille(k.nom, c.combatLibre === k.id, () => { c.combatLibre = k.id; rendre(); }, k.id === c.combatCulture))));
    };
    const etapeExperience = (): void => {
      const dep = rangsDeDepart(c);
      const reste = pointsRestants(c) ?? 0;
      corps.append(aide(`Tu as ${POINTS_EXPERIENCE} points pour monter tes compétences, rang après rang (communes : 1, 2, 3 puis 5 points ; combat : 2, 4 puis 6 points).`));
      const compteur = el('p', 'assistant-points', `Points restants : ${reste} / ${POINTS_EXPERIENCE}`); corps.append(compteur);
      const favoris = new Set([c.favoriCulture, ...c.favorisVocation]); // favorites déjà choisies
      const rangee = (id: string, nom: string, combat: boolean, base: number): HTMLElement => {
        const achetes = c.depenses[id] ?? 0; // rangs achetés
        const rang = base + achetes; // rang actuel
        const l = el('div', 'assistant-exp');
        l.append(el('span', 'assistant-exp-nom', `${favoris.has(id) ? '★ ' : ''}${nom}`), el('span', 'assistant-exp-rang', `rang ${rang}`));
        const moins = el('button', 'icon-btn', '−'); moins.type = 'button'; moins.disabled = achetes <= 0; moins.setAttribute('aria-label', `Baisser ${nom}`);
        moins.addEventListener('click', () => { c.depenses[id] = achetes - 1; rendre(); });
        const cout = rang < rangMax(combat) ? coutRangs(combat, rang, rang + 1) : null; // coût du rang suivant
        const plus = el('button', 'icon-btn', cout === null ? '' : `+${cout}`); plus.type = 'button'; plus.disabled = cout === null || cout > reste; plus.setAttribute('aria-label', `Monter ${nom}`);
        plus.addEventListener('click', () => { c.depenses[id] = achetes + 1; rendre(); });
        l.append(moins, plus); return l;
      };
      for (const a of ATTRIBUTS) { corps.append(sous(a.nom)); for (const k of COMPETENCES.filter((x) => x.attr === a.id)) corps.append(rangee(k.id, k.nom, false, dep.communes[k.id] ?? 0)); }
      corps.append(sous('Combat')); for (const k of COMBAT) corps.append(rangee(k.id, k.nom, true, dep.combat[k.id] ?? 0));
    };
    const etapeParticularites = (): void => {
      const cu = culturePar(c.culture); if (!cu) return;
      corps.append(aide('Deux traits de caractère ou d’apparence, parmi ceux de ta culture. Ta vocation y ajoute sa propre particularité.'));
      corps.append(ligne(...cu.particularites.map((p) => pastille(p, c.particularites.includes(p), () => { c.particularites = basculer(c.particularites, p, 2); rendre(); }))));
    };
    const etapeIdentite = (): void => {
      const cu = culturePar(c.culture);
      corps.append(aide(`Choisis un nom qui sonne comme ta culture. ${cu ? `Un ${cu.nom.replace(/s$/, '')} part à l’aventure ${cu.age}.` : ''}`));
      const n = el('label', 'fiche-champ'); n.append(el('span', '', 'Nom')); const ni = el('input', 'champ'); ni.type = 'text'; ni.maxLength = 60; ni.value = c.nom; ni.addEventListener('input', () => { c.nom = ni.value; majPied(); }); n.append(ni);
      const a = el('label', 'fiche-champ'); a.append(el('span', '', 'Âge')); const ai = el('input', 'champ'); ai.type = 'text'; ai.maxLength = 80; ai.value = c.age; ai.addEventListener('input', () => { c.age = ai.value; }); a.append(ai);
      corps.append(n, a);
    };
    const etapeEquipement = (): void => {
      const cu = culturePar(c.culture); if (!cu) return;
      const dep = rangsDeDepart(c);
      const rang = (k: string): number => (dep.combat[k] ?? 0) + (c.depenses[k] ?? 0);
      corps.append(aide('Une arme pour chaque compétence de combat où tu as un rang, plus une armure, un casque et un bouclier au choix.'));
      for (const k of COMBAT.filter((x) => rang(x.id) >= 1)) {
        const permises = ARMES.filter((a) => a.competence === k.id && armePermise(c.culture, a.id));
        if (permises.length === 0) continue;
        if (!permises.some((a) => a.id === c.armes[k.id])) c.armes[k.id] = permises[0]?.id ?? ''; // arme par défaut
        corps.append(sous(`${k.nom} (rang ${rang(k.id)})`));
        corps.append(ligne(...permises.map((a) => pastille(`${a.nom} · dég. ${a.degats} · bl. ${a.blessure} · ch. ${a.charge}`, c.armes[k.id] === a.id, () => { c.armes[k.id] = a.id; rendre(); }))));
      }
      corps.append(sous('Armure'));
      corps.append(ligne(pastille('Aucune', c.armure === '', () => { c.armure = ''; rendre(); }), ...ARMURES.map((a) => pastille(`${a.nom} · ${a.protection}d · ch. ${a.charge}`, c.armure === a.id, () => { c.armure = a.id; rendre(); }))));
      corps.append(sous('Casque'));
      corps.append(ligne(pastille('Aucun', !c.casque, () => { c.casque = false; rendre(); }), pastille(`${HEAUME.nom} · +${HEAUME.protection}d · ch. ${HEAUME.charge}`, c.casque, () => { c.casque = true; rendre(); })));
      corps.append(sous('Bouclier'));
      const interdit = (id: string): boolean => id === 'grand_bouclier' && (c.culture === 'hobbit' || c.culture === 'nain');
      if (interdit(c.bouclier)) c.bouclier = '';
      corps.append(ligne(pastille('Aucun', c.bouclier === '', () => { c.bouclier = ''; rendre(); }), ...BOUCLIERS.map((b) => pastille(`${b.nom} · +${b.parade} Parade · ch. ${b.charge}`, c.bouclier === b.id, () => { c.bouclier = b.id; rendre(); }, interdit(b.id)))));
      const nObjets = NIVEAUX_VIE[cu.niveauVie].objets;
      corps.append(sous(`Objets utiles (${nObjets} au départ, niveau de vie ${cu.niveauVie})`));
      const t = el('textarea', 'champ'); t.rows = 3; t.maxLength = 2000; t.value = c.objetsUtiles; t.placeholder = 'Ex. : corde et grappin (Athlétisme), pipe de qualité (Intuition)…'; t.addEventListener('input', () => { c.objetsUtiles = t.value; });
      corps.append(t);
    };
    const etapeVertu = (): void => {
      corps.append(aide('Au début, ton héros a la Vaillance 1 et la Sagesse 1 : il choisit une récompense et une vertu de départ.'));
      corps.append(sous('Récompense'));
      for (const r of RECOMPENSES) corps.append(carte(r.nom, `${r.cible ? `(${r.cible}) ` : ''}${r.effet}`, c.recompense === r.id, () => { c.recompense = r.id; rendre(); }));
      if (c.recompense) { const l = el('label', 'fiche-champ'); l.append(el('span', '', 'Sur quel objet ? (facultatif)')); const i = el('input', 'champ'); i.type = 'text'; i.maxLength = 60; i.value = c.recompenseSur; i.addEventListener('input', () => { c.recompenseSur = i.value; }); l.append(i); corps.append(l); }
      corps.append(sous('Vertu'));
      for (const v of VERTUS) corps.append(carte(v.nom, v.effet, c.vertu === v.id, () => { c.vertu = v.id; rendre(); }));
      if (c.vertu === 'habilete') { corps.append(sous('Quel attribut voit son SR baisser de 1 ?')); corps.append(ligne(...ATTRIBUTS.map((a) => pastille(a.nom, c.vertuAttr === a.id, () => { c.vertuAttr = a.id as Attr; rendre(); })))); }
      if (c.vertu === 'maitrise') {
        corps.append(sous('Deux compétences communes de plus en favorites'));
        const dejaFav = new Set([c.favoriCulture, ...c.favorisVocation]);
        corps.append(ligne(...COMPETENCES.filter((k) => !dejaFav.has(k.id)).map((k) => pastille(k.nom, c.vertuFavoris.includes(k.id), () => { c.vertuFavoris = basculer(c.vertuFavoris, k.id, 2); rendre(); }))));
      }
    };
    const etapeResume = (): void => {
      const f = creerFiche(c, 'apercu', 0);
      const cu = culturePar(c.culture);
      const lignes = [
        `${f.nom} — ${cu?.nom ?? ''}, ${f.vocation}${f.age ? `, ${f.age} ans` : ''}`,
        `Corps ${f.attributs.corps} · Cœur ${f.attributs.coeur} · Esprit ${f.attributs.esprit} — Endurance ${f.enduranceMax}, Espoir ${f.espoirMax}, Parade ${f.parade}`,
        `Particularités : ${f.particularites}`,
        `Favorites : ${COMPETENCES.filter((k) => f.competences[k.id]?.favorite).map((k) => k.nom).join(', ')}`,
        `Armes : ${f.armes.filter((a) => a.nom).map((a) => a.nom).join(', ') || '—'} · Armure : ${f.armure.nom || '—'} · Casque : ${f.casque.nom || '—'} · Bouclier : ${f.bouclier.nom || '—'}`,
        `Récompense : ${f.recompenses}`, `Vertu : ${f.vertus}`, `Niveau de vie : ${f.niveauVie} (Trésor ${f.tresor}), Voie de l’Ombre : ${f.voieOmbre}`,
      ];
      corps.append(...lignes.map((t) => el('p', 'assistant-resume', t)));
      corps.append(sous('Garant (facultatif : c’est la Compagnie qui le choisit)'));
      corps.append(ligne(pastille('Plus tard', c.garant === '', () => { c.garant = ''; rendre(); }), ...GARANTS.map((g) => pastille(`${g.nom} (+${g.communaute})`, c.garant === g.nom, () => { c.garant = g.nom; rendre(); }))));
      corps.append(aide('Tu pourras tout modifier sur la fiche ensuite.'));
    };
    const rendus: Record<string, () => void> = { culture: etapeCulture, attributs: etapeAttributs, vocation: etapeVocation, competences: etapeCompetences, experience: etapeExperience, particularites: etapeParticularites, identite: etapeIdentite, equipement: etapeEquipement, vertu: etapeVertu, resume: etapeResume };

    // Met à jour le pied (messages, boutons) sans redessiner le contenu.
    function majPied(): void {
      const e = ETAPES[etape]; if (!e) return;
      const m = manque(c, e.id);
      alerte.textContent = m.join(' '); alerte.hidden = m.length === 0;
      suivant.disabled = m.length > 0;
      suivant.textContent = etape === ETAPES.length - 1 ? 'Créer le personnage' : 'Suivant';
      precedent.disabled = etape === 0;
    }
    // Redessine l'étape courante.
    function rendre(): void {
      const e = ETAPES[etape]; if (!e) return;
      const haut = corps.scrollTop; // garde la position de défilement
      titre.textContent = `${e.titre} (${etape + 1}/${ETAPES.length})`;
      corps.replaceChildren(); rendus[e.id]?.(); majPied();
      corps.scrollTop = haut;
    }
    precedent.addEventListener('click', () => { if (etape > 0) { etape--; corps.scrollTop = 0; rendre(); } });
    suivant.addEventListener('click', () => {
      const e = ETAPES[etape]; if (!e || manque(c, e.id).length > 0) return;
      if (etape < ETAPES.length - 1) { etape++; corps.scrollTop = 0; rendre(); return; }
      resultat = creerFiche(c, nouvelId(), Date.now()); d.close(); // dernière étape : création
    });
    d.addEventListener('cancel', (ev) => { ev.preventDefault(); }); // Échap ne ferme pas par erreur : on utilise « Abandonner »
    d.addEventListener('close', () => { d.remove(); fini(resultat); });
    rendre(); d.showModal();
  });
}
