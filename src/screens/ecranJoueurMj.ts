// Côté MJ de l'écran joueur : ouvre la seconde fenêtre, lui envoie des copies masquées des cartes et les remet à jour en direct.
// Le MJ garde tout ; le joueur ne reçoit que des images déjà noircies (voir brouillardImage.ts).
import { CANAL, jetonsParElement, nettoyerMsgJoueur, type ElementJoueur, type JetonJoueur, type MsgMj } from '../table/ecranJoueur'; // protocole
import { ficheDe, teinteDePerso } from '../state/pjAnneau'; // PJ
import { adversaireDe } from '../state/pnjAnneau'; // copies de PNJ
import type { ObjetCarte } from '../table/objets'; // carte posée
import type { EtatTable } from '../table/etat'; // état de la table
import { imagePourJoueur } from './brouillardImage'; // image masquée
import { showToast } from '../ui/toast'; // messages

// Ce que la table fournit.
export interface FournituresMj {
  etat: EtatTable; // état (les cartes y sont)
  lire: (imageId: string) => Promise<string | undefined>; // image d'une carte
  surChangement: () => void; // des cartes ont changé (marque « envoyée ») : redessiner et sauver
}

// Ce que rend le module.
export interface EcranJoueurMj {
  ouvrir: () => void; // ouvre (ou ramène) la fenêtre joueur
  envoyer: (id: string) => void; // envoie une carte
  retirer: (id: string) => void; // retire une carte de l'écran joueur
  republierJetons: () => void; // un jeton a bougé, changé de visibilité ou un PJ a été autorisé : renvoie les jetons qui ont changé
  republier: (id: string) => void; // la carte a changé : renvoie si elle est sur l'écran joueur (léger délai)
  ouverte: () => boolean; // la fenêtre est-elle ouverte ?
}

// Signature de ce que voit le joueur d'une carte (pour ne renvoyer que si ça change).
function signature(o: ObjetCarte): string {
  return JSON.stringify([o.imageId, o.nom, o.rogne, o.brouillard ?? null]); // image, nom, cadre, brouillard
}

