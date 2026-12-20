// Petites boîtes de dialogue (éléments <dialog> natifs) : saisir un texte, choisir un dossier, confirmer, choisir une page.
// Tout texte est inséré avec textContent, jamais en HTML. Chaque fonction rend une promesse : la réponse, ou null si on annule.
import { descendants, type Bibliotheque } from '../table/cartes'; // bibliothèque (pour la liste des dossiers)

// Crée une boîte avec un titre ; elle se retire du document à la fermeture.
export function boite(titre: string): { d: HTMLDialogElement; corps: HTMLElement; pied: HTMLElement } {
  const d = document.createElement('dialog'); // la boîte
  d.className = 'dialogue'; // style
  const h = document.createElement('h2'); // titre
  h.textContent = titre; // texte
  const corps = document.createElement('div'); // contenu
  corps.className = 'dialogue-corps'; // style
  const pied = document.createElement('div'); // boutons
  pied.className = 'dialogue-pied'; // style
  d.append(h, corps, pied); // assemble
  d.addEventListener('close', () => d.remove()); // nettoyage
  document.body.append(d); // dans la page
  return { d, corps, pied }; // pièces
}

// Un bouton de boîte.
export function bouton(texte: string, principal: boolean, clic: () => void): HTMLButtonElement {
  const b = document.createElement('button'); // bouton
  b.type = 'button'; // pas d'envoi de formulaire
  b.className = principal ? 'btn btn-primary' : 'btn'; // style
  b.textContent = texte; // texte
  b.addEventListener('click', clic); // action
  return b; // bouton
}

// Demande un texte (nom). Rend le texte saisi, ou null si on annule.
export function saisirTexte(titre: string, valeur: string, bouton_ok = 'Valider'): Promise<string | null> {
  return new Promise((ok) => {
    const { d, corps, pied } = boite(titre); // boîte
    const champ = document.createElement('input'); // zone de saisie
    champ.type = 'text'; // texte
    champ.maxLength = 80; // longueur max
    champ.value = valeur; // valeur de départ
    champ.className = 'champ'; // style
    corps.append(champ); // dans la boîte
    let reponse: string | null = null; // réponse
    const valider = (): void => { reponse = champ.value; d.close(); }; // valide
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); valider(); } }); // Entrée valide
    pied.append(bouton('Annuler', false, () => d.close()), bouton(bouton_ok, true, valider)); // boutons
    d.addEventListener('close', () => ok(reponse)); // rend la réponse
    d.showModal(); // ouvre
    champ.select(); // texte sélectionné
  });
}

// Demande un texte long (plusieurs lignes) : modifier un message. Rend le texte, ou null si on annule.
export function saisirTexteLong(titre: string, valeur: string, maxi: number, bouton_ok = 'Enregistrer'): Promise<string | null> {
  return new Promise((ok) => {
    const { d, corps, pied } = boite(titre); // boîte
    const champ = document.createElement('textarea'); // zone de saisie
    champ.maxLength = maxi; champ.value = valeur; champ.rows = 6; champ.className = 'champ champ-long'; // limites et style
    champ.setAttribute('aria-label', titre);
    corps.append(champ);
    let reponse: string | null = null;
    pied.append(bouton('Annuler', false, () => d.close()), bouton(bouton_ok, true, () => { reponse = champ.value; d.close(); }));
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); reponse = champ.value; d.close(); } }); // Ctrl+Entrée enregistre
    d.addEventListener('close', () => ok(reponse));
    d.showModal();
    champ.focus(); champ.setSelectionRange(champ.value.length, champ.value.length);
  });
}

// Demande une confirmation. Rend vrai si on confirme.
export function confirmer(titre: string, texte: string, bouton_ok: string): Promise<boolean> {
  return new Promise((ok) => {
    const { d, corps, pied } = boite(titre); // boîte
    const p = document.createElement('p'); // explication
    p.textContent = texte; // texte
    corps.append(p); // dans la boîte
    let reponse = false; // réponse
    pied.append(bouton('Annuler', false, () => d.close()), bouton(bouton_ok, true, () => { reponse = true; d.close(); })); // boutons
    d.addEventListener('close', () => ok(reponse)); // rend la réponse
    d.showModal(); // ouvre
  });
}

