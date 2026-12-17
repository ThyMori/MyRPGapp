// Dessin d'un voyage sur une carte de la table : on glisse l'outil « Nouveau voyage » sur une carte à grille hexagonale, puis un toucher par étape (le point se cale sur le centre de l'hexagone) ;
// les étapes sont reliées par des hexagones voisins. « Arrivée » termine : le nom est demandé et la fiche Voyage s'ouvre avec l'itinéraire déjà tracé.
// La logique (réseau d'hexagones, lignes, ramener le tracé à la fiche) est pure et testée dans src/table/trajet.ts.
import type { EtatTable } from '../table/etat'; // état de la table
import { echelleDefinie, distanceTexte, pointDeCarte, pointVersCanevas } from '../table/mesure'; // carte posée ↔ canevas, échelle
import { ajouterEtape, celluleDuPoint, centreCellule, dispositionDe, itineraireDeFiche, pasDuTrajet, reseau, trajetDesEtapes, type Cellule } from '../table/trajet'; // trajet
import type { ObjetCarte } from '../table/objets'; // carte posée
import type { TraceVoyage } from '../pj/voyage'; // tracé gardé dans le voyage
import { voyageDe } from '../state/voyages'; // voyage à modifier
import { saisirTexte } from '../ui/dialogue'; // nom du voyage
import { showToast } from '../ui/toast'; // messages
import { radialOuvert } from '../ui/menuRadial'; // menu radial ouvert ?

const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

export interface FournituresTrajet {
  table: HTMLElement; // zone de la table
  etat: EtatTable; // état (cartes, vue)
  majTrace: (voyageId: string, trace: TraceVoyage, itineraire: number[]) => void; // remplace le tracé d'un voyage existant
  terminer: (nom: string, trace: TraceVoyage, itineraire: number[], carte: { x: number; y: number; w: number; h: number }) => void; // crée le voyage avec son tracé
}
export interface TrajetTable {
  brancherOutil: (bouton: HTMLElement, clic: () => void) => void; // toucher = clic ; glisser sur la table = dessin
  editer: (voyageId: string, carteObjetId: string) => void; // reprend le tracé d'un voyage pour le modifier
  actif: () => boolean; // un dessin est en cours ?
  redessiner: () => void; // la vue a changé
}

