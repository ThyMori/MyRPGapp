// Lit un PDF et dessine une de ses pages en image (pour en faire une carte). Code du navigateur (canvas).
// pdf.js (Apache-2.0) est lourd : il n'est chargé qu'au premier PDF ouvert (import dynamique), jamais au démarrage de l'app.
import { echellePdf, PDF_OCTETS_MAX, signaturePdf } from '../table/pdf'; // calculs purs

// Une page se dessine dans un canvas à l'échelle donnée.
export interface PdfOuvert {
  pages: number; // nombre de pages
  taillePage: (n: number) => Promise<{ w: number; h: number }>; // taille de la page n (1..pages), en points
  dessiner: (n: number, canvas: HTMLCanvasElement, cote: number) => Promise<void>; // dessine la page n, grand côté = cote pixels
  fermer: () => void; // libère la mémoire
}

// Ouvre un PDF. Lève une erreur claire si le fichier est illisible, protégé par mot de passe ou trop lourd.
export async function ouvrirPdf(f: Blob): Promise<PdfOuvert> {
  if (f.size > PDF_OCTETS_MAX) throw new Error('PDF trop lourd (60 Mo au plus).'); // refus avant lecture
  const donnees = new Uint8Array(await f.arrayBuffer()); // contenu
  if (!signaturePdf(donnees)) throw new Error("Ce fichier n'est pas un PDF lisible."); // pas un PDF
  const pdfjs = await import('pdfjs-dist'); // chargement à la demande
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default; // adresse du travailleur (fichier à part)
  pdfjs.GlobalWorkerOptions.workerSrc = worker; // le calcul se fait hors du fil principal
  let tache; // tâche de lecture (sert aussi à libérer)
  let doc; // document
  try {
    tache = pdfjs.getDocument({ data: donnees }); // lecture
    doc = await tache.promise; // document prêt
  } catch (e) {
    const nom = (e as { name?: string } | null)?.name; // type d'erreur de pdf.js
    throw new Error(nom === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe.' : "PDF illisible."); // message clair
  }
  return {
    pages: doc.numPages, // nombre de pages
    async taillePage(n) { const p = await doc.getPage(n); const v = p.getViewport({ scale: 1 }); return { w: v.width, h: v.height }; }, // taille native
    async dessiner(n, canvas, cote) {
      const p = await doc.getPage(n); // la page
      const v1 = p.getViewport({ scale: 1 }); // taille native
      const v = p.getViewport({ scale: echellePdf(v1.width, v1.height, cote) }); // taille de rendu
      canvas.width = Math.max(1, Math.floor(v.width)); // largeur en pixels
      canvas.height = Math.max(1, Math.floor(v.height)); // hauteur en pixels
      const g = canvas.getContext('2d'); // contexte de dessin
      if (!g) throw new Error("Impossible de dessiner le PDF."); // pas de canvas
      g.fillStyle = '#ffffff'; // fond blanc (les PDF sont souvent transparents)
      g.fillRect(0, 0, canvas.width, canvas.height); // remplit
      await p.render({ canvasContext: g, canvas, viewport: v }).promise; // dessine la page
    },
    fermer() { void tache.destroy(); }, // libère
  };
}

// Dessine la page n en image PNG (un fichier), au côté voulu ; l'appelant la passe ensuite à la réduction d'image habituelle.
export async function pagePdfEnFichier(pdf: PdfOuvert, n: number, nom: string): Promise<File> {
  const c = document.createElement('canvas'); // toile de travail
  await pdf.dessiner(n, c, 2048); // rendu
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png')); // encode sans perte (la réduction JPEG se fait après)
  c.width = c.height = 0; // libère la mémoire du canvas
  if (!blob) throw new Error("Impossible de traiter la page."); // échec d'encodage
  return new File([blob], nom, { type: 'image/png' }); // fichier image
}
