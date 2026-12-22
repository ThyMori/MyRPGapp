// Actions de combat : armes, attaques, dégâts (Coup puissant, Coup perforant, Blessures), manœuvres par position, rappel des règles.
// Les règles pures sont dans src/table/reglesCombat.ts et src/table/combat.ts ; ici on branche les fiches, le chat de dés et les boîtes de dialogue.
import { ajouterDesAttaque, ajouterDesSubie, basculerEtat, blesser, consommerDes, definirAttaque, enJeu, marquerAction, MAINS_NUES, modifsPosition, poserEtat, type Attaque, type Combat, type Combattant } from '../table/combat'; // combat
import { coupPerforant, bonusPerforation, DEGATS_SPECIAUX, desManoeuvre, desProtection, gravite, MANOEUVRES, nombreDans, perteEndurance, positionsRalliees, puissanceIntimidee, RAPPELS, symbolesReussite, texteGravite } from '../table/reglesCombat'; // règles
import { chargeAttirail, nombreDe, srAttribut, type FicheAnneau } from '../pj/anneau'; // fiche
import { ARMES, COMBAT } from '../pj/anneauDonnees'; // armes et compétences
import { parametresJet, type ParamsJet, type ResultatJet } from '../pj/jetAnneau'; // jets
import type { FicheAdversaire } from '../pj/adversaire'; // adversaire
import { ficheDe, enregistrerFiche } from '../state/pjAnneau'; // personnages
import { adversaireDe, enregistrerAdversaire } from '../state/pnjAnneau'; // adversaires
import type { Locuteur } from '../table/chat'; // qui parle
import { boite, bouton, choisirAction } from '../ui/dialogue'; // dialogues
import { showToast } from '../ui/toast'; // messages
import type { EtatTable } from '../table/etat'; // état

export interface ContexteActions {
  etat: EtatTable; // état de la table
  lancer: (p: ParamsJet, qui: Locuteur, apres?: (r: ResultatJet) => void) => void; // jet dans le chat
  changer: (c: Combat | null) => void; // remplace le combat (sauve et redessine)
  copieDe: (x: Combattant) => string | undefined; // fiche d'adversaire d'une photocopie
}

// Une arme utilisable en combat, avec ses valeurs de jeu.
export interface ArmeCombat { id: string; nom: string; niveau: number | null; competence: string | null; degats: number; blessure: number | null; distance: boolean }

const norme = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const estDistance = (nom: string): boolean => /\b(arc|arbalete|fronde|javelot|jet)\b/.test(norme(nom));
const el = (tag: string, classe: string, texte = ''): HTMLElement => { const e = document.createElement(tag); e.className = classe; if (texte !== '') e.textContent = texte; return e; };

