// Favori unique des galeries (Affirmations du Miroir, pellicules de la Visualisation).
// Règle SOREA : tant que la galerie (ou la Boutique) contient au moins une carte, il y a toujours un favori.
// - Le favori enregistré n'existe plus (carte supprimée, mise à la corbeille…) : la première carte devient favorite.
// - Galerie vide puis une carte ajoutée : elle devient favorite d'office.
// - Plus aucune carte : plus de favori.

export const CLE_FAVORI_AFFIRMATIONS = "sorea_affirmations_favorites";
export const CLE_FAVORI_VISUALISATION = "sorea_visualisation_favorites";

// Id du favori enregistré (ancien format possible : une simple chaîne au lieu d'un tableau)
function lireFavori(cle: string): string | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(cle) || "null");
    if (Array.isArray(parsed)) return typeof parsed[0] === "string" ? parsed[0] : null;
    return typeof parsed === "string" && parsed ? parsed : null;
  } catch {
    return null;
  }
}

// Favori à utiliser parmi ces cartes (dans l'ordre : galerie puis Boutique). Corrige aussi ce qui est enregistré
// dans le navigateur s'il ne correspondait à aucune carte.
export function favoriValide(cle: string, cartes: { id: string }[]): string | null {
  const enregistre = lireFavori(cle);
  if (enregistre && cartes.some((c) => c.id === enregistre)) return enregistre;
  const premier = cartes[0]?.id ?? null;
  if (premier) localStorage.setItem(cle, JSON.stringify([premier]));
  else localStorage.removeItem(cle);
  return premier;
}
