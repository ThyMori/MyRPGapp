// Combat sur la table : le bouton d'outil « Combat », la boîte de création (choix des protagonistes parmi les PJ et PNJ posés) et le panneau de suivi (phases, positions, engagements, états, Endurance, ordre d'action).
// Les données du combat sont dans l'état de la table (src/table/combat.ts, pur) ; ce fichier ne fait que le dessin et les gestes.
import { modifsPosition, ajouterCombattant, ATTAQUES_MAX, definirAttaque, MAINS_NUES, type Attaque, avertissements, basculerAgi, basculerEtat, basculerHors, courant, creerCombat, definirPosition, desengager, engager, enJeu, ENGAGES_MAX, marquerAction, NOM_PHASE, NOM_POSITION, ordreAction, phasePrecedente, phaseSuivante, POSITIONS, RAPPEL_POSITION, retirerCombattant, tireursVolees, type Combat, type Combattant, type Participant, type Phase, type Position, type Surprise } from '../table/combat'; // combat
import { ligneManche, ouvertureCombat, type ActeurCombat } from '../table/combatLonelog'; // lignes Lonelog du combat
import { enregistrerFiche, ficheDe, surChangement, teinteDePerso } from '../state/pjAnneau'; // personnages
import { adversaireDe, enregistrerAdversaire, surChangementPnj } from '../state/pnjAnneau'; // adversaires
import { COMBAT } from '../pj/anneauDonnees'; // compétences de combat
import { parametresJet, type ParamsJet } from '../pj/jetAnneau'; // paramètres d'un jet
import { srAttribut } from '../pj/anneau'; // seuil de réussite
import { placerRoue, traitsRoue, ROUE_H, ROUE_L, CENTRE, RAYON, RAYON_ANNEAU, ANGLE_SECTEUR } from '../table/roueCombat'; // schéma de la roue
import type { Locuteur } from '../table/chat'; // qui parle
import { boite, bouton, choisirAction, confirmer, saisirTexte } from '../ui/dialogue'; // boîtes de dialogue
import { showToast } from '../ui/toast'; // messages
import type { EtatTable } from '../table/etat'; // état de la table

// Ce que la table fournit.
export interface FournituresCombat {
  hote: HTMLElement; // zone dans laquelle flotte le panneau
  bouton: HTMLElement; // le bouton d'outil
  etat: EtatTable; // état
  sauver: () => void; // sauvegarde différée
  ecrireLignes: (lignes: readonly string[]) => void; // écrit des lignes Lonelog dans le chat
  voirFiche: (persoId: string) => void; // ouvre la fiche d'un personnage
  lancer: (p: ParamsJet, qui: Locuteur) => void; // lance les dés de ce jet dans le chat, dits par ce personnage
}

// Ce que rend le module.
export interface CombatTable { rafraichir: () => void } // des personnages ont changé : redessine

// Crée un élément avec une classe et un texte (toujours textContent, jamais de HTML).
function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, texte = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); e.className = classe; if (texte !== '') e.textContent = texte; return e;
}
// Un petit bouton du panneau.
function petit(texte: string, titre: string, clic: () => void, classe = ''): HTMLButtonElement {
  const b = el('button', `combat-btn ${classe}`.trim(), texte); b.type = 'button'; b.title = titre; b.setAttribute('aria-label', titre); b.addEventListener('click', clic); return b;
}

