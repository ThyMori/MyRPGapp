// La feuille d'un oracle (dans le volet comme sur la table) : nom, univers, description, contenu, et le glyphe de dés pour le lancer.
import type { Oracle } from '../table/oracles'; // un oracle
import { PROBABILITES } from '../table/oracleArpenteur'; // probabilités du Oui/Non d'Arpenteur
import { el } from './dom'; // éléments
import { armerGlypheDes } from './glisserDes'; // glyphe de dés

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
  if (o.type === 'ouinon-arpenteur') for (const p of PROBABILITES) liste.append(el('li', '', `${p.nom} : « oui » à partir de ${p.seuil} sur le dé du Destin`));
  else for (const e of o.entrees) liste.append(el('li', '', e));
  if (o.type === 'ouinon-arpenteur') liste.classList.add('sans-numero'); // pas de numéros pour les probabilités
  f.append(liste); return f;
}
