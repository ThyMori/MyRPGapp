// Lit un fichier image et le réduit (côté 2048 px au plus, JPEG) pour qu'il tienne dans la banque d'images de l'appareil.
// Code du navigateur (canvas) : la logique des tailles est pure et testée dans src/table/images.ts.
import { CIBLE_CARACTERES, ESSAIS_REDUCTION, IMAGE_OCTETS_MAX, tailleReduite } from '../table/images'; // calculs purs

export interface ImageReduite {
  data: string; // data URL (JPEG)
  w: number; // largeur en pixels
  h: number; // hauteur en pixels
}

// Décode le fichier en une source dessinable et ses dimensions.
async function decoder(f: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; fermer: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(f); // décodage rapide
      return { src: b, w: b.width, h: b.height, fermer: () => b.close() }; // prêt
    } catch { /* format non géré : on essaie avec un élément <img> */ }
  }
  const url = URL.createObjectURL(f); // adresse temporaire
  try {
    const img = new Image(); // élément image
    img.decoding = 'async'; // décodage hors du fil principal
    img.src = url; // charge
    await img.decode(); // attend le décodage (lève une erreur si illisible)
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, fermer: () => URL.revokeObjectURL(url) }; // prêt
  } catch (e) {
    URL.revokeObjectURL(url); // libère
    throw e;
  }
}

// Réduit une image. Lève une erreur si le fichier n'est pas une image lisible.
export async function reduireImage(f: Blob): Promise<ImageReduite> {
  if (f.size > IMAGE_OCTETS_MAX) throw new Error('Image trop lourde (40 Mo au plus).'); // refus avant lecture
  const d = await decoder(f); // décodage
  try {
    if (!d.w || !d.h) throw new Error('Image vide.'); // dimensions absurdes
    let dernier: ImageReduite | null = null; // dernier essai
    for (const essai of ESSAIS_REDUCTION) {
      const t = tailleReduite(d.w, d.h, essai.cote); // taille visée
      const c = document.createElement('canvas'); // toile de travail
      c.width = t.w; // largeur
      c.height = t.h; // hauteur
      const g = c.getContext('2d'); // contexte de dessin
      if (!g) throw new Error("Impossible de traiter l'image."); // pas de canvas
      g.fillStyle = '#ffffff'; // fond blanc (le JPEG n'a pas de transparence)
      g.fillRect(0, 0, t.w, t.h); // remplit
      g.imageSmoothingQuality = 'high'; // réduction soignée
      g.drawImage(d.src, 0, 0, t.w, t.h); // dessine
      const data = c.toDataURL('image/jpeg', essai.qualite); // encode
      dernier = { data, w: t.w, h: t.h }; // retenu
      if (data.length <= CIBLE_CARACTERES) break; // assez léger
    }
    return dernier as ImageReduite; // le plus petit essai si aucun n'est passé sous la cible
  } finally {
    d.fermer(); // libère la mémoire
  }
}

// Fabrique une petite miniature (160 px au plus, JPEG) à partir d'une image déjà réduite (data URL).
export async function miniature(data: string): Promise<string> {
  const img = new Image(); // élément image
  img.src = data; // charge
  await img.decode(); // attend le décodage
  const t = tailleReduite(img.naturalWidth, img.naturalHeight, 160); // taille de la miniature
  const c = document.createElement('canvas'); // toile de travail
  c.width = t.w; // largeur
  c.height = t.h; // hauteur
  const g = c.getContext('2d'); // contexte de dessin
  if (!g) throw new Error("Impossible de traiter l'image."); // pas de canvas
  g.fillStyle = '#ffffff'; // fond blanc
  g.fillRect(0, 0, t.w, t.h); // remplit
  g.drawImage(img, 0, 0, t.w, t.h); // dessine
  return c.toDataURL('image/jpeg', 0.7); // encode
}
