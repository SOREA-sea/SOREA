// lib/cyclePhase.ts
// Phase du jour (Hiver / Printemps / Été / Automne) de l'utilisatrice connectée, pour le Miroir et les trois roues
// (Bien-être, Sport, Nutrition : mode « Mon rythme »). Le calcul est fait par le serveur (/api/menstrual-profile, src/lib/cycleCalc.ts) :
// une seule source de vérité, identique au calendrier.

import type { Phase } from "./affirmations";

/**
 * Va chercher le profil de cycle de l'utilisatrice connectée et renvoie la phase du jour.
 * « Printemps » par défaut (suivi désactivé, sans compte, ou erreur) : valeur neutre, qui ne bloque jamais le jeu.
 */
export async function fetchCurrentPhase(): Promise<Phase> {
  try {
    const res = await fetch("/api/menstrual-profile");
    if (!res.ok) return "Printemps";
    const data = await res.json();
    if (!data.profile?.isActive || !data.cycleInfo) return "Printemps";
    return data.cycleInfo.phase as Phase;
  } catch (e) {
    console.error("Impossible de récupérer la phase du cycle", e);
    return "Printemps";
  }
}
