// Tests de la fiche Voyage : nettoyage, liste, itinéraire, fatigue.
import { describe, expect, it } from 'vitest';
import { HEX_TOTAL, ajouterEvenementIci, evenementsDe, ajouterEvenement, retirerEvenement, ajouterVoyage, basculerHexagone, centreHexagone, dupliquerVoyage, fatigueApresToucher, nettoyerVoyage, nettoyerVoyages, renommerVoyage, supprimerVoyage, voyageVierge } from './voyage';
import { deplacerFichePj, supprimerDossierPj } from './dossiersPj';

describe('voyage', () => {
  it('un voyage vierge a 6 lignes partout et un nom par défaut', () => {
    const v = voyageVierge('a', '  ', 1);
    expect(v.nom).toBe('Voyage'); expect(v.compagnie).toHaveLength(6); expect(v.montures).toHaveLength(6); expect(v.evenements).toHaveLength(6);
  });
  it('le nettoyage ne plante jamais et borne les valeurs', () => {
    expect(nettoyerVoyage(null)).toBeNull(); expect(nettoyerVoyage({ nom: 'x' })).toBeNull();
    const v = nettoyerVoyage({ id: 'a', nom: 'Vers Bree', compagnie: [{ nom: 'Frodon', fatigue: 99 }, 5], itineraire: [3, 3, -1, 1.5, HEX_TOTAL, 7, 'x'], journal: 12, evenements: 'non' });
    expect(v?.compagnie[0]).toEqual({ nom: 'Frodon', role: '', fatigue: 10 });
    expect(v?.compagnie[1]).toEqual({ nom: '', role: '', fatigue: 0 });
    expect(v?.itineraire).toEqual([3, 7]); expect(v?.journal).toBe(''); expect(v?.evenements).toHaveLength(6);
  });
  it('un aller-retour par le stockage ne change rien', () => {
    const v = { ...voyageVierge('a', 'De Bree à Fondcombe', 5), annee: '2965', itineraire: [4, 2] };
    expect(nettoyerVoyage(JSON.parse(JSON.stringify(v)))).toEqual(v);
  });
  it('le tracé sur une carte est gardé et nettoyé', () => {
    const v = nettoyerVoyage({ id: 'a', trace: { carteId: 'c', nom: 'Eriador', etapes: [{ x: 0.1, y: 0.2 }, { x: 'x', y: 1 }, 3], chemin: [{ x: 0.1, y: 0.2 }, { x: 0.2, y: 0.2 }], hexagones: 12, distance: '240 km', couleur: '#aa0000' } });
    expect(v?.trace).toEqual({ carteId: 'c', nom: 'Eriador', etapes: [{ x: 0.1, y: 0.2 }], chemin: [{ x: 0.1, y: 0.2 }, { x: 0.2, y: 0.2 }], hexagones: 12, distance: '240 km', couleur: '#aa0000' });
    expect(nettoyerVoyage({ id: 'a', trace: { nom: 'sans carte' } })?.trace).toBeNull();
  });
  it('on peut ajouter des événements, et retirer seulement ceux qui ont été ajoutés', () => {
    let l = voyageVierge('a', 'x', 1).evenements; l = ajouterEvenement(l); expect(l).toHaveLength(7);
    expect(retirerEvenement(l, 2)).toHaveLength(7); expect(retirerEvenement(l, 6)).toHaveLength(6);
    const v = nettoyerVoyage({ id: 'a', evenements: Array.from({ length: 9 }, (_, i) => ({ cible: `c${i}` })) }); expect(v?.evenements).toHaveLength(9); expect(v?.evenements[8]?.cible).toBe('c8');
    expect(nettoyerVoyage({ id: 'a', evenements: [] })?.evenements).toHaveLength(6);
  });
  it('un événement peut être lié à un hexagone de l\'itinéraire', () => {
    const l = ajouterEvenementIci(voyageVierge('a', 'x', 1).evenements, 42);
    expect(l).toHaveLength(7); expect(l[6]?.hex).toBe(42); expect(evenementsDe(l, 42)).toEqual([6]); expect(evenementsDe(l, 1)).toEqual([]);
    expect(ajouterEvenementIci(l, -1)).toHaveLength(7); expect(ajouterEvenementIci(l, HEX_TOTAL)).toHaveLength(7);
    const v = nettoyerVoyage({ id: 'a', evenements: [{ hex: 5 }, { hex: 'x' }, { hex: HEX_TOTAL + 1 }, { hex: 1.5 }] });
    expect(v?.evenements.slice(0, 4).map((e) => e.hex)).toEqual([5, null, null, null]);
  });
  it('la bibliothèque corrige les dossiers inconnus et les cycles', () => {
    const b = nettoyerVoyages({ fiches: [{ id: 'a', dossier: 'zz' }, { id: 'a' }, { id: 'b', dossier: 'd1' }], dossiers: [{ id: 'd1', parent: 'd2' }, { id: 'd2', parent: 'd1' }] });
    expect(b.fiches.map((f) => f.id)).toEqual(['a', 'b']); expect(b.fiches[0]?.dossier).toBeNull();
    expect(b.dossiers.some((d) => d.parent === null)).toBe(true);
  });
  it('ajouter, renommer, dupliquer, supprimer', () => {
    let b = nettoyerVoyages(null); b = ajouterVoyage(b, voyageVierge('a', 'Un', 1));
    b = renommerVoyage(b, 'a', 'Deux', 2); expect(b.fiches[0]?.nom).toBe('Deux');
    b = dupliquerVoyage(b, 'a', 'c', 3); expect(b.fiches.map((f) => f.nom)).toEqual(['Deux', 'Deux (copie)']);
    b = supprimerVoyage(b, 'a'); expect(b.fiches.map((f) => f.id)).toEqual(['c']);
  });
  it('les dossiers du menu PJ servent aussi aux voyages', () => {
    let b = nettoyerVoyages({ fiches: [{ id: 'a' }], dossiers: [{ id: 'd', nom: 'D', parent: null }] });
    b = deplacerFichePj(b, 'a', 'd'); expect(b.fiches[0]?.dossier).toBe('d');
    b = supprimerDossierPj(b, 'd'); expect(b.fiches[0]?.dossier).toBeNull();
  });
  it("l'itinéraire : toucher marque, retoucher retire, les numéros suivent l'ordre", () => {
    let it = basculerHexagone([], 5); it = basculerHexagone(it, 2); it = basculerHexagone(it, 9);
    expect(it).toEqual([5, 2, 9]); expect(basculerHexagone(it, 2)).toEqual([5, 9]); expect(basculerHexagone(it, -1)).toEqual(it);
  });
  it('la fatigue : toucher une case la remplit jusque-là, retoucher la dernière baisse', () => {
    expect(fatigueApresToucher(0, 3)).toBe(3); expect(fatigueApresToucher(3, 3)).toBe(2); expect(fatigueApresToucher(5, 2)).toBe(2); expect(fatigueApresToucher(1, 1)).toBe(0);
  });
  it('les hexagones : lignes impaires décalées', () => {
    const a = centreHexagone(0, 10); const b = centreHexagone(20, 10); const c = centreHexagone(40, 10);
    expect(b.x - a.x).toBeCloseTo(Math.sqrt(3) * 5); expect(c.x).toBeCloseTo(a.x); expect(b.y - a.y).toBeCloseTo(15);
  });
});
