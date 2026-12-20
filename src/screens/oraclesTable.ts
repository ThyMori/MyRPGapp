// Les feuilles d'oracle posées sur la table : dessin (la feuille de l'oracle avec son glyphe de dés), menu radial (appui long), déplacement.
// Elle montre le même oracle que le menu (aucune copie) ; le glyphe lance l'oracle comme dans le menu.
import { oraclesPerso, surChangementOracles } from '../state/oracles'; // oracles personnels
import { oracleDe, tousLesOracles } from '../table/oracles'; // les oracles
import { deplacerOracle, garderOraclesExistants, hauteurOracle, ordreOracle, poserOracle, retirerOracle, zoomerOracle, type ObjetOracle } from '../table/oraclesPoses'; // données des feuilles posées
import type { EtatTable } from '../table/etat'; // état de la table
import type { Rect } from '../table/vueSur'; // rectangle du canevas
import { versCanevas } from '../table/vue'; // géométrie de la vue
import { brancherDepot, type Glissee } from '../ui/pontCartes'; // glisser depuis le menu
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { creerFeuilleOracle, FEUILLE_ORACLE_L } from '../ui/feuilleOracle'; // la feuille
import type { PiloteOracles } from '../ui/voletOracles'; // lancer un oracle
import { showToast } from '../ui/toast'; // messages

export interface FournituresOraclesTable {
  table: HTMLElement; monde: HTMLElement; etat: EtatTable; sauver: () => void;
  zExtremes: () => { min: number; max: number }; cadrer: (r: Rect) => void; pilote: PiloteOracles;
}
export interface OraclesTable { redessiner: () => void; voir: (id: string) => boolean }