export function creerActions(k: ContexteActions) {
  const { etat } = k;
  const rangMax = (fi: FicheAnneau): number => Math.max(0, ...COMBAT.map((c) => fi.combat[c.id] ?? 0));
  const adv = (x: Combattant): FicheAdversaire | undefined => { const c = k.copieDe(x); return c ? adversaireDe(c) : undefined; };
  const nbAttaques = (x: Combattant): number => (x.genre === 'pj' ? 1 : Math.min(6, Math.max(1, adv(x)?.puissance ?? 1))); // une attaque par point de Puissance

  // ---------- Armes ----------
  const armesDe = (x: Combattant): ArmeCombat[] => {
    const res: ArmeCombat[] = [];
    if (x.genre === 'pj') {
      const fi = ficheDe(x.ref);
      if (fi) {
        for (const r of fi.armes) {
          if (r.nom.trim() === '' || /mains? nues?/i.test(r.nom)) continue;
          const t = ARMES.find((a) => norme(a.nom) === norme(r.nom));
          res.push({ id: r.nom, nom: r.nom, niveau: null, competence: t?.competence ?? null, degats: nombreDans(r.degats) ?? t?.degats ?? 0, blessure: nombreDans(r.blessure) ?? (t ? nombreDans(t.blessure) : null), distance: (t ? /distance/i.test(t.note) : false) || estDistance(r.nom) });
        }
        if (res.length === 0) for (const c of COMBAT) if ((fi.combat[c.id] ?? 0) > 0) res.push({ id: c.nom, nom: `${c.nom} (arme à préciser)`, niveau: null, competence: c.id, degats: 0, blessure: null, distance: c.id === 'arcs' });
      }
    } else {
      const fi = adv(x);
      if (fi) for (const a of fi.attaques) if (a.arme.trim() !== '' && !res.some((r) => r.id === a.arme)) res.push({ id: a.arme, nom: a.arme, niveau: a.niveau, competence: null, degats: nombreDans(a.degats) ?? 0, blessure: nombreDans(a.blessure), distance: estDistance(a.arme) });
    }
    res.push({ id: MAINS_NUES, nom: 'Mains nues', niveau: null, competence: null, degats: 1, blessure: null, distance: false });
    return res;
  };
  const armeDe = (x: Combattant, a: Attaque): ArmeCombat => { const l = armesDe(x); return l.find((w) => w.id === a.arme) ?? l[0]; };
  const attaqueDe = (x: Combattant, i: number): Attaque => x.attaques[i] ?? { cible: null, arme: armesDe(x)[0]?.id ?? MAINS_NUES, faite: false };

  // La Parade d'un adversaire (« +2 », « — ») : le seuil des Héros monte d'autant.
  const paradeAdv = (c: Combattant): number => (c.genre === 'adversaire' ? nombreDe((adv(c)?.parade ?? '').replace(/[^\d]/g, '')) : 0);
  // Les paramètres du jet d'une attaque (null : impossible).
  const paramsAttaque = (x: Combattant, w: ArmeCombat, cible: Combattant | undefined): ParamsJet | null => {
    const nom = `${w.nom}${cible ? ` → ${cible.nom}` : ''}`;
    if (x.genre === 'pj') {
      const fi = ficheDe(x.ref); if (!fi) return null;
      const parade = cible ? paradeAdv(cible) : 0; const sr = srAttribut(fi, 'corps') + parade; // le SR de CORPS, plus la Parade de la cible
      const base = w.competence ? parametresJet(fi, w.competence) : null;
      const rang = base ? base.rang : Math.max(0, rangMax(fi) - (w.id === MAINS_NUES ? 1 : 0)); // mains nues : le meilleur rang de combat, moins un dé
      return { nom, rang, favorite: false, sr, epuise: fi.epuise, melancolique: fi.melancolique, notes: parade > 0 ? [`Parade de la cible : +${parade}`] : [] };
    }
    const fi = adv(x); if (!fi) return null;
    const niveau = w.niveau !== null ? w.niveau : Math.max(0, Math.max(0, ...fi.attaques.map((t) => t.niveau)) - 1); // mains nues : le meilleur niveau, moins un dé
    const parade = cible?.genre === 'pj' ? (ficheDe(cible.ref)?.parade ?? 0) : 0; // la Parade du Héros visé est le seuil à atteindre
    return { nom, rang: Math.min(12, niveau), favorite: false, sr: parade > 0 ? parade : 10, epuise: x.etats.some((e) => /^épuisé/i.test(e)), melancolique: false };
  };
  const quiEst = (x: Combattant): Locuteur => (x.genre === 'pj' ? { type: 'perso', persoId: x.ref, nom: x.nom } : { type: 'pnj', persoId: x.ref, nom: x.nom });

  // ---------- Effets sur les fiches ----------
  const combatNow = (): Combat | null => etat.combat;
  const chargeDe = (fi: FicheAnneau): number => (fi.chargeManuelle.trim() !== '' ? nombreDe(fi.chargeManuelle) : chargeAttirail(fi) + fi.fatigue);
  // Perte d'Endurance sur une cible ; Héros : Épuisé sous sa Charge, inconscient à 0 ; adversaire : hors de combat à 0.
  const perdreEndurance = (cible: Combattant, perte: number): string => {
    let msg = `${cible.nom} perd ${perte} d'Endurance`;
    if (cible.genre === 'pj') {
      const fi = ficheDe(cible.ref); if (!fi) return msg;
      const e = Math.max(0, fi.enduranceActuelle - perte); const epuise = fi.epuise || e <= chargeDe(fi);
      enregistrerFiche({ ...fi, enduranceActuelle: e, epuise }, 'combat'); msg += ` (reste ${e}${epuise && !fi.epuise ? ', Épuisé' : ''})`;
      if (e === 0) { const c = combatNow(); if (c) k.changer(poserEtat(c, cible.id, 'Inconscient')); msg += ', inconscient'; }
    } else {
      const fi = adv(cible); if (!fi) return msg;
      const e = Math.max(0, fi.enduranceActuelle - perte); enregistrerAdversaire({ ...fi, enduranceActuelle: e }, 'combat'); msg += ` (reste ${e})`;
      if (e === 0) { const c = combatNow(); if (c && !cible.hors) k.changer({ ...c, combattants: c.combattants.map((y) => (y.id === cible.id ? { ...y, hors: true } : y)) }); msg += ', éliminé'; }
    }
    return msg;
  };
  // Une Blessure : Héros (première : Gravité au dé du Destin ; seconde : à l'agonie) ou adversaire (il meurt à sa Puissance).
  const infligerBlessure = (cible: Combattant): string => {
    const c = combatNow(); if (!c) return '';
    if (cible.genre === 'pj') {
      const fi = ficheDe(cible.ref); if (!fi) return '';
      if (fi.blesse) { enregistrerFiche({ ...fi, enduranceActuelle: 0 }, 'combat'); k.changer(poserEtat(poserEtat(c, cible.id, 'Inconscient'), cible.id, 'À l\'agonie')); return `${cible.nom} est de nouveau Blessé : Endurance à 0, inconscient, À L'AGONIE (Soins réussis dans l'heure, sinon mort).`; }
      const face = 1 + Math.floor(Math.random() * 12); const g = gravite(face);
      if (g.genre === 'fatale') { enregistrerFiche({ ...fi, blesse: true, enduranceActuelle: 0, blessure: 'Fatale' }, 'combat'); k.changer(poserEtat(poserEtat(c, cible.id, 'Inconscient'), cible.id, 'À l\'agonie')); }
      else enregistrerFiche({ ...fi, blesse: true, blessure: g.genre === 'severe' ? `${g.jours} jour${g.jours > 1 ? 's' : ''}` : 'Légère (quelques heures)' }, 'combat');
      return `${cible.nom} est Blessé. Gravité (dé du Destin ${face === 12 ? 'Gandalf' : face === 11 ? 'Œil' : face}) : ${texteGravite(g)}.`;
    }
    const fi = adv(cible); const n = blesser(c, cible.id, fi?.puissance ?? 1); k.changer(n);
    const apres = n.combattants.find((y) => y.id === cible.id);
    return `${cible.nom} est Blessé (${apres?.blessures ?? 1}/${fi?.puissance ?? 1})${apres?.hors ? ' : il tombe' : ''}.`;
  };
  // Jet de Protection de la cible d'un Coup perforant : dé du Destin + dés d'armure ; échec = une Blessure.
  const protection = (cible: Combattant, tn: number): void => {
    const dés = cible.genre === 'pj' ? (() => { const fi = ficheDe(cible.ref); return fi ? desProtection(fi.armure.protection) + desProtection(fi.casque.protection) : 0; })() : desProtection(adv(cible)?.armure ?? '');
    k.lancer({ nom: `Protection de ${cible.nom} (Coup perforant)`, rang: dés, favorite: false, sr: tn, epuise: false, melancolique: false }, quiEst(cible), (r) => {
      showToast(r.reussi ? `${cible.nom} encaisse le Coup perforant sans Blessure.` : infligerBlessure(cible), 'ok');
    });
  };

  // ---------- Boîte des dégâts, après une attaque réussie ----------
  const ouvrirDegats = (x: Combattant, w: ArmeCombat, cible: Combattant, r: ResultatJet): void => {
    const dispo = symbolesReussite(r.niveau); const { d, corps, pied } = boite(`Dégâts : ${x.nom} → ${cible.nom}`);
    corps.append(el('p', 'combat-aide', `Réussite${r.niveau === 'echec' ? '' : r.niveau === 'reussite' ? '' : r.niveau === 'grande' ? ' (1 symbole à dépenser)' : ' (2 symboles à dépenser)'}. Dé du Destin : ${r.faceDestin === 12 ? 'Gandalf' : r.faceDestin === 11 ? 'Œil' : r.faceDestin ?? '?'}.`));
    const champ = (libelle: string, valeur: number | null): HTMLInputElement => { const l = el('label', 'combat-choix'); l.append(el('span', '', libelle)); const i = document.createElement('input'); i.type = 'number'; i.min = '0'; i.value = valeur === null ? '' : String(valeur); i.className = 'champ'; i.style.width = '5em'; l.append(i); corps.append(l); return i; };
    const degats = champ('Dégâts de l\'arme', w.degats), blessure = champ('Blessure de l\'arme (seuil de Protection)', w.blessure);
    const fi = x.genre === 'pj' ? ficheDe(x.ref) : undefined; const valCorps = fi ? fi.attributs.corps : (adv(x)?.niveau ?? 0);
    const puis = champ(`Coups puissants (+${valCorps} d'Endurance chacun, 1 symbole)`, 0), perfo = champ('Perforations (1 symbole)', 0);
    const cede = el('label', 'combat-choix'); const cc = document.createElement('input'); cc.type = 'checkbox'; cede.append(cc, el('span', '', 'La cible cède du terrain (moitié des dégâts, une fois par round, Héros)')); if (cible.genre === 'pj') corps.append(cede);
    corps.append(el('p', 'combat-aide', DEGATS_SPECIAUX.filter((s) => s.id === 'repositionnement' || s.id === 'bouclier').map((s) => `${s.nom} : ${s.resume}`).join(' ')));
    const apercu = el('p', 'combat-indice'); corps.append(apercu);
    const calc = (): { perte: number; perf: boolean; depense: number } => {
      const n = Number(puis.value) || 0, p = Number(perfo.value) || 0;
      const bonus = x.genre === 'pj' ? (w.competence ? bonusPerforation(w.competence) : 0) : 0;
      return { perte: perteEndurance(Number(degats.value) || 0, valCorps, n, cc.checked), perf: coupPerforant(r.faceDestin, p, bonus), depense: n + p };
    };
    const maj = (): void => { const c = calc(); apercu.textContent = `Perte d'Endurance : ${c.perte}. ${c.perf ? 'COUP PERFORANT : la cible fait un jet de Protection.' : 'Pas de Coup perforant.'} Symboles dépensés : ${c.depense} / ${dispo}.`; };
    for (const i of [degats, puis, perfo, cc]) i.addEventListener('input', maj); maj();
    pied.append(bouton('Annuler', false, () => d.close()), bouton('Appliquer', true, () => {
      const c = calc(); if (c.depense > dispo) { showToast(`Seulement ${dispo} symbole(s) de Réussite à dépenser.`, 'ok'); return; }
      d.close(); const msgs = [perdreEndurance(cible, c.perte)];
      if (c.perf) { msgs.push('Coup perforant !'); protection(cible, Number(blessure.value) || 14); }
      showToast(msgs.join(' '), 'ok');
    }));
    d.showModal();
  };

  // ---------- Attaque ----------
  const attaquer = (x: Combattant, i: number): void => {
    const c = combatNow(); if (!c) return;
    const a = attaqueDe(x, i); const cible = c.combattants.find((y) => y.id === a.cible); const w = armeDe(x, a);
    if (!cible && x.engages.length > 0) { showToast(`${x.nom} : choisis d'abord qui il attaque.`, 'ok'); return; }
    const p0 = paramsAttaque(x, w, cible); if (!p0) { showToast('Attaque impossible : fiche introuvable.', 'ok'); return; }
    const m = modifsPosition(x, cible, w.distance);
    const p: ParamsJet = { ...p0, desEnPlus: m.des, notes: [...(p0.notes ?? []), ...m.notes] };
    k.lancer(p, quiEst(x), (r) => { if (r.reussi && cible) ouvrirDegats(x, w, cible, r); else if (r.reussi) showToast('Attaque réussie : choisis la cible pour appliquer les dégâts.', 'ok'); });
    let n = definirAttaque(c, x.id, i, { faite: true }, a.arme); n = consommerDes(n, x.id, cible?.id ?? null);
    const moi = n.combattants.find((y) => y.id === x.id); if (moi && !moi.principale) n = marquerAction(n, x.id, 'principale');
    k.changer(n);
  };

  // ---------- Manœuvre de la position ----------
  const manoeuvre = async (x: Combattant): Promise<void> => {
    const c = combatNow(); if (!c || x.genre !== 'pj' || !x.position) return;
    const m = MANOEUVRES[x.position]; const fi = ficheDe(x.ref); if (!fi) return;
    if (m.id === 'rallier' && c.combattants.some((y) => y.etats.some((e) => /^rallier \(round\)$/i.test(e)))) { showToast('Un seul Héros peut Rallier par round.', 'ok'); return; }
    let comp = m.competences[0];
    if (m.competences.length > 1) { const i = await choisirAction(`${m.nom} : quelle compétence ?`, m.competences.map((id) => parametresJet(fi, id)?.nom ?? id)); if (i === null) return; comp = m.competences[i]; }
    let ami: Combattant | undefined;
    if (m.id === 'proteger') {
      const amis = enJeu(c).filter((y) => y.genre === 'pj' && y.id !== x.id && y.position !== 'arriere' && y.position !== 'escarmouche');
      if (amis.length === 0) { showToast('Aucun compagnon en mêlée à protéger.', 'ok'); return; }
      const i = await choisirAction('Protéger qui ?', amis.map((y) => y.nom)); if (i === null) return; ami = amis[i];
    }
    const p = parametresJet(fi, comp); if (!p) return;
    k.lancer({ ...p, nom: `${m.nom}${ami ? ` (${ami.nom})` : ''}` }, quiEst(x), (r) => {
      const cc = combatNow(); if (!cc) return;
      let n = cc.combattants.find((y) => y.id === x.id)?.principale ? cc : marquerAction(cc, x.id, 'principale'); // l'action principale est prise
      if (!r.reussi) { k.changer(n); showToast(`${m.nom} : raté.`, 'ok'); return; }
      let txt = `${m.nom} : réussi`;
      if (m.id === 'intimider') {
        const max = puissanceIntimidee(r.runes); let nb = 0;
        for (const y of enJeu(n).filter((z) => z.genre === 'adversaire')) if (max === null || (adv(y)?.puissance ?? 1) <= max) { n = poserEtat(n, y.id, 'Épuisé (round)'); nb++; }
        txt += `, ${nb} adversaire${nb > 1 ? 's' : ''} Épuisé${nb > 1 ? 's' : ''} jusqu'à la fin du round`;
      } else if (m.id === 'rallier') {
        const pos = positionsRalliees(r.runes); let nb = 0;
        for (const y of enJeu(n).filter((z) => z.genre === 'pj' && z.position && pos.includes(z.position))) { n = ajouterDesAttaque(n, y.id, 1); nb++; }
        n = poserEtat(n, x.id, 'Rallier (round)'); txt += `, ${nb} Héros gagnent 1d à leur prochaine attaque`;
      } else if (m.id === 'proteger' && ami) { n = ajouterDesSubie(n, ami.id, -desManoeuvre(r.runes)); txt += `, la prochaine attaque contre ${ami.nom} perd ${desManoeuvre(r.runes)}d`; }
      else { n = ajouterDesAttaque(n, x.id, desManoeuvre(r.runes)); txt += `, ${x.nom} gagne ${desManoeuvre(r.runes)}d à sa prochaine attaque à distance`; }
      k.changer(n); showToast(`${txt}.`, 'ok');
    });
  };

  // ---------- Rappel des règles ----------
  const ouvrirRegles = (): void => {
    const { d, corps, pied } = boite('Règles du combat (rappel)');
    for (const s of RAPPELS) { corps.append(el('h3', 'combat-groupe', s.titre)); const ul = el('ul', 'combat-regles'); for (const l of s.lignes) ul.append(el('li', '', l)); corps.append(ul); }
    corps.append(el('p', 'combat-aide', 'D\'après L\'Anneau Unique, 2e édition, et le mode Arpenteur (reformulé). Outil non officiel.'));
    pied.append(bouton('Fermer', true, () => d.close())); d.showModal();
  };

  return { nbAttaques, armesDe, attaqueDe, attaquer, manoeuvre, ouvrirRegles, basculerEtat };
}
