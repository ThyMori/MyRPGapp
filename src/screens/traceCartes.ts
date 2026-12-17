// Les tracés de voyage restent sur les cartes, dessinés « au crayon » (trait irrégulier, rond au départ, sans croix d'étape).
// Toucher le tracé cadre la fiche du voyage. Les tracés viennent des voyages de la bibliothèque : un voyage supprimé efface son tracé.
import type { EtatTable } from '../table/etat'; // état de la table (cartes posées)
import { bibliothequeVoyages, surChangementVoyages } from '../state/voyages'; // voyages
import { pointVersCanevas } from '../table/mesure'; // point de carte → canevas
import { enregistrerVoyage, remplacerVoyages } from '../state/voyages'; // écriture des voyages
import { supprimerVoyage, renommerVoyage } from '../pj/voyage'; // liste des voyages
import { ouvrirRadial, radialOuvert, type EntreeRadial } from '../ui/menuRadial'; // menu radial
import { armerAppuiLong } from '../ui/appuiLong'; // appui long
import { choisirAction, confirmer, saisirTexte } from '../ui/dialogue'; // boîtes
import { COULEURS_TRACE } from '../pj/voyageCouleurs'; // couleurs au choix
import { cheminPoints, graineDe, traitCrayon } from '../table/croquis'; // traits au crayon

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

export interface FournituresTraces {
  table: HTMLElement; // zone de la table (le menu radial s'y ouvre)
  monde: HTMLElement; // repère du canevas (les tracés suivent le zoom)
  editer: (voyageId: string, carteObjetId: string) => void; // reprend le tracé pour le modifier
  etat: EtatTable; // état
  voir: (voyageId: string) => void; // cadre la fiche du voyage
}
export interface TracesCartes { rafraichir: () => void }

