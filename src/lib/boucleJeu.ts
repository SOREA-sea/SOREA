// Boucle des jeux Miroir et Visualisation (icône Boucle) : activée, le jeu continue sans fin ; désactivée, il
// s'arrête à la fin de la liste (affirmations ou images) avec une fenêtre de félicitations.
// - Désactivée par défaut. Choisie, elle reste activée d'une page à l'autre (gardée dans le navigateur, une clé
//   par jeu), sauf pendant la routine d'un Fil Rouge en série : là, elle se désactive à chaque retour sur le jeu.
// - Pendant un Fil Rouge, le jeu ne compte comme terminé qu'une fois la boucle désactivée.

import { lireCourant, lireParcours, parcoursTermine, type ModeParcours } from "./parcoursFilRouge";

export const CLE_BOUCLE_MIROIR = "sorea_miroir_boucle";
export const CLE_BOUCLE_VISUALISATION = "sorea_visualisation_boucle";
const EVENEMENT_BOUCLE = "sorea_boucle_change";

export const lireBoucle = (cle: string) => localStorage.getItem(cle) === "1";

export function ecrireBoucle(cle: string, active: boolean) {
  if (active) localStorage.setItem(cle, "1");
  else localStorage.removeItem(cle);
  window.dispatchEvent(new Event(EVENEMENT_BOUCLE));
}

// Pour useSyncExternalStore : prévient quand une boucle change (cette page ou un autre onglet)
export function suivreBoucle(prevenir: () => void) {
  window.addEventListener(EVENEMENT_BOUCLE, prevenir);
  window.addEventListener("storage", prevenir);
  return () => {
    window.removeEventListener(EVENEMENT_BOUCLE, prevenir);
    window.removeEventListener("storage", prevenir);
  };
}

// Routine d'un Fil Rouge en série (engagée) en cours aujourd'hui
export function enFilRougeEnSerie(): boolean {
  const p = lireParcours("engage");
  return lireCourant() === "engage" && !!p && !parcoursTermine(p);
}

// Fil Rouge du jour (série ou libre) dont ce jeu est l'étape à faire : le parcours lancé en dernier passe en premier,
// comme pour signalerJeuTermine. null : le jeu n'est pas joué dans un Fil Rouge.
export type FilRougeDuJeu = { filRougeId: string; titre: string; mode: ModeParcours };
export function filRougeAttendantJeu(cle: string): FilRougeDuJeu | null {
  const ordre: ModeParcours[] = lireCourant() === "libre" ? ["libre", "engage"] : ["engage", "libre"];
  for (const mode of ordre) {
    const p = lireParcours(mode);
    if (p && !parcoursTermine(p) && p.etapes[p.termines] === cle) return { filRougeId: p.filRougeId, titre: p.titre, mode };
  }
  return null;
}

// Ce jeu (clé du Fil Rouge : "miroire", "appareil"…) est-il l'étape à faire d'un Fil Rouge du jour (série ou libre) ?
export function jeuAFaireDansFilRouge(cle: string): boolean {
  return (["engage", "libre"] as ModeParcours[]).some((mode) => {
    const p = lireParcours(mode);
    return !!p && !parcoursTermine(p) && p.etapes[p.termines] === cle;
  });
}