export function initCombat(f: FournituresCombat): CombatTable {
  const { etat } = f;
  let replie = false; // panneau réduit à son en-tête
  let roueVisible = true; // schéma de la roue affiché
  const panneau = el('section', 'combat-panneau'); panneau.setAttribute('aria-label', 'Combat'); panneau.hidden = true;
  f.hote.append(panneau);

  // ---------- Les personnages présents sur la table ----------
  const persosPoses = (): Participant[] => {
    const ids = [...etat.fiches.map((o) => o.persoId), ...etat.jetons.flatMap((o) => [o.persoId, ...o.liens])];
    return ids.filter((id, i) => ids.indexOf(id) === i && !!ficheDe(id)).map((id) => ({ genre: 'pj' as const, ref: id, nom: ficheDe(id)?.nom.trim() || 'Sans nom' }));
  };
  const nomAdversaire = (o: { copieId: string }): string => { const fi = adversaireDe(o.copieId); return fi ? (fi.numero && !fi.nom.endsWith(`#${fi.numero}`) ? `${fi.nom} #${fi.numero}` : fi.nom) : ''; };
  const adversairesPoses = (): Participant[] => etat.adversaires.filter((o) => adversaireDe(o.copieId)).map((o) => ({ genre: 'adversaire' as const, ref: o.id, nom: nomAdversaire(o) || 'Sans nom' }));
  const presents = (): Participant[] => [...persosPoses(), ...adversairesPoses()];
  const copieDe = (x: Combattant): string | undefined => etat.adversaires.find((o) => o.id === x.ref)?.copieId; // fiche d'adversaire d'une photocopie

  // ---------- Lecture et écriture des fiches (une seule donnée : celle de la bibliothèque) ----------
  interface Valeurs { endurance: number; enduranceMax: number | null; moral: number; moralNom: string; moralMax: number | null }
  const valeurs = (x: Combattant): Valeurs | null => {
    if (x.genre === 'pj') { const fi = ficheDe(x.ref); return fi ? { endurance: fi.enduranceActuelle, enduranceMax: fi.enduranceMax, moral: fi.espoirActuel, moralNom: 'Espoir', moralMax: fi.espoirMax } : null; }
    const c = copieDe(x); const fi = c ? adversaireDe(c) : undefined;
    return fi ? { endurance: fi.enduranceActuelle, enduranceMax: fi.endurance, moral: fi.moralActuel, moralNom: fi.moral === 'haine' ? 'Haine' : 'Détermination', moralMax: fi.moralMax } : null;
  };
  const changerValeur = (x: Combattant, quoi: 'endurance' | 'moral', delta: number): void => {
    if (x.genre === 'pj') {
      const fi = ficheDe(x.ref); if (!fi) return;
      if (quoi === 'endurance') enregistrerFiche({ ...fi, enduranceActuelle: Math.max(0, fi.enduranceActuelle + delta) }, 'combat');
      else enregistrerFiche({ ...fi, espoirActuel: Math.max(0, fi.espoirActuel + delta) }, 'combat');
      return;
    }
    const c = copieDe(x); const fi = c ? adversaireDe(c) : undefined; if (!fi) return;
    const nouvelle = quoi === 'endurance' ? Math.max(0, fi.enduranceActuelle + delta) : fi.enduranceActuelle;
    enregistrerAdversaire(quoi === 'endurance' ? { ...fi, enduranceActuelle: nouvelle } : { ...fi, moralActuel: Math.max(0, fi.moralActuel + delta) }, 'combat');
    if (quoi === 'endurance' && nouvelle === 0 && !x.hors) { changer(basculerHors(etat.combat as Combat, x.id)); showToast(`${x.nom} tombe à 0 : hors de combat.`, 'ok'); }
  };
  const basculerFiche = (x: Combattant, champ: 'blesse' | 'epuise' | 'melancolique'): void => {
    const fi = ficheDe(x.ref); if (fi) enregistrerFiche({ ...fi, [champ]: !fi[champ] }, 'combat');
  };

  // ---------- Combat : changements et Lonelog ----------
  const acteur = (x: Combattant): ActeurCombat | null => { const v = valeurs(x); return v ? { genre: x.genre, nom: x.nom, endurance: v.endurance, moral: { nom: v.moralNom, valeur: v.moral } } : null; };
  const acteurs = (c: Combat): ActeurCombat[] => enJeu(c).map(acteur).filter((a): a is ActeurCombat => a !== null);
  const lonelog = (lignes: string[]): void => { if (etat.chat.lonelog && lignes.length > 0) f.ecrireLignes(lignes); }; // seulement en mode Lonelog

  const changer = (c: Combat | null): void => { etat.combat = c; f.sauver(); dessiner(); };

  // ---------- Création et ajout : boîte à cocher ----------
  const choisirParticipants = (titre: string, deja: ReadonlySet<string>, ok: string): Promise<Participant[] | null> => new Promise((fin) => {
    const dispo = presents().filter((p) => !deja.has(`${p.genre}:${p.ref}`));
    if (dispo.length === 0) { showToast(deja.size > 0 ? 'Tous les personnages et adversaires posés sont déjà dans le combat.' : 'Pose d\'abord des personnages (fiches ou jetons) et des adversaires sur la table.', 'ok'); fin(null); return; }
    const { d, corps, pied } = boite(titre);
    corps.append(el('p', 'combat-aide', 'Coche les protagonistes parmi les personnages (PJ) et adversaires (PNJ) posés sur la table.'));
    const cases = new Map<Participant, HTMLInputElement>();
    for (const [genre, nomGroupe] of [['pj', 'Personnages (PJ)'], ['adversaire', 'Adversaires et PNJ']] as const) {
      const groupe = dispo.filter((p) => p.genre === genre); if (groupe.length === 0) continue;
      corps.append(el('h3', 'combat-groupe', nomGroupe));
      for (const p of groupe) {
        const l = el('label', 'combat-choix'); const c = el('input', ''); c.type = 'checkbox'; c.checked = true; cases.set(p, c);
        l.append(c, el('span', '', p.nom)); corps.append(l);
      }
    }
    let reponse: Participant[] | null = null;
    pied.append(bouton('Annuler', false, () => d.close()), bouton(ok, true, () => { reponse = [...cases].filter(([, c]) => c.checked).map(([p]) => p); d.close(); }));
    d.addEventListener('close', () => fin(reponse)); d.showModal();
  });

  const nouveauCombat = async (): Promise<void> => {
    if (etat.combat) { montrer(); return; }
    const ps = await choisirParticipants('Nouveau combat', new Set(), 'Commencer le combat');
    if (!ps) return;
    if (ps.length === 0) { showToast('Choisis au moins un protagoniste.', 'ok'); return; }
    const c = creerCombat(ps, () => crypto.randomUUID(), Date.now());
    replie = false; changer(c);
    lonelog(ouvertureCombat(acteurs(c)));
  };
  const ajouter = async (): Promise<void> => {
    const c = etat.combat; if (!c) return;
    const ps = await choisirParticipants('Ajouter au combat', new Set(c.combattants.map((x) => `${x.genre}:${x.ref}`)), 'Ajouter');
    if (!ps || ps.length === 0) return;
    let n = etat.combat ?? c; for (const p of ps) n = ajouterCombattant(n, p, crypto.randomUUID());
    changer(n); showToast(`${ps.map((p) => p.nom).join(', ')} rejoint${ps.length > 1 ? 'nent' : ''} le combat${n.round > 0 ? ` au round ${n.round}` : ''}.`, 'ok');
  };

  const finDeCombat = async (): Promise<void> => {
    const c = etat.combat; if (!c) return;
    if (!(await confirmer('Terminer le combat ?', 'Le suivi (positions, engagements, ordre) est effacé. Les fiches gardent leur Endurance et leurs états.', 'Terminer'))) return;
    const bilan = c.combattants.map((x) => { const v = valeurs(x); const fi = x.genre === 'pj' ? ficheDe(x.ref) : undefined; return `${x.nom} : ${x.hors ? 'hors de combat' : 'debout'}${v ? `, Endurance ${v.endurance}` : ''}${fi?.blesse ? ', Blessé' : ''}`; });
    lonelog(['[/COMBAT]']);
    changer(null); showToast(`Combat terminé au round ${c.round}.\n${bilan.join('\n')}`, 'ok');
  };

  // Engagements d'un combattant : cocher parmi le camp opposé.
  const choisirEngages = (x: Combattant): void => {
    const c = etat.combat; if (!c) return;
    const { d, corps, pied } = boite(`${x.nom} : engagé contre…`);
    corps.append(el('p', 'combat-aide', `Jusqu'à ${ENGAGES_MAX} adversaires de taille humaine en même temps.`));
    const cases: [string, HTMLInputElement][] = [];
    for (const y of c.combattants.filter((z) => z.genre !== x.genre && !z.hors)) {
      const l = el('label', 'combat-choix'); const k = el('input', ''); k.type = 'checkbox'; k.checked = x.engages.includes(y.id); cases.push([y.id, k]);
      l.append(k, el('span', '', `${y.nom}${y.engages.length >= ENGAGES_MAX && !k.checked ? ' (déjà au maximum)' : ''}`)); corps.append(l);
    }
    if (cases.length === 0) corps.append(el('p', 'combat-aide', 'Aucun adversaire en jeu.'));
    pied.append(bouton('Annuler', false, () => d.close()), bouton('Valider', true, () => {
      let n = etat.combat ?? c;
      for (const [id, k] of cases) n = k.checked ? engager(n, x.id, id) : desengager(n, x.id, id);
      d.close(); changer(n);
    }));
    d.showModal();
  };

  // ---------- Attaques : armes, cibles, jets ----------
  const rangMax = (fi: { combat: Record<string, number> }): number => Math.max(0, ...COMBAT.map((k) => fi.combat[k.id] ?? 0)); // meilleur rang de combat
  const nbAttaques = (x: Combattant): number => {
    if (x.genre === 'pj') return 1;
    const c = copieDe(x); const fi = c ? adversaireDe(c) : undefined; return Math.min(ATTAQUES_MAX, Math.max(1, fi?.puissance ?? 1)); // une attaque par point de Puissance
  };
  // Les armes proposées : celles de la fiche, puis toujours les mains nues.
  const armesDe = (x: Combattant): { id: string; nom: string }[] => {
    const res: { id: string; nom: string }[] = [];
    if (x.genre === 'pj') { const fi = ficheDe(x.ref); if (fi) for (const k of COMBAT) if ((fi.combat[k.id] ?? 0) > 0) res.push({ id: k.id, nom: `${k.nom} (rang ${fi.combat[k.id]})` }); }
    else { const c = copieDe(x); const fi = c ? adversaireDe(c) : undefined; if (fi) for (const a of fi.attaques) if (a.arme.trim() !== '' && !res.some((r) => r.id === a.arme)) res.push({ id: a.arme, nom: `${a.arme} (${a.niveau})` }); }
    res.push({ id: MAINS_NUES, nom: 'Mains nues' }); return res;
  };
  const attaqueDe = (x: Combattant, i: number): Attaque => x.attaques[i] ?? { cible: null, arme: armesDe(x)[0]?.id ?? MAINS_NUES, faite: false };
  // Les paramètres du jet d'une attaque (null : impossible).
  const paramsAttaque = (x: Combattant, a: Attaque, cible: Combattant | undefined): ParamsJet | null => {
    const nomCible = cible ? ` → ${cible.nom}` : '';
    if (x.genre === 'pj') {
      const fi = ficheDe(x.ref); if (!fi) return null;
      if (a.arme === MAINS_NUES) return { nom: `Mains nues${nomCible}`, rang: Math.max(0, rangMax(fi) - 1), favorite: false, sr: srAttribut(fi, 'corps'), epuise: fi.epuise, melancolique: fi.melancolique }; // le meilleur rang de combat, moins un dé
      const p = parametresJet(fi, a.arme); return p ? { ...p, nom: `${p.nom}${nomCible}` } : null;
    }
    const c = copieDe(x); const fi = c ? adversaireDe(c) : undefined; if (!fi) return null;
    const ligne = fi.attaques.find((t) => t.arme === a.arme);
    const niveau = ligne ? ligne.niveau : Math.max(0, Math.max(0, ...fi.attaques.map((t) => t.niveau)) - 1); // mains nues : le meilleur niveau, moins un dé
    const parade = cible?.genre === 'pj' ? (ficheDe(cible.ref)?.parade ?? 0) : 0; // la Parade du Héros visé est le seuil à atteindre
    return { nom: `${ligne ? ligne.arme : 'Mains nues'}${nomCible}`, rang: Math.min(12, niveau), favorite: false, sr: parade > 0 ? parade : 10, epuise: x.etats.some((e) => e.toLowerCase() === 'épuisé'), melancolique: false };
  };
  const attaquer = (x: Combattant, i: number): void => {
    const c = etat.combat; if (!c) return;
    const a = attaqueDe(x, i); const cible = c.combattants.find((y) => y.id === a.cible);
    if (!cible && x.engages.length > 0) { showToast(`${x.nom} : choisis d'abord qui il attaque.`, 'ok'); return; }
    const p0 = paramsAttaque(x, a, cible); const p = p0 ? { ...p0, desEnPlus: modifsPosition(x, cible).des, notes: modifsPosition(x, cible).notes } : null; if (!p) { showToast('Attaque impossible : fiche introuvable.', 'ok'); return; }
    const qui: Locuteur = x.genre === 'pj' ? { type: 'perso', persoId: x.ref, nom: x.nom } : { type: 'pnj', persoId: x.ref, nom: x.nom };
    f.lancer(p, qui);
    let n = definirAttaque(c, x.id, i, { faite: true }, a.arme);
    const moi = n.combattants.find((y) => y.id === x.id); if (moi && !moi.principale) n = marquerAction(n, x.id, 'principale');
    changer(n);
  };

  const etatLibre = async (x: Combattant): Promise<void> => {
    const c = etat.combat; if (!c) return;
    const choix = ['Intimidé', 'Prêt', 'En fuite', 'Désarmé', 'Autre état…'];
    const i = await choisirAction(`État de ${x.nom}`, choix); if (i === null) return;
    const e = i === choix.length - 1 ? await saisirTexte('État', '') : choix[i];
    if (e) changer(basculerEtat(etat.combat ?? c, x.id, e));
  };

  // ---------- Dessin du panneau ----------
  const ligne = (x: Combattant, c: Combat, enCours: boolean, surpris: boolean): HTMLElement => {
    const r = el('div', `combat-ligne ${x.genre === 'pj' ? 'heros' : 'adversaire'}${enCours ? ' en-cours' : ''}${x.hors ? ' hors' : ''}`);
    const teinte = x.genre === 'pj' ? teinteDePerso(x.ref) : (adversaireDe(copieDe(x) ?? '')?.teinte ?? 0); r.style.setProperty('--teinte', String(teinte));
    const tete = el('div', 'combat-tete');
    const nom = el('button', 'combat-nom', x.nom); nom.type = 'button'; nom.title = 'Ouvrir la fiche';
    nom.addEventListener('click', () => { if (x.genre === 'pj') f.voirFiche(x.ref); else { const cp = copieDe(x); if (cp) f.voirFiche(cp); } });
    tete.append(el('span', 'combat-puce'), nom);
    if (enCours) tete.append(el('span', 'combat-badge', 'à toi'));
    if (surpris) tete.append(el('span', 'combat-badge', 'surpris'));
    if (x.arrive > 0) tete.append(el('span', 'combat-badge dim', `arrivé au round ${x.arrive}`));
    if (x.hors) tete.append(el('span', 'combat-badge', 'hors de combat'));
    r.id = `combat-ligne-${x.id}`; r.append(tete);
    const corps = el('div', 'combat-corps');
    // Position (Héros) : liste, avec le rappel de ses effets en infobulle.
    if (x.genre === 'pj' && c.round > 0) {
      const s = el('select', 'combat-position'); s.title = x.position ? RAPPEL_POSITION[x.position] : ''; s.setAttribute('aria-label', `Position de ${x.nom}`);
      for (const p of POSITIONS) { const o = el('option', '', NOM_POSITION[p]); o.value = p; o.selected = p === x.position; s.append(o); }
      s.addEventListener('change', () => changer(definirPosition(etat.combat ?? c, x.id, s.value as Position)));
      corps.append(s);
    }
    // Endurance et moral, lus sur la fiche.
    const v = valeurs(x);
    if (v) {
      const jauge = (nomJ: string, val: number, max: number | null, q: 'endurance' | 'moral'): HTMLElement => {
        const g = el('span', 'combat-jauge'); g.append(el('span', 'combat-jauge-nom', nomJ), petit('−', `${nomJ} −1`, () => changerValeur(x, q, -1)), el('b', '', `${val}${max ? ` / ${max}` : ''}`), petit('+', `${nomJ} +1`, () => changerValeur(x, q, 1))); return g;
      };
      corps.append(jauge('Endurance', v.endurance, v.enduranceMax, 'endurance'), jauge(v.moralNom, v.moral, v.moralMax, 'moral'));
    } else corps.append(el('span', 'combat-aide', 'Fiche introuvable'));
    // États de la fiche (Héros) et états libres.
    const etats = el('div', 'combat-etats');
    if (x.genre === 'pj') {
      const fi = ficheDe(x.ref);
      if (fi) for (const [champ, lib] of [['blesse', 'Blessé'], ['epuise', 'Épuisé'], ['melancolique', 'Mélancolique']] as const) {
        const b = petit(lib, `${lib} (état de la fiche)`, () => basculerFiche(x, champ), 'etat'); b.setAttribute('aria-pressed', String(fi[champ])); etats.append(b);
      }
      if (fi && fi.enduranceActuelle === 0 && fi.enduranceMax > 0) etats.append(el('span', 'combat-badge', fi.blesse ? 'à l\'agonie ?' : 'à 0'));
    }
    for (const e of x.etats) { const b = petit(e, `Retirer l'état « ${e} »`, () => changer(basculerEtat(etat.combat ?? c, x.id, e)), 'etat'); b.setAttribute('aria-pressed', 'true'); etats.append(b); }
    etats.append(petit('+ état', 'Ajouter un état', () => { void etatLibre(x); }));
    corps.append(etats);
    // Engagement.
    if (c.round > 0 || x.engages.length > 0) {
      const noms = x.engages.map((id) => c.combattants.find((y) => y.id === id)?.nom).filter((n): n is string => !!n);
      corps.append(petit(`⚔ engagé : ${noms.length > 0 ? noms.join(', ') : 'personne (toucher pour engager)'}`, 'Choisir contre qui il est engagé', () => choisirEngages(x), 'engage'));
    }
    // Attaques du round : contre qui (parmi les engagés), avec quoi ; on peut en avoir plusieurs.
    const armes = armesDe(x); const adverses = c.combattants.filter((y) => x.engages.includes(y.id) && !y.hors);
    for (let i = 0; i < nbAttaques(x); i++) {
      const a = attaqueDe(x, i); const li = el('div', 'combat-attaque');
      li.append(el('span', 'combat-jauge-nom', nbAttaques(x) > 1 ? `Attaque ${i + 1}` : 'Attaque'));
      const sa = el('select', ''); sa.setAttribute('aria-label', `Arme de l'attaque ${i + 1} de ${x.nom}`);
      for (const w of armes) { const o = el('option', '', w.nom); o.value = w.id; o.selected = w.id === a.arme; sa.append(o); }
      sa.addEventListener('change', () => changer(definirAttaque(etat.combat ?? c, x.id, i, { arme: sa.value }, a.arme)));
      const sc = el('select', ''); sc.setAttribute('aria-label', `Cible de l'attaque ${i + 1} de ${x.nom}`);
      const o0 = el('option', '', adverses.length > 0 ? '→ cible…' : '→ (engage d\'abord)'); o0.value = ''; sc.append(o0);
      for (const y of adverses) { const o = el('option', '', `→ ${y.nom}`); o.value = y.id; o.selected = y.id === a.cible; sc.append(o); }
      sc.addEventListener('change', () => changer(definirAttaque(etat.combat ?? c, x.id, i, { cible: sc.value === '' ? null : sc.value }, a.arme)));
      const b = petit('🎲', `Lancer l'attaque${a.faite ? ' (déjà faite ce round)' : ''}`, () => attaquer(x, i), 'etat'); b.setAttribute('aria-pressed', String(a.faite));
      li.append(sa, sc, b); corps.append(li);
    }
    // Actions du round et outils.
    const actions = el('div', 'combat-actions');
    if (c.phase === 'resolution') {
      const p = petit('Principale', 'Action principale faite', () => changer(marquerAction(etat.combat ?? c, x.id, 'principale')), 'etat'); p.setAttribute('aria-pressed', String(x.principale));
      const s = petit('Secondaire', 'Action secondaire faite', () => changer(marquerAction(etat.combat ?? c, x.id, 'secondaire')), 'etat'); s.setAttribute('aria-pressed', String(x.secondaire));
      const a = petit('A agi', 'Marquer comme ayant agi ce round', () => changer(basculerAgi(etat.combat ?? c, x.id)), 'etat'); a.setAttribute('aria-pressed', String(x.agi));
      actions.append(p, s, a);
    }
    actions.append(petit(x.hors ? 'Remettre en jeu' : 'Hors de combat', 'Mort, en fuite ou inconscient', () => changer(basculerHors(etat.combat ?? c, x.id))), petit('×', 'Retirer du combat', () => changer(retirerCombattant(etat.combat ?? c, x.id)), 'retirer'));
    corps.append(actions); r.append(corps);
    return r;
  };

  // ---------- La roue : qui est où, qui engage qui, qui attaque qui ----------
  const NS = 'http://www.w3.org/2000/svg';
  const sv = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, texte = ''): SVGElementTagNameMap[K] => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (texte !== '') e.textContent = texte; return e; };
  const teinteDe = (x: Combattant): number => (x.genre === 'pj' ? teinteDePerso(x.ref) : (adversaireDe(copieDe(x) ?? '')?.teinte ?? 0));
  const abrege = (nom: string): string => { const n = /#(\d+)/.exec(nom); const m = nom.replace(/#\d+/, '').trim().split(/[\s,]+/)[0] ?? ''; return n ? `${m.slice(0, 1).toUpperCase()}${n[1]}` : m.slice(0, 2); };
  const polaire = (angle: number, r: number): { x: number; y: number } => ({ x: CENTRE.x + r * Math.cos((angle * Math.PI) / 180), y: CENTRE.y - r * Math.sin((angle * Math.PI) / 180) });
  const roue = (c: Combat): SVGSVGElement => {
    const svg = sv('svg', { viewBox: `0 0 ${ROUE_L} ${ROUE_H}`, class: 'combat-roue', role: 'img', 'aria-label': 'Roue de combat : positions, engagements et attaques' });
    const defs = sv('defs'); const marque = sv('marker', { id: 'combat-fleche', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }); marque.append(sv('path', { d: 'M0 0L10 5L0 10z', class: 'roue-fleche' })); defs.append(marque); svg.append(defs);
    svg.append(sv('circle', { cx: CENTRE.x, cy: CENTRE.y, r: RAYON_ANNEAU, class: 'roue-anneau' }), sv('circle', { cx: CENTRE.x, cy: CENTRE.y, r: RAYON, class: 'roue-cercle' }));
    for (const a of [90, 210, 330]) { const q = polaire(a, RAYON); svg.append(sv('line', { x1: CENTRE.x, y1: CENTRE.y, x2: q.x, y2: q.y, class: 'roue-trait' })); }
    for (const [pos, nom] of [['avancee', 'Avancée'], ['defensive', 'Défensive'], ['exposee', 'Exposée']] as const) { const q = polaire(ANGLE_SECTEUR[pos], RAYON - 10); svg.append(sv('text', { x: q.x, y: q.y, class: 'roue-texte', 'text-anchor': 'middle' }, nom)); }
    svg.append(sv('text', { x: CENTRE.x, y: CENTRE.y + RAYON_ANNEAU - 3, class: 'roue-texte dim', 'text-anchor': 'middle' }, 'terrain cédé'));
    svg.append(sv('rect', { x: 30, y: 12, width: ROUE_L - 60, height: 112, rx: 36, class: 'roue-adv' }), sv('text', { x: CENTRE.x, y: 30, class: 'roue-texte', 'text-anchor': 'middle' }, 'ADVERSAIRES'));
    for (const x0 of [10, ROUE_L - 110]) svg.append(sv('rect', { x: x0, y: 308, width: 100, height: 60, rx: 12, class: 'roue-zone' }), sv('text', { x: x0 + 50, y: 322, class: 'roue-texte', 'text-anchor': 'middle' }, 'Arrière'));
    svg.append(sv('rect', { x: CENTRE.x - 75, y: 322, width: 150, height: 52, rx: 12, class: 'roue-zone' }), sv('text', { x: CENTRE.x, y: 336, class: 'roue-texte', 'text-anchor': 'middle' }, 'Volées initiales'));
    const pts = new Map(placerRoue(c).map((p) => [p.id, p]));
    const R = 15; // rayon d'un jeton
    for (const t of traitsRoue(c)) {
      const a = pts.get(t.de), b = pts.get(t.vers); if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; const dec = t.genre === 'attaque' ? 4 : 0; // l'attaque est légèrement décalée pour ne pas cacher l'engagement
      const nx = (-dy / d) * dec, ny = (dx / d) * dec;
      svg.append(sv('line', { x1: a.x + (dx / d) * R + nx, y1: a.y + (dy / d) * R + ny, x2: b.x - (dx / d) * (R + (t.genre === 'attaque' ? 4 : 0)) + nx, y2: b.y - (dy / d) * (R + (t.genre === 'attaque' ? 4 : 0)) + ny, class: `roue-lien ${t.genre}${t.faite ? ' faite' : ''}`, ...(t.genre === 'attaque' ? { 'marker-end': 'url(#combat-fleche)' } : {}) }));
    }
    const auCour = courant(c);
    for (const x of c.combattants) {
      const p = pts.get(x.id); if (!p) continue;
      const g = sv('g', { class: `roue-jeton ${x.genre}${x.hors ? ' hors' : ''}${auCour?.id === x.id ? ' en-cours' : ''}`, transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`, tabindex: 0, role: 'button' });
      g.append(sv('title', {}, x.nom), sv('circle', { r: R, style: `fill: hsl(${teinteDe(x)} 55% 42%)` }), sv('text', { class: 'roue-initiales', 'text-anchor': 'middle', y: 4 }, abrege(x.nom)));
      const voir = (): void => { const l = panneau.querySelector(`#combat-ligne-${CSS.escape(x.id)}`); l?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
      g.addEventListener('click', voir); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') voir(); });
      svg.append(g);
    }
    return svg;
  };

  const indice = (c: Combat): string => {
    const auCour = courant(c);
    switch (c.phase) {
      case 'volees': return `Armes à distance avant la mêlée : ${tireursVolees(c).map((x) => x.nom).join(', ') || 'personne'} peu${tireursVolees(c).length > 1 ? 'vent' : 't'} tirer. Les Héros tirent en général les premiers.`;
      case 'position': return 'Chaque Héros choisit sa position (l\'ordre d\'action en découle). Les adversaires n\'en ont pas.';
      case 'engagement': return 'Associe chaque combattant de mêlée à au moins un adversaire (⚔). Les Héros en position arrière ne s\'engagent pas.';
      default: return auCour ? `Au tour de : ${auCour.nom}. Les Héros agissent par position, puis les adversaires.` : 'Tout le monde a agi : passe au round suivant.';
    }
  };

  function dessiner(): void {
    const c = etat.combat; const defile = panneau.scrollTop; panneau.replaceChildren(); panneau.hidden = !c; f.bouton.setAttribute('aria-pressed', String(!!c));
    if (!c) return;
    if (c.fenetre) { panneau.style.left = `${c.fenetre.x}px`; panneau.style.top = `${c.fenetre.y}px`; panneau.style.right = 'auto'; } else { panneau.style.left = ''; panneau.style.top = ''; panneau.style.right = ''; }
    // En-tête : titre, retour / phase suivante, ajout, fin, réduction.
    const tete = el('div', 'combat-entete'); tete.title = 'Glisser pour déplacer la fenêtre';
    tete.append(el('strong', 'combat-titre', c.round === 0 ? 'Combat · volées' : `Combat · round ${c.round}`));
    const suivante: string = c.phase === 'resolution' ? `Round ${c.round + 1}` : NOM_PHASE[phaseSuivante(c).phase]; // nom de l'étape d'après
    const outils = el('div', 'combat-outils');
    outils.append(
      petit('◂', 'Phase précédente', () => changer(phasePrecedente(etat.combat ?? c))),
      petit(`${suivante} ▸`, `Passer à : ${suivante}`, () => { const n = phaseSuivante(etat.combat ?? c); changer(n); if (c.phase === 'resolution') lonelog([ligneManche(n.round, acteurs(n))]); else if (c.phase === 'volees') lonelog(['Rd1']); }, 'principal'),
      petit('◎', roueVisible ? 'Masquer la roue' : 'Montrer la roue', () => { roueVisible = !roueVisible; dessiner(); }),
      petit('+', 'Ajouter un PJ ou un PNJ au combat', () => { void ajouter(); }),
      petit('Fin', 'Terminer le combat', () => { void finDeCombat(); }),
      petit(replie ? '▾' : '▴', replie ? 'Déplier' : 'Réduire', () => { replie = !replie; dessiner(); }),
    );
    tete.append(outils);
    // Bandeau fixe (toujours visible en haut, quel que soit le défilement) : en-tête, phases et « à qui de jouer ».
    const fixe = el('div', 'combat-fixe'); fixe.append(tete); panneau.append(fixe);
    if (replie) return;
    const phases = el('ol', 'combat-phases');
    for (const p of ['volees', 'position', 'engagement', 'resolution'] as Phase[]) { const li = el('li', p === c.phase ? 'actif' : '', NOM_PHASE[p]); phases.append(li); }
    const ordre0 = ordreAction(c); const qui = courant(c);
    const tour = el('button', `combat-tour${qui ? '' : ' repos'}`); tour.type = 'button';
    if (c.phase === 'resolution') {
      const reste = ordre0.filter((x) => !x.agi && x.id !== qui?.id);
      tour.append(el('span', 'combat-tour-titre', qui ? 'À JOUER' : 'ROUND TERMINÉ'), el('span', 'combat-tour-nom', qui ? qui.nom : 'Tout le monde a agi'), el('span', 'combat-tour-suite', qui ? (reste.length > 0 ? `puis ${reste.slice(0, 3).map((x) => x.nom).join(', ')}${reste.length > 3 ? '…' : ''} (${ordre0.filter((x) => x.agi).length}/${ordre0.length} ont agi)` : 'dernier de l\'ordre') : 'Passe au round suivant ▸'));
      if (qui) tour.style.setProperty('--teinte', String(teinteDe(qui)));
    } else tour.append(el('span', 'combat-tour-titre', NOM_PHASE[c.phase].toUpperCase()), el('span', 'combat-tour-suite', indice(c)));
    tour.addEventListener('click', () => { if (qui) panneau.querySelector(`#combat-ligne-${CSS.escape(qui.id)}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    fixe.append(phases, tour);
    if (roueVisible) panneau.append(roue(c));
    if (c.round <= 1 && (c.phase === 'volees' || c.phase === 'position')) { // surprise : décidée avant le premier round
      const s = el('label', 'combat-surprise', 'Surprise : '); const sel = el('select', ''); sel.setAttribute('aria-label', 'Surprise');
      for (const [v, t] of [['aucune', 'personne'], ['heros', 'les Héros sont surpris'], ['adversaires', 'les adversaires sont surpris']] as [Surprise, string][]) { const o = el('option', '', t); o.value = v; o.selected = c.surprise === v; sel.append(o); }
      sel.addEventListener('change', () => changer({ ...(etat.combat ?? c), surprise: sel.value as Surprise })); s.append(sel); panneau.append(s);
    }
    const av = avertissements(c); if (av.length > 0) { const ul = el('ul', 'combat-avertissements'); for (const a of av) ul.append(el('li', '', a)); panneau.append(ul); }
    // Les combattants : ordre d'action, puis les autres (hors de combat, surpris).
    const ordre = ordreAction(c); const auCour = courant(c); const liste = el('div', 'combat-liste');
    for (const x of ordre) liste.append(ligne(x, c, auCour?.id === x.id, false));
    for (const x of c.combattants.filter((y) => !ordre.includes(y))) liste.append(ligne(x, c, false, !x.hors));
    panneau.append(liste);
    panneau.scrollTop = defile; // on reste où l'on était
  }

  // La fenêtre se déplace en tirant sur son en-tête (souris, doigt ou stylet).
  panneau.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement; if (!t.closest('.combat-entete') || t.closest('button, select, input')) return;
    const h = f.hote.getBoundingClientRect(), r = panneau.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
    panneau.setPointerCapture(e.pointerId); e.preventDefault();
    const bouger = (ev: PointerEvent): void => {
      const x = Math.min(Math.max(0, ev.clientX - dx - h.left), Math.max(0, h.width - 80)), y = Math.min(Math.max(0, ev.clientY - dy - h.top), Math.max(0, h.height - 40));
      panneau.style.left = `${x}px`; panneau.style.top = `${y}px`; panneau.style.right = 'auto';
    };
    const fin = (): void => {
      panneau.removeEventListener('pointermove', bouger); panneau.removeEventListener('pointerup', fin); panneau.removeEventListener('pointercancel', fin);
      const c = etat.combat; if (c) { etat.combat = { ...c, fenetre: { x: parseFloat(panneau.style.left) || 0, y: parseFloat(panneau.style.top) || 0 } }; f.sauver(); }
    };
    panneau.addEventListener('pointermove', bouger); panneau.addEventListener('pointerup', fin); panneau.addEventListener('pointercancel', fin);
  });
  const montrer = (): void => { replie = false; dessiner(); panneau.scrollIntoView?.({ block: 'nearest' }); };
  f.bouton.addEventListener('click', () => { if (etat.combat) { replie = !replie; dessiner(); } else void nouveauCombat(); }); // un toucher : crée le combat, ou replie / déplie le panneau
  surChangement(() => { if (etat.combat) dessiner(); }); surChangementPnj(() => { if (etat.combat) dessiner(); }); // les fiches ont changé (jauges)
  dessiner();
  return { rafraichir: dessiner };
}