// Branche l'écran joueur côté MJ.
export function initEcranJoueurMj(f: FournituresMj): EcranJoueurMj {
  const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANAL); // canal entre fenêtres (absent : pas d'écran joueur)
  let fenetre: Window | null = null; // fenêtre joueur ouverte par nous
  const versions = new Map<string, number>(); // dernier numéro de version envoyé par carte
  const dernieres = new Map<string, string>(); // dernière signature envoyée par carte
  const minuteurs = new Map<string, number>(); // envois différés
  let compteur = Date.now(); // numéros de version croissants (même après un rechargement)
  const dernierJetons = new Map<string, string>(); // derniers jetons envoyés par élément (signature)
  const nomDe = (p: string): string => ficheDe(p)?.nom ?? adversaireDe(p)?.nom ?? '?'; // nom d'un PJ ou d'un PNJ
  const teinteDe = (p: string): number => (ficheDe(p) ? teinteDePerso(p) : (adversaireDe(p)?.teinte ?? teinteDePerso(p))); // couleur
  const jetonsDe = (): Map<string, JetonJoueur[]> => jetonsParElement(f.etat.objets, f.etat.jetons, f.etat.joueur.pj, nomDe, teinteDe); // jetons à montrer, par élément
  const trouver = (id: string): ObjetCarte | undefined => f.etat.objets.find((o) => o.id === id); // la carte

  // Fabrique l'élément à envoyer pour une carte.
  const fabriquer = async (o: ObjetCarte): Promise<ElementJoueur | null> => {
    const src = await f.lire(o.imageId); // image d'origine
    if (!src) return null; // introuvable
    const r = await imagePourJoueur(src, o); // masquée
    const jetons = jetonsDe().get(o.id) ?? []; dernierJetons.set(o.id, JSON.stringify(jetons)); // jetons à montrer dessus
    return { id: o.id, nom: o.nom, image: r.image, w: r.w, h: r.h, maj: ++compteur, jetons }; // élément
  };
  // Envoie une carte (nouvelle ou changée).
  const pousser = async (id: string): Promise<void> => {
    const o = trouver(id); if (!o || !o.joueur || !canal) return; // plus sur l'écran joueur
    const sig = signature(o); // ce que voit le joueur
    try {
      const e = await fabriquer(o); // image masquée
      const encore = trouver(id); if (!e || !encore || !encore.joueur) return; // changé entre-temps
      if (signature(encore) !== sig) { void pousser(id); return; } // modifiée pendant le calcul : on recommence
      versions.set(id, e.maj); dernieres.set(id, sig); // retenu
      canal.postMessage({ t: 'maj', element: e } satisfies MsgMj); // envoi
      api.republierJetons(); // des jetons ont pu bouger pendant la préparation
    } catch { showToast("Impossible de préparer l'image pour l'écran joueur.", 'error'); }
  };
  // Envoie tout (le joueur vient d'ouvrir sa fenêtre).
  const toutEnvoyer = async (): Promise<void> => {
    if (!canal) return; // pas de canal
    const liste: ElementJoueur[] = []; // éléments
    for (const o of f.etat.objets) {
      if (!o.joueur) continue; // pas sur l'écran joueur
      try { const e = await fabriquer(o); if (e) { liste.push(e); versions.set(o.id, e.maj); dernieres.set(o.id, signature(o)); } } catch { /* image illisible : sautée */ }
    }
    canal.postMessage({ t: 'tout', elements: liste } satisfies MsgMj); // état complet
  };

  canal?.addEventListener('message', (ev) => { if (nettoyerMsgJoueur(ev.data)) void toutEnvoyer(); }); // « bonjour » : on envoie tout

  // eslint-disable-next-line prefer-const
  let api: EcranJoueurMj; // (défini plus bas : pousser s'en sert)
  api = {
    ouvrir: () => {
      if (!canal) { showToast("Ce navigateur ne permet pas l'écran joueur (BroadcastChannel absent).", 'error'); return; } // pas possible
      if (fenetre && !fenetre.closed) { fenetre.focus(); return; } // déjà ouverte
      fenetre = window.open(`${location.pathname}?joueur`, 'myrpgapp-joueur', 'popup=yes,width=1280,height=800'); // seconde fenêtre (à glisser sur l'autre écran)
      if (!fenetre) showToast('La fenêtre a été bloquée : autorise les fenêtres pop-up pour ce site.', 'error'); // bloquée
    },
    envoyer: (id) => {
      const o = trouver(id); if (!o) return; // disparue
      if (!f.etat.objets.some((x) => x.id === id && x.joueur)) { f.etat.objets = f.etat.objets.map((x) => (x.id === id ? { ...x, joueur: true } : x)); f.surChangement(); } // marquée
      void pousser(id); // envoi
      if (!api.ouverte()) showToast("Envoyée. Ouvre l'écran joueur (menu « Écran joueur ») pour la montrer.", 'info'); // rappel
    },
    retirer: (id) => {
      window.clearTimeout(minuteurs.get(id)); minuteurs.delete(id); versions.delete(id); dernieres.delete(id); dernierJetons.delete(id); // oublie
      if (f.etat.objets.some((x) => x.id === id && x.joueur)) { f.etat.objets = f.etat.objets.map((x) => { if (x.id !== id) return x; const { joueur: _j, ...reste } = x; return reste; }); f.surChangement(); } // démarquée
      canal?.postMessage({ t: 'retire', id } satisfies MsgMj); // le joueur la retire
    },
    republierJetons: () => {
      if (!canal) return; // pas de canal
      for (const [id, jetons] of jetonsDe()) {
        const sig = JSON.stringify(jetons); // ce que voit le joueur
        if (dernierJetons.get(id) === sig) continue; // inchangé
        if (!versions.has(id)) continue; // l'élément n'est pas encore parti (il emportera ses jetons)
        dernierJetons.set(id, sig); canal.postMessage({ t: 'jetons', id, jetons } satisfies MsgMj); // envoi léger (sans l'image)
      }
    },
    republier: (id) => {
      const o = trouver(id); if (!o?.joueur) return; // pas concernée
      if (dernieres.get(id) === signature(o)) return; // le joueur voit déjà ça
      if (minuteurs.has(id)) return; // un envoi est déjà prévu
      minuteurs.set(id, window.setTimeout(() => { minuteurs.delete(id); void pousser(id); }, 150)); // petit délai : regroupe les traits de pinceau
    },
    ouverte: () => fenetre !== null && !fenetre.closed,
  };
  return api;
}
