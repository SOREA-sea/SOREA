// Affirmation jouée par le Miroir en mode Galerie (« M'affirmer » dans la galerie, tâche du calendrier…). Le
// navigateur (et la base, voir galeriesServeur) en garde une copie, mais c'est toujours la version de la galerie qui
// est jouée : une affirmation modifiée est jouée telle qu'elle est maintenant, et une affirmation mise à la Corbeille
// ou supprimée n'est plus jouée (la première de la galerie la remplace). Comme la pellicule projetée de la
// Visualisation (src/lib/pelliculeActive.ts).

export const CLE_AFFIRMATION_CHOISIE = "sorea_active_custom_affirmation";

type Carte = { id: string };

const lire = (cle: string): unknown => {
  try {
    const v = localStorage.getItem(cle);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

// galerieParDefaut : ce que montre la galerie quand elle n'a encore jamais été enregistrée dans ce navigateur
export function lireAffirmationChoisie<T extends Carte>(galerieParDefaut: T[] = []): T | null {
  const enregistree = lire("sorea_affirmations");
  const galerie = Array.isArray(enregistree) ? (enregistree as T[]) : galerieParDefaut;
  const copie = lire(CLE_AFFIRMATION_CHOISIE) as T | null;
  if (copie && typeof copie === "object" && typeof copie.id === "string") {
    const dansGalerie = galerie.find((c) => c.id === copie.id);
    if (dansGalerie) return dansGalerie;
    // Affirmation de la Boutique (tâche du calendrier) : elle reste jouée tant qu'elle y est
    const boutique = lire("sorea_affirmations_boutique");
    const dansBoutique = Array.isArray(boutique) ? (boutique as T[]).find((c) => c.id === copie.id) : undefined;
    if (dansBoutique) return dansBoutique;
  }
  return galerie[0] ?? null;
}
