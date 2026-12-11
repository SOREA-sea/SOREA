// Lancement d'un jeu depuis un Fil Rouge : juste avant d'ouvrir le jeu, son réglage (voir reglagesJeux.ts) est
// déposé comme une demande, que le jeu applique à son arrivée puis efface (comme « M'affirmer » et « Me projeter ») :
// - Miroir : « sorea_active_mode » = "cycle" (Mon rythme / Par défaut) ou "custom" avec l'affirmation choisie
// - Photo  : demande de projection "aleatoire", ou "album" avec la pellicule choisie
// - Roue   : « sorea_ws_mode_demande » = "cycle" ou "default"
// Affirmation ou pellicule supprimée depuis : le jeu s'ouvre sur les Favoris, comme d'habitude.

import { AFFIRMATIONS_DE_DEPART, PELLICULES_DE_DEPART } from "./cartesDeDepart";
import { getAllFilRouges, type FilRougeItem } from "./favorites-store";
import { signalerChoix } from "./galeriesServeur";
import { CLE_PELLICULE_ACTIVE, demanderProjection, demanderProjectionAleatoire } from "./pelliculeActive";
import { CLE_AFFIRMATION_CHOISIE } from "./affirmationChoisie";
import { CLE_MODE_WS_DEMANDE, reglagesDe, type ReglageJeu } from "./reglagesJeux";

export type CarteReglable = { id: string; title?: string };

const lireListe = (cle: string): CarteReglable[] | null => {
  try {
    const v = JSON.parse(localStorage.getItem(cle) || "null");
    return Array.isArray(v) ? (v as CarteReglable[]) : null;
  } catch {
    return null;
  }
};

// Cartes que l'éditeur propose (et que le jeu sait jouer) : la galerie (ou l'album), puis les achats de la Boutique
export function affirmationsDisponibles(): CarteReglable[] {
  return [...(lireListe("sorea_affirmations") ?? AFFIRMATIONS_DE_DEPART), ...(lireListe("sorea_affirmations_boutique") ?? [])];
}
export function pelliculesDisponibles(): CarteReglable[] {
  return [
    ...(lireListe("sorea_visualisation_pellicules") ?? PELLICULES_DE_DEPART),
    ...(lireListe("sorea_visualisation_boutique") ?? []),
  ];
}

// Dépose la demande du réglage pour ce jeu (aucune demande sans réglage : le jeu s'ouvre comme d'habitude)
function deposer(cle: string, reglage: ReglageJeu | undefined) {
  if (!reglage) return;
  if (cle === "miroire") {
    if (reglage.mode === "rythme") {
      localStorage.setItem("sorea_active_mode", "cycle");
    } else if (reglage.mode === "carte") {
      const carte = affirmationsDisponibles().find((c) => c.id === reglage.id);
      if (!carte) {
        localStorage.removeItem("sorea_active_mode"); // supprimée : Favoris
        return;
      }
      localStorage.setItem(CLE_AFFIRMATION_CHOISIE, JSON.stringify(carte));
      localStorage.setItem("sorea_active_mode", "custom");
      localStorage.setItem("sorea_custom_index", "0");
      signalerChoix("miroir"); // part en base avant que le Miroir ne la relise
      window.dispatchEvent(new Event("customAffirmationChanged"));
    }
  } else if (cle === "appareil") {
    if (reglage.mode === "aleatoire") {
      demanderProjectionAleatoire();
    } else if (reglage.mode === "carte") {
      const pellicule = pelliculesDisponibles().find((c) => c.id === reglage.id);
      if (!pellicule) return; // supprimée : Favoris
      localStorage.setItem(CLE_PELLICULE_ACTIVE, JSON.stringify(pellicule));
      demanderProjection();
      signalerChoix("visualisation");
      window.dispatchEvent(new Event("visualisationPelliculeChanged"));
    }
  } else if (cle === "roue") {
    localStorage.setItem(CLE_MODE_WS_DEMANDE, reglage.mode === "rythme" ? "cycle" : "default");
  }
}

// Jeu « cle » de ce Fil Rouge sur le point d'être ouvert
export function preparerJeu(item: FilRougeItem, cle: string) {
  if (typeof window === "undefined") return;
  deposer(cle, reglagesDe(item)[cle]);
}

// Même chose quand on ne connaît que l'identifiant du Fil Rouge (jeu suivant du parcours du jour)
export function preparerJeuDuFilRouge(filRougeId: string | undefined, cle: string) {
  if (typeof window === "undefined" || !filRougeId) return;
  const item = getAllFilRouges().find((f) => f.id === filRougeId);
  if (item) preparerJeu(item, cle);
}