export function initOraclesTable(f: FournituresOraclesTable): OraclesTable {
  const { table, monde, etat } = f; // raccourcis
  const dessins = new Map<string, HTMLElement>(); // id → conteneur
  let choisi: string | null = null; // feuille en cours de déplacement
  const trouver = (id: string): ObjetOracle | undefined => etat.oracles.find((o) => o.id === id);
  const remplacer = (n: ObjetOracle): void => { etat.oracles = etat.oracles.map((o) => (o.id === n.id ? n : o)); };
  const zoom = (): number => etat.vue.zoom; // zoom courant

  // Place le conteneur et met la feuille à l'échelle.
  const placer = (o: ObjetOracle, e: HTMLElement): void => {
    e.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${hauteurOracle(o)}px;z-index:${o.z};${o.id === choisi ? `outline:${2 / zoom()}px solid var(--accent)` : ''}`;
    const fe = e.querySelector<HTMLElement>('.oracle-feuille'); if (fe) { fe.style.transform = `scale(${o.w / FEUILLE_ORACLE_L})`; fe.style.height = `${hauteurOracle(o) / (o.w / FEUILLE_ORACLE_L)}px`; }
  };
  const modifie = (): void => { synchroniser(); f.sauver(); };

  const entrees = (id: string): EntreeRadial[] => {
    const o = trouver(id); if (!o) return [];
    const l: EntreeRadial[] = [{ libelle: 'Lancer', signe: '🎲', action: () => f.pilote.utiliser(o.oracleId) }];
    l.push(choisi === id ? { libelle: 'Terminer', signe: '✓', action: () => choisir(null) } : { libelle: 'Placer', signe: '✥', action: () => choisir(id) });
    l.push({ libelle: 'Plein écran', signe: '⤢', action: () => f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurOracle(o) }) });
    l.push({ libelle: 'Plus grand', signe: '＋', action: () => { remplacer(zoomerOracle(o, 1.25)); modifie(); } });
    l.push({ libelle: 'Plus petit', signe: '－', action: () => { remplacer(zoomerOracle(o, 0.8)); modifie(); } });
    l.push({ libelle: 'Devant', signe: '▲', action: () => { etat.oracles = ordreOracle(etat.oracles, id, f.zExtremes().max + 1); modifie(); } });
    l.push({ libelle: 'Derrière', signe: '▼', action: () => { etat.oracles = ordreOracle(etat.oracles, id, f.zExtremes().min - 1); modifie(); } });
    l.push({ libelle: 'Retirer', signe: '🗑', danger: true, action: () => { etat.oracles = retirerOracle(etat.oracles, id); if (choisi === id) choisi = null; modifie(); } }); // l'oracle reste dans le menu
    return l;
  };

  // Calque de déplacement : un doigt (ou la souris) déplace la feuille ; ✓ pour terminer.
  const calque = (id: string, e: HTMLElement): void => {
    const c = document.createElement('div'); c.className = 'fiche-edition';
    const fin = document.createElement('button'); fin.type = 'button'; fin.className = 'fiche-fin'; fin.textContent = '✓'; fin.setAttribute('aria-label', 'Terminer le déplacement');
    fin.style.cssText = `width:${44 / zoom()}px;height:${44 / zoom()}px;font-size:${22 / zoom()}px;right:${8 / zoom()}px;top:${8 / zoom()}px;border-width:${2 / zoom()}px`;
    fin.addEventListener('pointerdown', (ev) => ev.stopPropagation()); fin.addEventListener('click', () => choisir(null));
    c.append(fin); e.append(c);
    let dep: { o: ObjetOracle; x: number; y: number } | null = null;
    c.addEventListener('pointerdown', (ev) => { const o = trouver(id); if (!o || ev.button !== 0 || ev.target === fin) return; ev.stopPropagation(); c.setPointerCapture(ev.pointerId); dep = { o, x: ev.clientX, y: ev.clientY }; });
    c.addEventListener('pointermove', (ev) => { if (!dep) return; const n = deplacerOracle(dep.o, (ev.clientX - dep.x) / zoom(), (ev.clientY - dep.y) / zoom()); remplacer({ ...n, z: trouver(id)?.z ?? n.z }); const o = trouver(id); if (o) placer(o, e); f.sauver(); });
    const lever = (): void => { dep = null; }; c.addEventListener('pointerup', lever); c.addEventListener('pointercancel', lever);
  };

  // (Re)construit la feuille d'une feuille posée.
  const construire = (o: ObjetOracle, e: HTMLElement): void => {
    e.querySelector('.oracle-feuille')?.remove();
    const or = oracleDe(oraclesPerso(), o.oracleId); if (!or) return;
    e.prepend(creerFeuilleOracle(or, { lancer: () => f.pilote.utiliser(o.oracleId), auto: () => f.pilote.auto(o.oracleId) }));
  };
  const creer = (o: ObjetOracle): HTMLElement => {
    const e = document.createElement('div'); e.className = 'objet-oracle'; e.dataset.objetId = o.id; e.dataset.objetType = 'oracle'; monde.append(e);
    e.addEventListener('pointerdown', (ev) => {
      if (ev.target instanceof Element && ev.target.closest('button')) { ev.stopPropagation(); return; } // le glyphe
      if (ev.button === 0) armerAppuiLong(ev, (x, y, pid) => ouvrirRadial(table, x, y, entrees(o.id), pid));
    });
    e.addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (!radialOuvert()) ouvrirRadial(table, ev.clientX, ev.clientY, entrees(o.id)); });
    return e;
  };

  function synchroniser(): void {
    const ids = new Set(etat.oracles.map((o) => o.id));
    for (const [id, e] of dessins) if (!ids.has(id)) { e.remove(); dessins.delete(id); }
    for (const o of etat.oracles) {
      let e = dessins.get(o.id);
      if (!e) { e = creer(o); dessins.set(o.id, e); construire(o, e); }
      const aCalque = e.querySelector('.fiche-edition') !== null;
      if (o.id === choisi && !aCalque) calque(o.id, e);
      if (o.id !== choisi && aCalque) e.querySelector('.fiche-edition')?.remove();
      placer(o, e);
    }
    if (choisi !== null && !ids.has(choisi)) choisi = null;
  }
  const choisir = (id: string | null): void => { if (choisi === id) return; choisi = id; synchroniser(); };
  const existants = (): Set<string> => new Set(tousLesOracles(oraclesPerso()).map((o) => o.id));

  brancherDepot((c: Glissee, clientX: number, clientY: number) => {
    if (!('oracle' in c)) return; // autre chose : un autre module
    const r = table.getBoundingClientRect(); const avant = etat.oracles.length;
    etat.oracles = poserOracle(etat.oracles, crypto.randomUUID(), c.oracle.oracleId, versCanevas(etat.vue, clientX - r.left, clientY - r.top), f.zExtremes().max);
    if (etat.oracles.length === avant) { showToast('Trop de feuilles sur la table.', 'error'); return; }
    modifie();
  });
  // L'oracle a changé (modifié ou supprimé) : on redessine les feuilles ; une feuille d'oracle supprimé disparaît.
  surChangementOracles(() => {
    const restantes = garderOraclesExistants(etat.oracles, existants()); if (restantes.length !== etat.oracles.length) { etat.oracles = restantes; f.sauver(); }
    for (const [id, e] of dessins) { const o = trouver(id); if (o) construire(o, e); }
    synchroniser();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && choisi && !document.querySelector('dialog[open]')) choisir(null); });
  etat.oracles = garderOraclesExistants(etat.oracles, existants());
  synchroniser();
  return { redessiner: () => { for (const o of etat.oracles) { const e = dessins.get(o.id); if (e) placer(o, e); } }, voir: (id) => { const o = trouver(id); if (!o) return false; f.cadrer({ x: o.x, y: o.y, w: o.w, h: hauteurOracle(o) }); return true; } };
}