export function initTraces(f: FournituresTraces): TracesCartes {
  const dessins = new Map<string, { cle: string; el: SVGSVGElement }>(); // « voyage|carte posée » → dessin

  // Menu radial d'un tracé : ouvrir la fiche, couleur, modifier le tracé, renommer, effacer le tracé, supprimer le voyage.
  const entrees = (voyageId: string, objetId: string): EntreeRadial[] => {
    const v = bibliothequeVoyages().fiches.find((x) => x.id === voyageId); if (!v) return [];
    return [
      { libelle: 'Ouvrir la fiche', signe: '📖', action: () => f.voir(voyageId) },
      { libelle: 'Couleur', signe: '●', action: () => { void (async () => { const c = await choisirAction(`Couleur du tracé de « ${v.nom} »`, COULEURS_TRACE.map((x) => x.nom)); const t = bibliothequeVoyages().fiches.find((x) => x.id === voyageId); if (c !== null && t?.trace) enregistrerVoyage({ ...t, trace: { ...t.trace, couleur: COULEURS_TRACE[c].valeur }, modifie: Date.now() }, 'table:trace'); })(); } },
      { libelle: 'Modifier le tracé', signe: '✎', action: () => f.editer(voyageId, objetId) },
      { libelle: 'Renommer', signe: 'Aa', action: () => { void (async () => { const n = await saisirTexte('Renommer le voyage', v.nom); if (n !== null && n.trim() !== '') remplacerVoyages(renommerVoyage(bibliothequeVoyages(), voyageId, n, Date.now()), 'table:trace'); })(); } },
      { libelle: 'Effacer le tracé', signe: '⌫', danger: true, action: () => { void (async () => { if (await confirmer('Effacer le tracé ?', `Le tracé de « ${v.nom} » disparaît de la carte ; le voyage et sa fiche restent.`, 'Effacer')) { const t = bibliothequeVoyages().fiches.find((x) => x.id === voyageId); if (t) enregistrerVoyage({ ...t, trace: null, modifie: Date.now() }, 'table:trace'); } })(); } },
      { libelle: 'Supprimer le voyage', signe: '🗑', danger: true, action: () => { void (async () => { if (await confirmer('Supprimer le voyage ?', `« ${v.nom} » sera supprimé avec son tracé. C'est définitif.`, 'Supprimer')) remplacerVoyages(supprimerVoyage(bibliothequeVoyages(), voyageId), 'table:trace'); })(); } },
    ];
  };

  // Un tracé sur une carte posée.
  const construire = (voyageId: string, objetId: string): SVGSVGElement | null => {
    const v = bibliothequeVoyages().fiches.find((x) => x.id === voyageId); const o = f.etat.objets.find((x) => x.id === objetId);
    const tr = v?.trace; if (!v || !tr || !o) return null;
    const source = tr.chemin.length >= 2 ? tr.chemin : tr.etapes; if (source.length < 2) return null; // rien à dessiner
    const px = (p: { x: number; y: number }): { x: number; y: number } => pointVersCanevas(o, p); // en unités du canevas
    const pts = source.map(px); const g = graineDe(v.id);
    const pas = Math.max(5, o.w * 0.01); const amp = Math.max(0.6, o.w * 0.002); // finesse et tremblé relatifs à la carte
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'trace-voyage'); svg.dataset.voyageId = v.id; svg.style.zIndex = String(o.z); if (tr.couleur) svg.style.setProperty('--trace', tr.couleur);
    const chemin = (classe: string, d: string): SVGPathElement => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', classe); p.setAttribute('d', d); p.setAttribute('fill', 'none'); svg.append(p); return p; };
    chemin('trace-halo', cheminPoints(traitCrayon(pts, amp, pas, g))); // halo clair : lisible sur fond sombre comme clair
    chemin('trace-crayon', cheminPoints(traitCrayon(pts, amp, pas, g + 1))); // première passe
    chemin('trace-crayon trace-crayon2', cheminPoints(traitCrayon(pts, amp * 1.3, pas * 1.2, g + 2))); // seconde passe, plus fine
    const r = Math.max(2.5, o.w * 0.0035); // rayon du rond de départ (pas de croix : les marques d'étape viendront des règles de voyage)
    const d0 = px(tr.etapes[0] ?? source[0]); const anneau = traitCrayon(Array.from({ length: 13 }, (_, k) => ({ x: d0.x + r * 1.3 * Math.cos((k / 12) * 2 * Math.PI), y: d0.y + r * 1.3 * Math.sin((k / 12) * 2 * Math.PI) })), r * 0.1, r, g + 99);
    chemin('trace-crayon', cheminPoints(anneau)); // un rond au départ
    // Événements de la fiche : une pastille numérotée sur l'hexagone du tracé (la feuille et le trajet montrent les mêmes événements).
    const n = v.itineraire.length;
    v.evenements.forEach((ev, k) => {
      const rang = ev.hex === null ? -1 : v.itineraire.indexOf(ev.hex); if (rang < 0 || source.length < 1) return;
      const idx = n > 1 ? Math.round((rang * (source.length - 1)) / (n - 1)) : 0; const c = pts[Math.min(idx, pts.length - 1)];
      const rond = document.createElementNS(NS, 'circle'); rond.setAttribute('class', 'trace-evt'); rond.setAttribute('cx', String(c.x)); rond.setAttribute('cy', String(c.y)); rond.setAttribute('r', String(Math.max(3, o.w * 0.005))); svg.append(rond);
      const t = document.createElementNS(NS, 'text'); t.setAttribute('class', 'trace-evt-num'); t.setAttribute('x', String(c.x)); t.setAttribute('y', String(c.y)); t.setAttribute('text-anchor', 'middle'); t.setAttribute('dominant-baseline', 'central'); t.textContent = String(k + 1); svg.append(t);
    });
    const hit = chemin('trace-hit', cheminPoints(pts)); hit.setAttribute('aria-label', `Voyage « ${v.nom} » : toucher pour voir la fiche`);
    // Toucher (sans glisser) le tracé : cadre la fiche. Un glisser ne passe pas ici (la table s'en charge) car on n'arrête que le début du geste sur le trait.
    let depart: { id: number; x: number; y: number } | null = null;
    hit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; e.stopPropagation(); depart = { id: e.pointerId, x: e.clientX, y: e.clientY };
      armerAppuiLong(e, (x, y, pid) => { depart = null; ouvrirRadial(f.table, x, y, entrees(v.id, o.id), pid); }); // appui long : menu radial du tracé
    });
    hit.addEventListener('contextmenu', (e) => { e.preventDefault(); depart = null; if (!radialOuvert()) ouvrirRadial(f.table, e.clientX, e.clientY, entrees(v.id, o.id)); }); // clic droit
    hit.addEventListener('pointerup', (e) => { const d = depart; depart = null; if (d && d.id === e.pointerId && !radialOuvert() && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) f.voir(v.id); });
    return svg;
  };

  const rafraichir = (): void => {
    const voulus = new Map<string, { cle: string }>();
    for (const v of bibliothequeVoyages().fiches) {
      const tr = v.trace; if (!tr) continue;
      for (const o of f.etat.objets) if (o.carteId === tr.carteId) voulus.set(`${v.id}|${o.id}`, { cle: `${tr.chemin.length}/${tr.etapes.length}/${v.nom}/${tr.couleur}/${v.itineraire.join(',')}/${v.evenements.map((e) => e.hex).join(',')}|${o.x},${o.y},${o.w},${o.z},${o.rogne.x},${o.rogne.y},${o.rogne.w},${o.rogne.h}|${o.iw}x${o.ih}` });
    }
    for (const [k, d] of dessins) if (!voulus.has(k)) { d.el.remove(); dessins.delete(k); } // voyage supprimé ou carte retirée
    for (const [k, w] of voulus) {
      const ancien = dessins.get(k); if (ancien && ancien.cle === w.cle) continue; // déjà à jour
      ancien?.el.remove(); const [vid, oid] = k.split('|'); const el = construire(vid, oid);
      if (el) { f.monde.append(el); dessins.set(k, { cle: w.cle, el }); } else dessins.delete(k);
    }
  };
  surChangementVoyages(() => rafraichir());
  rafraichir();
  return { rafraichir };
}
