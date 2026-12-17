// Les tracés de voyage restent sur les cartes, dessinés « au crayon » (trait irrégulier, croix pour les étapes, rond au départ).
// Toucher le tracé cadre la fiche du voyage. Les tracés viennent des voyages de la bibliothèque : un voyage supprimé efface son tracé.
import type { EtatTable } from '../table/etat'; // état de la table (cartes posées)
import { bibliothequeVoyages, surChangementVoyages } from '../state/voyages'; // voyages
import { pointVersCanevas } from '../table/mesure'; // point de carte → canevas
import { cheminPoints, graineDe, traitCrayon } from '../table/croquis'; // traits au crayon

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

export interface FournituresTraces {
  monde: HTMLElement; // repère du canevas (les tracés suivent le zoom)
  etat: EtatTable; // état
  voir: (voyageId: string) => void; // cadre la fiche du voyage
}
export interface TracesCartes { rafraichir: () => void }

export function initTraces(f: FournituresTraces): TracesCartes {
  const dessins = new Map<string, { cle: string; el: SVGSVGElement }>(); // « voyage|carte posée » → dessin

  // Un tracé sur une carte posée.
  const construire = (voyageId: string, objetId: string): SVGSVGElement | null => {
    const v = bibliothequeVoyages().fiches.find((x) => x.id === voyageId); const o = f.etat.objets.find((x) => x.id === objetId);
    const tr = v?.trace; if (!v || !tr || !o) return null;
    const source = tr.chemin.length >= 2 ? tr.chemin : tr.etapes; if (source.length < 2) return null; // rien à dessiner
    const px = (p: { x: number; y: number }): { x: number; y: number } => pointVersCanevas(o, p); // en unités du canevas
    const pts = source.map(px); const g = graineDe(v.id);
    const pas = Math.max(6, o.w * 0.012); const amp = Math.max(1, o.w * 0.0035); // finesse et tremblé relatifs à la carte
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'trace-voyage'); svg.dataset.voyageId = v.id; svg.style.zIndex = String(o.z);
    const chemin = (classe: string, d: string): SVGPathElement => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', classe); p.setAttribute('d', d); p.setAttribute('fill', 'none'); svg.append(p); return p; };
    chemin('trace-halo', cheminPoints(traitCrayon(pts, amp, pas, g))); // halo clair : lisible sur fond sombre comme clair
    chemin('trace-crayon', cheminPoints(traitCrayon(pts, amp, pas, g + 1))); // première passe
    chemin('trace-crayon trace-crayon2', cheminPoints(traitCrayon(pts, amp * 1.3, pas * 1.2, g + 2))); // seconde passe, plus fine
    const croix = (p: { x: number; y: number }, r: number, seed: number): string => { const a = traitCrayon([{ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y + r }], r * 0.15, r, seed); const b = traitCrayon([{ x: p.x + r, y: p.y - r }, { x: p.x - r, y: p.y + r }], r * 0.15, r, seed + 1); return cheminPoints(a) + cheminPoints(b); };
    const r = Math.max(4, o.w * 0.006);
    chemin('trace-crayon', tr.etapes.slice(1).map((e, i) => croix(px(e), r, g + 10 + i)).join('')); // une croix par étape
    const d0 = px(tr.etapes[0] ?? source[0]); const anneau = traitCrayon(Array.from({ length: 13 }, (_, k) => ({ x: d0.x + r * 1.3 * Math.cos((k / 12) * 2 * Math.PI), y: d0.y + r * 1.3 * Math.sin((k / 12) * 2 * Math.PI) })), r * 0.1, r, g + 99);
    chemin('trace-crayon', cheminPoints(anneau)); // un rond au départ
    const hit = chemin('trace-hit', cheminPoints(pts)); hit.setAttribute('aria-label', `Voyage « ${v.nom} » : toucher pour voir la fiche`);
    // Toucher (sans glisser) le tracé : cadre la fiche. Un glisser ne passe pas ici (la table s'en charge) car on n'arrête que le début du geste sur le trait.
    let depart: { id: number; x: number; y: number } | null = null;
    hit.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.stopPropagation(); depart = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    hit.addEventListener('pointerup', (e) => { const d = depart; depart = null; if (d && d.id === e.pointerId && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) f.voir(v.id); });
    return svg;
  };

  const rafraichir = (): void => {
    const voulus = new Map<string, { cle: string }>();
    for (const v of bibliothequeVoyages().fiches) {
      const tr = v.trace; if (!tr) continue;
      for (const o of f.etat.objets) if (o.carteId === tr.carteId) voulus.set(`${v.id}|${o.id}`, { cle: `${tr.chemin.length}/${tr.etapes.length}/${v.nom}|${o.x},${o.y},${o.w},${o.z},${o.rogne.x},${o.rogne.y},${o.rogne.w},${o.rogne.h}|${o.iw}x${o.ih}` });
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
