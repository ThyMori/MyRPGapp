// Petit œil de Sauron (icône SVG discrète) : amande de flamme et pupille fendue. Marque les PNJ à Haine dans la liste.
const NS = 'http://www.w3.org/2000/svg'; // espace de noms SVG

export function oeilSauron(): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'oeil-sauron'); s.setAttribute('viewBox', '0 0 24 16'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Haine'); // lu « Haine » par les lecteurs d'écran
  const t = document.createElementNS(NS, 'title'); t.textContent = 'Haine : serviteur de l’Ombre'; s.append(t); // infobulle
  const flamme = document.createElementNS(NS, 'path'); flamme.setAttribute('class', 'oeil-flamme'); flamme.setAttribute('d', 'M1.5 8 Q12 0.5 22.5 8 Q12 15.5 1.5 8 Z M7 3.2 L8.2 0.6 M12 1.8 L12 0 M17 3.2 L15.8 0.6'); // amande + deux petites flammes en haut
  const pupille = document.createElementNS(NS, 'path'); pupille.setAttribute('class', 'oeil-pupille'); pupille.setAttribute('d', 'M12 3.6 Q14 8 12 12.4 Q10 8 12 3.6 Z'); // fente verticale
  s.append(flamme, pupille); return s;
}
