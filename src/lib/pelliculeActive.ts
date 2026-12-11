// Pellicule projetée dans la Visualisation (« Projeter » dans l'album, tâche du calendrier…). Le navigateur en garde
// une copie, mais c'est toujours la version de l'album qui est projetée : une pellicule modifiée est projetée
// telle qu'elle est maintenant, et une pellicule mise à la Corbeille ou supprimée n'est plus projetée (la
// première de l'album la remplace).

export const CLE_PELLICULE_ACTIVE = "sorea_active_visualisation_pellicule";

// « Me projeter » (album, tâche du calendrier) : la Visualisation s'ouvre une fois sur cette pellicule (mode Album)
// au lieu des Favoris, comme « M'affirmer » pour le Miroir. La demande est effacée dès qu'elle est appliquée :
// la visite suivante repart sur Favoris.
export const CLE_PROJECTION_DEMANDEE = "sorea_visualisation_projection_demandee";
export const demanderProjection = () => localStorage.setItem(CLE_PROJECTION_DEMANDEE, "album");
// Fil Rouge réglé sur « Aléatoire » : la Visualisation s'ouvre une fois en mode Aléatoire
export const demanderProjectionAleatoire = () => localStorage.setItem(CLE_PROJECTION_DEMANDEE, "aleatoire");
// Demande en attente (effacée dès qu'elle est lue) : "album", "aleatoire" ou null
export function lireProjectionDemandee(): "album" | "aleatoire" | null {
  const demande = localStorage.getItem(CLE_PROJECTION_DEMANDEE);
  if (demande !== "album" && demande !== "aleatoire") return null;
  localStorage.removeItem(CLE_PROJECTION_DEMANDEE);
  return demande;
}

type Pellicule = { id: string };

const lire = (cle: string): unknown => {
  try {
    const v = localStorage.getItem(cle);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

// albumParDefaut : ce que montre l'album quand il n'a encore jamais été enregistré dans ce navigateur
export function lirePelliculeActive<T extends Pellicule>(albumParDefaut: T[] = []): T | null {
  const enregistre = lire("sorea_visualisation_pellicules");
  const album = Array.isArray(enregistre) ? (enregistre as T[]) : albumParDefaut;
  const copie = lire(CLE_PELLICULE_ACTIVE) as T | null;
  if (copie && typeof copie === "object" && typeof copie.id === "string") {
    const dansAlbum = album.find((p) => p.id === copie.id);
    if (dansAlbum) return dansAlbum;
    // Aperçu d'une pellicule de la Boutique (tâche du calendrier) : elle reste projetée tant qu'elle y est
    const boutique = lire("sorea_visualisation_boutique");
    const dansBoutique = Array.isArray(boutique) ? (boutique as T[]).find((p) => p.id === copie.id) : undefined;
    if (dansBoutique) return dansBoutique;
  }
  return album[0] ?? null;
}
