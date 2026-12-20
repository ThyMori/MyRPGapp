// Télécharge un texte comme fichier (le navigateur propose de l'enregistrer).
export function telecharger(nom: string, texte: string, mime = 'text/markdown'): void {
  const url = URL.createObjectURL(new Blob([texte], { type: `${mime};charset=utf-8` })); // le fichier en mémoire
  const a = document.createElement('a'); a.href = url; a.download = nom; // lien de téléchargement
  document.body.append(a); a.click(); a.remove(); // clic puis nettoyage
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // libère la mémoire un peu plus tard
}

// Lit un fichier texte choisi par la personne ; null si elle annule.
export function choisirFichierTexte(accept = '.md,.txt,.markdown,text/plain,text/markdown'): Promise<{ nom: string; texte: string } | null> {
  return new Promise((ok) => {
    const champ = document.createElement('input'); champ.type = 'file'; champ.accept = accept;
    champ.addEventListener('change', () => { const f = champ.files?.[0]; if (!f) { ok(null); return; } void f.text().then((texte) => ok({ nom: f.name, texte }), () => ok(null)); });
    champ.addEventListener('cancel', () => ok(null));
    champ.click();
  });
}