// Choisit un dossier de destination (la racine comprise). `exclu` = dossier qu'on déplace (lui et ses descendants sont interdits).
// Rend { id } (id = null pour la racine) ou null si on annule.
export function choisirDossier(titre: string, b: Bibliotheque, exclu: string | null): Promise<{ id: string | null } | null> {
  return new Promise((ok) => {
    const { d, corps, pied } = boite(titre); // boîte
    const interdits = exclu === null ? new Set<string>() : descendants(b, exclu); // dossiers interdits
    let reponse: { id: string | null } | null = null; // réponse
    const ligne = (id: string | null, texte: string, niveau: number): void => {
      const l = bouton(texte, false, () => { reponse = { id }; d.close(); }); // une ligne = un bouton
      l.classList.add('ligne-dossier'); // style
      l.style.paddingLeft = `${12 + niveau * 16}px`; // retrait selon la profondeur
      corps.append(l); // ajoute
    };
    ligne(null, 'Racine', 0); // la racine
    const parcourir = (parent: string | null, niveau: number): void => {
      for (const f of b.dossiers.filter((x) => x.parent === parent).sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { numeric: true }))) {
        if (interdits.has(f.id)) continue; // interdit (lui-même et ses descendants)
        ligne(f.id, f.nom, niveau + 1); // la ligne
        parcourir(f.id, niveau + 1); // ses enfants
      }
    };
    parcourir(null, 0); // tout l'arbre
    pied.append(bouton('Annuler', false, () => d.close())); // annuler
    d.addEventListener('close', () => ok(reponse)); // rend la réponse
    d.showModal(); // ouvre
  });
}

// Choix de page d'un PDF. Rend { pages: [..] } (une seule page, ou toutes) ou null.
export function choisirPages(nomFichier: string, total: number): Promise<number[] | null> {
  return new Promise((ok) => {
    const { d, corps, pied } = boite(`PDF « ${nomFichier} »`); // boîte
    const p = document.createElement('p'); // explication
    p.textContent = `Ce PDF a ${total} page${total > 1 ? 's' : ''}. Une carte = une page.`; // texte
    const champ = document.createElement('input'); // numéro de page
    champ.type = 'number'; // nombre
    champ.min = '1'; // première page
    champ.max = String(total); // dernière page
    champ.value = '1'; // départ
    champ.className = 'champ'; // style
    const etiquette = document.createElement('label'); // étiquette
    etiquette.textContent = 'Page : '; // texte
    etiquette.append(champ); // champ dans l'étiquette
    corps.append(p, etiquette); // dans la boîte
    let reponse: number[] | null = null; // réponse
    const une = (): void => { const n = Math.min(total, Math.max(1, Math.floor(Number(champ.value)) || 1)); reponse = [n]; d.close(); }; // une page
    const toutes = (): void => { reponse = Array.from({ length: Math.min(total, 40) }, (_, i) => i + 1); d.close(); }; // 40 pages au plus
    pied.append(bouton('Annuler', false, () => d.close()));
    if (total > 1) pied.append(bouton(total > 40 ? 'Les 40 premières' : 'Toutes les pages', false, toutes)); // plusieurs pages
    pied.append(bouton('Importer cette page', true, une)); // la page choisie
    d.addEventListener('close', () => ok(reponse)); // rend la réponse
    d.showModal(); // ouvre
  });
}

// Visionneuse : montre une image en grand dans une boîte (fermer = bouton ou Échap).
export function voirImage(titre: string, data: string): void {
  const { d, corps, pied } = boite(titre); // boîte
  d.classList.add('dialogue-large'); // grande
  const img = document.createElement('img'); // l'image
  img.src = data; // data URL sûre (contrôlée à la lecture)
  img.alt = titre; // texte alternatif
  img.className = 'visionneuse-img'; // style
  corps.append(img); // dans la boîte
  pied.append(bouton('Fermer', true, () => d.close())); // fermer
  d.showModal(); // ouvre
}

// Menu d'actions : une ligne par action. Rend le numéro choisi, ou null.
export function choisirAction(titre: string, actions: string[]): Promise<number | null> {
  return new Promise((ok) => {
    const { d, corps, pied } = boite(titre); // boîte
    let reponse: number | null = null; // réponse
    actions.forEach((a, i) => {
      const l = bouton(a, false, () => { reponse = i; d.close(); }); // une action
      l.classList.add('ligne-dossier'); // style
      corps.append(l); // ajoute
    });
    pied.append(bouton('Annuler', false, () => d.close())); // annuler
    d.addEventListener('close', () => ok(reponse)); // rend la réponse
    d.showModal(); // ouvre
  });
}
