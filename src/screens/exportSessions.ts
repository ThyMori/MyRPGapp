// Export d'un journal Lonelog en fichier (Markdown ou carnet papier). Partagé par le chat et le menu Sessions.
import { nomFichier, versTexte, type FormatExport, type SessionTexte } from '../table/exportLonelog'; // pur
import { showToast } from '../ui/toast'; // messages
import { telecharger } from '../ui/telecharger'; // téléchargement

// Écrit le fichier et prévient.
export function exporterSession(sessions: readonly SessionTexte[], titre: string, format: FormatExport): void {
  const texte = versTexte(titre, sessions, format, Date.now());
  telecharger(nomFichier(titre, format), texte, format === 'markdown' ? 'text/markdown' : 'text/plain');
  showToast(format === 'markdown' ? 'Journal exporté en Markdown.' : 'Journal exporté en texte (carnet papier).', 'ok');
}
