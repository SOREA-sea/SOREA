// Règle unique de l'abonnement, utilisée par le serveur (layouts, routes) et par le navigateur (GardeAbonnementGlobal).
// Pas d'import serveur ici : ce fichier doit pouvoir tourner des deux côtés.
//
// Zones :
// - "espace" : l'espace personnel (/dashboard)
// - "suivi"  : le calendrier menstruel (/suivi)
// - "jeux"   : les challenges (roues, miroir, visualisation...), tout sauf le calendrier
//
// Rôles :
// - admin et ambassadrice (« ambassador ») : jamais soumis à l'abonnement
// - coach : soumis à l'abonnement seulement pour les jeux, comme une membre
// - membre (« user ») : soumise partout, une fois l'essai de 5 jours terminé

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

export function soumisAbonnement(role: string | null | undefined, zone: ZoneAbonnement): boolean {
  if (role === "admin" || role === "ambassador") return false;
  if (role === "coach") return zone === "jeux";
  return true;
}

// Accès bloqué : rôle soumis à l'abonnement dans cette zone ET essai terminé sans abonnement
export function abonnementBloque(user: UtilisateurAbonnement | null | undefined, zone: ZoneAbonnement): boolean {
  if (!user) return false;
  return soumisAbonnement(user.role, zone) && essaiTermine(user);
}
