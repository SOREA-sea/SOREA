// Règle unique de l'abonnement, utilisée par le serveur (layouts, routes) et par le navigateur (GardeAbonnementGlobal).
// Pas d'import serveur ici : ce fichier doit pouvoir tourner des deux côtés.
//
// Zones :
// - "espace" : l'espace personnel (/dashboard)
// - "suivi"  : le calendrier menstruel (/suivi)
// - "jeux"   : les challenges (roues, miroir, visualisation...), tout sauf le calendrier
//
// Rôles (voir roles.ts) :
// - admin, coach et ambassadrice (seule ou combinée) : jamais soumis à l'abonnement
// - membre (« user ») : soumise partout, une fois l'essai de 5 jours terminé

import { rolesDe } from "./roles";

export type ZoneAbonnement = "espace" | "suivi" | "jeux";

interface UtilisateurAbonnement {
  role?: string | null;
  trialEndsAt?: Date | string | null;
  subscriptionStatus?: string | null;
}

// Essai de 5 jours terminé et pas d'abonnement en cours
export function essaiTermine(user: UtilisateurAbonnement): boolean {
  return (
    !!user.trialEndsAt &&
    new Date(user.trialEndsAt) <= new Date() &&
    user.subscriptionStatus !== "trialing" &&
    user.subscriptionStatus !== "active"
  );
}

// La zone ne change rien pour l'instant : seules les membres paient, partout
export function soumisAbonnement(role: string | null | undefined): boolean {
  const roles = rolesDe(role);
  return !roles.some((r) => r === "admin" || r === "coach" || r === "ambassador");
}

// Accès bloqué : rôle soumis à l'abonnement dans cette zone ET essai terminé sans abonnement
export function abonnementBloque(user: UtilisateurAbonnement | null | undefined, zone: ZoneAbonnement): boolean {
  if (!user) return false;
  void zone; // la zone ne change rien pour l'instant : seules les membres paient, partout
  return soumisAbonnement(user.role) && essaiTermine(user);
}
