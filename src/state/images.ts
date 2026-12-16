// Banque d'images des cartes de la table, dans IndexedDB (le stockage local ne tiendrait pas des images).
// Si IndexedDB est indisponible (navigation privée, politique du navigateur), on retombe sur une banque en mémoire : la table
// marche, mais les images sont perdues à la fermeture (l'écran le dit ; l'export les garde).
import { banqueMemoire, type BanqueImages } from '../table/images'; // banque pure

const NOM_BASE = 'myrpgapp-table'; // nom de la base
const NOM_STOCK = 'images'; // nom du magasin

// Transforme une requête IndexedDB en promesse.
function promesse<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); // résultat ou erreur
}

// Ouvre la base (la crée au premier lancement).
function ouvrirBase(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(NOM_BASE, 1); // ouverture, version 1
    r.onupgradeneeded = () => { r.result.createObjectStore(NOM_STOCK); }; // premier lancement : crée le magasin
    r.onsuccess = () => ok(r.result); // prête
    r.onerror = () => ko(r.error); // refusée
    r.onblocked = () => ko(new Error('base bloquée')); // une autre fenêtre la bloque
  });
}

// Ouvre la banque d'images (jamais d'exception : au pire, banque en mémoire).
export async function ouvrirBanque(): Promise<BanqueImages> {
  try {
    if (typeof indexedDB === 'undefined') return banqueMemoire(); // pas d'IndexedDB
    const base = await ouvrirBase(); // base ouverte
    const stock = (mode: IDBTransactionMode) => base.transaction(NOM_STOCK, mode).objectStore(NOM_STOCK); // magasin
    return {
      durable: true, // survit à la fermeture
      async lire(id) {
        try { const v = await promesse(stock('readonly').get(id)); return typeof v === 'string' ? v : undefined; } catch { return undefined; } // absente ou illisible
      },
      async ecrire(id, image) {
        try { await promesse(stock('readwrite').put(image, id)); return true; } catch { return false; } // quota plein, etc.
      },
      async supprimer(id) {
        try { await promesse(stock('readwrite').delete(id)); } catch { /* rien à faire */ } // effacement sans erreur
      },
    };
  } catch {
    return banqueMemoire(); // repli
  }
}