export function initTrajet(f: FournituresTrajet): TrajetTable {
  const { table, etat } = f;
  let carteId: string | null = null; // objet carte dessiné (null = pas de dessin)
  let etapes: Cellule[] = []; // hexagones cliqués
  let voyageEdite: string | null = null; // voyage dont on modifie le tracé (null = nouveau voyage)

  // — Calque d'affichage (pixels d'écran) et barre —
  const calque = document.createElement('div'); calque.className = 'mesure-etiquettes'; calque.style.zIndex = '6'; calque.hidden = true;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'mesure-svg');
  const hexas = document.createElementNS(NS, 'path'); hexas.setAttribute('class', 'trajet-hex');
  const ligne = document.createElementNS(NS, 'polyline'); ligne.setAttribute('fill', 'none'); ligne.setAttribute('class', 'mesure-ligne'); ligne.setAttribute('stroke-linejoin', 'round');
  const points = document.createElementNS(NS, 'path'); points.setAttribute('fill', 'none'); points.setAttribute('class', 'mesure-points'); points.setAttribute('stroke-linecap', 'round');
  svg.append(hexas, ligne, points); calque.append(svg); table.append(calque);
  const barre = document.createElement('div'); barre.className = 'mesure-volee trajet-barre'; barre.hidden = true;
  const bouton = (t: string, clic: () => void, primaire = false): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mesure-bouton' + (primaire ? ' btn-primary' : ''); b.textContent = t; b.addEventListener('click', clic); return b; };
  const texte = document.createElement('span'); texte.className = 'mesure-total';
  const btnRetour = bouton('Annuler le dernier point', () => { etapes = etapes.slice(0, -1); dessiner(); });
  const btnArrivee = bouton('Arrivée', () => void arrivee(), true);
  const btnAbandon = bouton('Abandonner', () => abandonner());
  barre.append(texte, btnRetour, btnArrivee, btnAbandon); barre.addEventListener('pointerdown', (e) => e.stopPropagation()); table.append(barre);

  const carte = (): ObjetCarte | undefined => etat.objets.find((o) => o.id === carteId);
  const ratioDe = (o: ObjetCarte): number => o.iw / o.ih; // largeur / hauteur de l'image

  function abandonner(): void { carteId = null; etapes = []; voyageEdite = null; dessiner(); }

  // Redessine le tracé d'après la vue.
  function dessiner(): void {
    const o = carte(); const g = o?.grille;
    if (carteId !== null && (!o || !g || !g.actif)) { carteId = null; etapes = []; } // carte retirée ou grille éteinte
    const actif = carteId !== null && o !== undefined && g !== undefined;
    calque.hidden = !actif; barre.hidden = !actif; table.classList.toggle('mesure-volee-active', actif);
    if (!actif || !o || !g) return;
    const n = reseau(ratioDe(o), g); const disp = dispositionDe(n);
    const v = etat.vue; const ecran = (p: { x: number; y: number }): { x: number; y: number } => { const c = pointVersCanevas(o, p); return { x: v.tx + c.x * v.zoom, y: v.ty + c.y * v.zoom }; };
    const trajet = trajetDesEtapes(etapes, disp);
    const a0 = n.plat ? 0 : Math.PI / 6;
    hexas.setAttribute('d', trajet.map((k) => { const c = centreCellule(n, k); return Array.from({ length: 6 }, (_, i) => { const q = ecran({ x: c.x + n.R * Math.cos(a0 + (i * Math.PI) / 3), y: c.y + n.R * Math.sin(a0 + (i * Math.PI) / 3) }); return `${i === 0 ? 'M' : 'L'}${q.x} ${q.y}`; }).join('') + 'Z'; }).join(''));
    ligne.setAttribute('points', trajet.map((k) => { const q = ecran(centreCellule(n, k)); return `${q.x},${q.y}`; }).join(' '));
    points.setAttribute('d', etapes.map((k) => { const q = ecran(centreCellule(n, k)); return `M${q.x} ${q.y}L${q.x} ${q.y}`; }).join(''));
    const pas = pasDuTrajet(trajet); const dist = echelleDefinie(g) ? ` · ${distanceTexte(pas * g.echelle, g.unite)}` : '';
    texte.textContent = etapes.length === 0 ? 'Voyage : touche la carte, un point par étape' : `Voyage : ${etapes.length} étape${etapes.length > 1 ? 's' : ''} · ${trajet.length} hexagone${trajet.length > 1 ? 's' : ''}${dist}`;
    btnRetour.hidden = etapes.length === 0; btnArrivee.disabled = etapes.length < 2;
  }

  // Termine : demande le nom, puis crée le voyage.
  async function arrivee(): Promise<void> {
    const o = carte(); const g = o?.grille; if (!o || !g || etapes.length < 2) { showToast('Pose au moins deux points : le départ et l\'arrivée.', 'error'); return; }
    const modif = voyageEdite; // modification d'un voyage existant : pas de nom à redemander
    const nom = modif ? '' : await saisirTexte('Nom du voyage (ex. : Vers Bree, De Bree à Fondcombe, À la recherche de…)', '', 'Créer');
    if (nom === null || (!modif && nom.trim() === '')) return; // annulé : le dessin continue
    const n = reseau(ratioDe(o), g); const trajet = trajetDesEtapes(etapes, dispositionDe(n));
    const trace: TraceVoyage = { carteId: o.carteId, nom: o.nom, etapes: etapes.map((k) => centreCellule(n, k)), chemin: trajet.map((k) => centreCellule(n, k)), hexagones: trajet.length, couleur: voyageEdite ? (voyageDe(voyageEdite)?.trace?.couleur ?? '') : '', distance: echelleDefinie(g) ? distanceTexte(pasDuTrajet(trajet) * g.echelle, g.unite) : '' };
    const itineraire = itineraireDeFiche(trajet.map((k) => centreCellule(n, k)), n.t);
    const h = (o.w * (o.rogne.h * o.ih)) / (o.rogne.w * o.iw); // hauteur affichée de la carte
    abandonner(); if (modif) f.majTrace(modif, trace, itineraire); else f.terminer(nom, trace, itineraire, { x: o.x, y: o.y, w: o.w, h });
  }

  // Un toucher simple sur la carte dessinée pose une étape ; un glisser déplace la table comme d'habitude.
  let touche: { id: number; x: number; y: number; bouge: boolean } | null = null;
  table.addEventListener('pointerdown', (e) => { touche = carteId !== null && e.isPrimary && e.button === 0 && !(e.target instanceof Element && e.target.closest('.mesure-volee')) ? { id: e.pointerId, x: e.clientX, y: e.clientY, bouge: false } : null; }, true);
  table.addEventListener('pointermove', (e) => { if (touche && touche.id === e.pointerId && Math.hypot(e.clientX - touche.x, e.clientY - touche.y) > 6) touche.bouge = true; }, true);
  table.addEventListener('pointerup', (e) => {
    const t = touche; touche = null; const o = carte(); const g = o?.grille;
    if (!t || t.bouge || t.id !== e.pointerId || !o || !g || radialOuvert()) return;
    const r = table.getBoundingClientRect(); const v = etat.vue;
    const q = pointDeCarte(o, (e.clientX - r.left - v.tx) / v.zoom, (e.clientY - r.top - v.ty) / v.zoom); // point sur la carte
    if (!q) return; // hors de la carte
    etapes = ajouterEtape(etapes, celluleDuPoint(reseau(ratioDe(o), g), q)); dessiner();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (carteId === null || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    abandonner();
  });

  // Démarre le dessin sur la carte qui est sous le point (écran), s'il y en a une avec une grille.
  const demarrer = (cx: number, cy: number): void => {
    const r = table.getBoundingClientRect(); const v = etat.vue;
    const wx = (cx - r.left - v.tx) / v.zoom, wy = (cy - r.top - v.ty) / v.zoom;
    const dessus = [...etat.objets].sort((a, b) => b.z - a.z).find((o) => pointDeCarte(o, wx, wy) !== null); // la carte du dessus
    if (!dessus) { showToast("Lâche l'outil sur une carte pour dessiner le voyage.", 'info'); return; }
    if (!dessus.grille?.actif) { showToast("Cette carte n'a pas de grille hexagonale : ouvre-la en grand et affiche la grille.", 'error'); return; }
    carteId = dessus.id; etapes = []; dessiner(); showToast('Touche un hexagone par étape, puis « Arrivée ».', 'info');
  };

  // Reprend le tracé d'un voyage sur sa carte pour le modifier (les étapes existantes sont rechargées ; Arrivée remplace le tracé et l'itinéraire de la fiche).
  const editer = (voyageId: string, carteObjetId: string): void => {
    const v = voyageDe(voyageId); const o = etat.objets.find((x) => x.id === carteObjetId); const g = o?.grille;
    if (!v?.trace || !o || !g?.actif) { showToast("Cette carte n'a plus de grille hexagonale : affiche-la pour modifier le tracé.", 'error'); return; }
    const n = reseau(ratioDe(o), g);
    carteId = o.id; voyageEdite = voyageId; etapes = v.trace.etapes.reduce<Cellule[]>((l, p) => ajouterEtape(l, celluleDuPoint(n, p)), []); dessiner();
    showToast('Touche pour ajouter des étapes ; « Annuler le dernier point » en retire ; « Arrivée » valide.', 'info');
  };

  // Outil : toucher = clic ; glisser sur la table = dessin sur la carte lâchée.
  const brancherOutil = (b: HTMLElement, clic: () => void): void => {
    let supprime = false; // le dernier geste était un glisser : le clic qui peut suivre est ignoré
    b.style.touchAction = 'none';
    b.addEventListener('click', () => { if (supprime) { supprime = false; return; } clic(); });
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; supprime = false;
      const x0 = e.clientX, y0 = e.clientY; let fantome: HTMLElement | null = null;
      const bouge = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        if (!fantome && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) { fantome = b.cloneNode(true) as HTMLElement; fantome.removeAttribute('id'); fantome.classList.add('outil-fantome'); document.body.append(fantome); }
        if (fantome) { fantome.style.left = `${ev.clientX}px`; fantome.style.top = `${ev.clientY}px`; }
      };
      const fin = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', fin, true);
        const glisse = fantome !== null; fantome?.remove(); fantome = null;
        if (!glisse) return; // simple toucher : le clic suit
        supprime = true;
        if (ev.type === 'pointercancel') return;
        const sur = document.elementFromPoint(ev.clientX, ev.clientY);
        if (sur && table.contains(sur) && !sur.closest('.coin-droit, .barre-des, .chat, .mesure-volee')) demarrer(ev.clientX, ev.clientY);
      };
      window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', fin, true);
    });
  };
  return { brancherOutil, editer, actif: () => carteId !== null, redessiner: dessiner };
}
