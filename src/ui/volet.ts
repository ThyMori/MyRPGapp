// Volet de gauche : se déploie ou se ferme (bouton, Ctrl+B ; Échap le ferme sur téléphone). L'état est rendu à l'appelant pour être sauvegardé.
import { byId } from './dom'; // recherche d'élément

// Appelé quand le volet s'ouvre ou se ferme (pour sauvegarder le choix).
type Ecouteur = (ouvert: boolean) => void;

// Branche le volet. Rend la fonction qui l'ouvre ou le ferme.
export function initVolet(ouvertDepart: boolean, auChangement: Ecouteur): (ouvert: boolean) => void {
  const app = byId('app'); // la page entière : la classe d'état y est posée
  const voile = byId('voile'); // voile derrière le volet (téléphone)
  const etroit = window.matchMedia('(max-width: 699px)'); // téléphone : le volet recouvre la table
  // Ouvre ou ferme, puis prévient.
  const regler = (ouvert: boolean): void => {
    app.classList.toggle('volet-ferme', !ouvert); // la classe pilote tout l'affichage
    voile.hidden = !(ouvert && etroit.matches); // le voile n'existe que sur téléphone, volet ouvert
    byId('volet').inert = !ouvert; // un volet fermé n'est pas atteignable au clavier
    auChangement(ouvert); // sauvegarde
  };
  // Sur téléphone, on démarre fermé pour laisser la table visible.
  regler(etroit.matches ? false : ouvertDepart);
  byId('btn-volet-fermer').addEventListener('click', () => regler(false)); // flèche du volet
  byId('btn-volet-ouvrir').addEventListener('click', () => regler(true)); // bouton ≡ sur la table
  voile.addEventListener('click', () => regler(false)); // toucher le voile referme
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault(); // pas le « gras » du navigateur
      regler(app.classList.contains('volet-ferme')); // bascule
    } else if (e.key === 'Escape' && etroit.matches && !app.classList.contains('volet-ferme')) {
      regler(false); // Échap referme sur téléphone
    }
  });
  return regler;
}
