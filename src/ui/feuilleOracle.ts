// La feuille d'un oracle (dans le volet comme sur la table) : nom, univers, description, contenu, et le glyphe de dés pour le lancer.
import type { Oracle } from '../table/oracles'; // un oracle
import { PROBABILITES, PROBABILITE_DEFAUT, type Probabilite } from '../table/oracleArpenteur'; // probabilités du Oui/Non d'Arpenteur
import { el } from './dom'; // éléments
import { armerGlypheDes } from './glisserDes'; // glyphe de dés

// Probabilité choisie pour le Oui/Non (partagée par le menu, les feuilles posées et la boîte de question).
let probaChoisie: Probabilite = PROBABILITE_DEFAUT;
export const probaCourante = (): Probabilite => probaChoisie;
export const choisirProba = (p: Probabilite): void => { probaChoisie = p; };

export const FEUILLE_ORACLE_L = 360; // largeur de dessin de la feuille (pixels) ; la table la met à l'échelle
export interface ActionsFeuilleOracle { lancer: () => void; auto: () => void } // clic sur le glyphe ; glyphe lâché sur le chat

// Construit la feuille (texte seulement via textContent).
export function creerFeuilleOracle(o: Oracle, a: ActionsFeuilleOracle): HTMLElement {
  const f = el('div', 'oracle-feuille');
  const tete = el('div', 'oracle-feuille-tete');
  const titres = el('div', 'oracle-feuille-titres'); titres.append(el('strong', '', o.nom), el('span', 'section-titre', `${o.univers} · ${o.theme}`));
  const g = el('button', 'oracle-glyphe', '🎲'); g.type = 'button'; g.setAttribute('aria-label', `Lancer l'oracle ${o.nom}`); g.title = 'Clique pour lancer, ou glisse-moi dans le chat pour écrire le résultat tout de suite';
  armerGlypheDes(g, a.lancer, a.auto);
  tete.append(titres, g); f.append(tete);
  if (o.description) f.append(el('p', 'section-titre', o.description));
  const liste = el('ol', 'oracle-feuille-liste'); // le contenu
  if (o.type === 'ouinon-arpenteur') { // les probabilités se choisissent AVANT le lancer
    const bs: HTMLButtonElement[] = [];
    for (const p of PROBABILITES) {
      const li = el('li', ''); const b = el('button', 'btn oracle-proba-bouton', `${p.nom} (≥ ${p.seuil})`); b.type = 'button'; b.title = `« Oui » si le dé du Destin donne ${p.seuil} ou plus`; b.setAttribute('aria-pressed', String(p.cle === probaChoisie));
      b.addEventListener('click', () => { choisirProba(p.cle); for (const x of bs) x.setAttribute('aria-pressed', String(x === b)); });
      bs.push(b); li.append(b); liste.append(li);
    }
  } else for (const e of o.entrees) liste.append(el('li', '', e));
  if (o.type === 'ouinon-arpenteur') liste.classList.add('sans-numero'); // pas de numéros pour les probabilités
  f.append(liste); return f;
}
