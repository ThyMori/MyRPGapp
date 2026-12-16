// La table : un canevas infini (déplacer, zoomer) avec un fond au choix. Seul fichier qui touche au DOM de la table ; l'état est dans src/table/etat.ts.
import { vueTout } from '../table/vueTout'; // vue « voir tout »
import { loadJson, saveJson } from '../state/storage'; // stockage local
import { FONDS, couleurSure, fondDe, nettoyerEtat, tailleFond, decalageFond, type EtatTable } from '../table/etat'; // état et fonds
import { deplacer, facteurMolette, pasDeGrille, pincer, zoomerAutour, type Pt, type Vue } from '../table/vue'; // géométrie
import { byId } from '../ui/dom'; // recherche d'élément
import { initVolet } from '../ui/volet'; // volet de gauche
import { initObjets, type ObjetsTable } from './objetsTable'; // cartes posées

const CLE = 'table-vierge'; // clé de stockage (les anciennes données de l'app ne sont pas touchées)

// Branche la table, le volet et le choix de texture.
export function initTable(): void {
  const table = byId('table'); // zone de la table
  const monde = byId('table-monde'); // repère du canevas
  const etat: EtatTable = nettoyerEtat(loadJson(CLE)); // état sauvegardé, nettoyé
  let minuteur: number | undefined; // sauvegarde différée
  let objets: ObjetsTable | undefined; // cartes posées (créées plus bas)

  // Sauvegarde un peu plus tard (évite d'écrire à chaque mouvement).
  const sauver = (): void => {
    window.clearTimeout(minuteur); // annule la précédente
    minuteur = window.setTimeout(() => void saveJson(CLE, etat), 300); // écrit dans 0,3 s
  };

  // Dessine le fond et le repère selon l'état.
  const afficher = (): void => {
    const { tx, ty, zoom } = etat.vue; // vue courante
    monde.style.transform = `translate(${tx}px, ${ty}px) scale(${zoom})`; // les objets suivent la vue
    objets?.redessiner(); // les poignées suivent aussi
    const fond = fondDe(etat.fond); // fond choisi
    if (fond.fichier) {
      const t = tailleFond(zoom); // taille d'une tuile à l'écran
      table.style.backgroundColor = ''; // pas de couleur pleine
      table.style.backgroundImage = `url(/table/${fond.fichier})`; // texture
      table.style.backgroundSize = `${t}px ${t}px`; // suit le zoom exactement
      table.style.backgroundPosition = `${decalageFond(tx, t)}px ${decalageFond(ty, t)}px`; // collée au canevas
    } else {
      const pas = pasDeGrille(zoom); // pas du quadrillage
      table.style.backgroundColor = etat.couleur; // couleur pleine
      const fin = 'rgb(255 255 255 / 0.055)', gros = 'rgb(255 255 255 / 0.13)'; // traits fins et traits tous les 5 carreaux
      const trait = (c: string, angle: string): string => `linear-gradient(${angle}, ${c} 1px, transparent 1px)`; // un trait de 1 px
      table.style.backgroundImage = [trait(gros, '180deg'), trait(gros, '90deg'), trait(fin, '180deg'), trait(fin, '90deg')].join(', '); // gros d'abord (dessus)
      const g = pas * 5; // pas des gros traits
      table.style.backgroundSize = `${g}px ${g}px, ${g}px ${g}px, ${pas}px ${pas}px, ${pas}px ${pas}px`; // 2 échelles
      const [gx, gy, fx, fy] = [decalageFond(tx, g), decalageFond(ty, g), decalageFond(tx, pas), decalageFond(ty, pas)]; // décalages petits et précis
      table.style.backgroundPosition = `${gx}px ${gy}px, ${gx}px ${gy}px, ${fx}px ${fy}px, ${fx}px ${fy}px`; // collés au canevas
    }
  };

  // Change la vue puis redessine.
  const regler = (v: Vue): void => {
    etat.vue = v; // nouvelle vue
    afficher(); // redessine
    sauver(); // mémorise
  };

  // Volet de gauche (ouvert ou fermé : mémorisé).
  initVolet(etat.volet, (ouvert) => {
    etat.volet = ouvert; // mémorise
    sauver(); // sauvegarde
  });

  // Choix de la texture : une pastille par fond.
  const zoneFonds = byId('fonds'); // conteneur des pastilles
  const ligneCouleur = byId('couleur-ligne'); // réglage de la couleur unie
  const champCouleur = byId<HTMLInputElement>('couleur'); // sélecteur de couleur
  const pastilles = new Map<string, HTMLButtonElement>(); // id → bouton
  for (const f of FONDS) {
    const b = document.createElement('button'); // pastille
    b.type = 'button'; // pas un envoi de formulaire
    b.className = 'fond'; // style
    b.setAttribute('role', 'radio'); // un seul choix possible
    b.textContent = f.nom; // texte, jamais de HTML
    if (f.fichier) b.style.setProperty('--apercu', `url(/table/${f.fichier})`); // aperçu de la texture
    else b.style.setProperty('--apercu', 'none'); // uni : couleur de la table
    b.addEventListener('click', () => {
      etat.fond = f.id; // nouveau fond
      marquer(); // met l'interface à jour
      afficher(); // redessine
      sauver(); // mémorise
    });
    zoneFonds.append(b); // ajoute
    pastilles.set(f.id, b); // retient
  }
  // Coche la pastille du fond courant et montre le réglage de couleur seulement pour l'uni.
  const marquer = (): void => {
    for (const [id, b] of pastilles) b.setAttribute('aria-checked', String(id === etat.fond)); // coche
    ligneCouleur.hidden = fondDe(etat.fond).fichier !== ''; // couleur : uniquement pour l'uni
  };
  champCouleur.value = couleurSure(etat.couleur); // valeur affichée
  champCouleur.addEventListener('input', () => {
    etat.couleur = couleurSure(champCouleur.value); // couleur sûre
    afficher(); // redessine
    sauver(); // mémorise
  });
  // « Voir tout » : une seule logique pour le bouton du volet et le glyphe de la table.
  const voirTout = (): void => { const r = table.getBoundingClientRect(); regler(vueTout(etat.objets, r.width, r.height)); };
  byId('btn-recentrer').addEventListener('click', voirTout);
  byId('btn-voir-tout').addEventListener('click', voirTout);
  marquer(); // état initial

  // Gestes : un doigt ou la souris déplace, deux doigts pincent, la molette zoome.
  const pointeurs = new Map<number, Pt>(); // pointeurs enfoncés (position à l'écran)
  let depart: { v: Vue; a: Pt; b: Pt } | null = null; // début d'un pincement
  const position = (e: PointerEvent): Pt => {
    const r = table.getBoundingClientRect(); // la table peut être décalée par le volet
    return { x: e.clientX - r.left, y: e.clientY - r.top }; // position dans la table
  };
  objets = initObjets({ table, monde, etat, sauver }); // cartes posées sur la table
  table.addEventListener('pointerdown', (e) => {
    objets?.deselectionner(); // un clic dans le vide désélectionne (les cartes arrêtent l'événement avant)
    table.setPointerCapture(e.pointerId); // on suit le doigt même hors de la table
    pointeurs.set(e.pointerId, position(e)); // retient
    table.classList.add('saisie'); // curseur « main fermée »
    if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts
      depart = { v: etat.vue, a, b }; // début du pincement
    }
  });
  table.addEventListener('pointermove', (e) => {
    const avant = pointeurs.get(e.pointerId); // dernière position de ce pointeur
    if (!avant) return; // pas enfoncé
    const p = position(e); // nouvelle position
    pointeurs.set(e.pointerId, p); // met à jour
    if (pointeurs.size === 1) regler(deplacer(etat.vue, p.x - avant.x, p.y - avant.y)); // un doigt : glisse
    else if (pointeurs.size === 2 && depart) {
      const [a, b] = [...pointeurs.values()]; // les deux doigts maintenant
      regler(pincer(depart.v, depart.a, depart.b, a, b)); // déplace et zoome
    }
  });
  const lacher = (e: PointerEvent): void => {
    pointeurs.delete(e.pointerId); // ce pointeur est levé
    depart = null; // fin du pincement
    if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; depart = { v: etat.vue, a, b }; } // il en reste deux (trois doigts posés) : nouveau départ
    if (pointeurs.size === 0) table.classList.remove('saisie'); // curseur normal
  };
  table.addEventListener('pointerup', lacher); // doigt levé
  table.addEventListener('pointercancel', lacher); // geste interrompu
  table.addEventListener('wheel', (e) => {
    e.preventDefault(); // la page ne défile pas
    const p = { x: e.clientX - table.getBoundingClientRect().left, y: e.clientY - table.getBoundingClientRect().top }; // curseur
    regler(zoomerAutour(etat.vue, facteurMolette(e.deltaY, e.deltaMode, e.ctrlKey), p.x, p.y)); // zoom autour du curseur
  }, { passive: false });

  window.addEventListener('pagehide', () => void saveJson(CLE, etat)); // dernière sauvegarde à la fermeture
  afficher(); // premier dessin
}
