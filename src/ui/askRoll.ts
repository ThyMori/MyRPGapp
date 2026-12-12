// Demande à la personne le résultat d'un dé qu'elle a lancé elle-même (mode « dés réels »).
import { lireDe } from '../oracles/oracles'; // lecture d'un dé tapé
import { byId } from './dom'; // éléments
import { openDialog } from './dialogs'; // fenêtres

// Ouvre la fenêtre et rend le dé tapé (1 à `max`), ou null si on annule.
export function demanderDe(titre: string, max: number): Promise<number | null> {
  return new Promise((resolve) => {
    const d = byId<HTMLDialogElement>('dialog-ask-roll'); // fenêtre
    const champ = byId<HTMLInputElement>('ask-roll-input'); // champ du résultat
    const erreur = byId('ask-roll-err'); // message d'erreur
    let rendu = false; // la réponse est-elle déjà donnée ?
    byId('ask-roll-title').textContent = titre; // titre (textContent : jamais de HTML)
    byId('ask-roll-aide').textContent = max === 100 ? 'Lance ton d100 (deux dés à dix faces) et tape le résultat de 1 à 100 (00 compte pour 100).' : `Lance ton dé à ${max} faces et tape le résultat de 1 à ${max}.`; // consigne
    champ.value = ''; // vidé
    champ.max = String(max); // borne
    erreur.textContent = ''; // pas d'erreur
    const finir = (valeur: number | null) => {
      if (rendu) return; // déjà fait
      rendu = true; // fait
      nettoyer(); // débranche
      if (d.open) d.close(); // ferme
      resolve(valeur); // rend la valeur
    };
    const valider = () => {
      const n = lireDe(champ.value, max); // dé tapé
      if (n === null) { erreur.textContent = `Un nombre entier de 1 à ${max}, s'il te plaît.`; champ.focus(); return; } // refuse
      finir(n); // accepte
    };
    const surOk = () => valider();
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); valider(); } }; // Entrée valide
    const surFermeture = () => finir(null); // fermée sans valider : annulé
    const nettoyer = () => {
      byId('btn-ask-roll-ok').removeEventListener('click', surOk); // débranche
      champ.removeEventListener('keydown', surTouche);
      d.removeEventListener('close', surFermeture);
    };
    byId('btn-ask-roll-ok').addEventListener('click', surOk); // branche
    champ.addEventListener('keydown', surTouche);
    d.addEventListener('close', surFermeture);
    openDialog('dialog-ask-roll'); // ouvre
    champ.focus(); // curseur dans le champ
  });
}
