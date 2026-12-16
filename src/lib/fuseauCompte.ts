// Fuseau enregistré du compte, mis en cache côté navigateur pour que le client calcule « aujourd'hui »
// sur CE fuseau (comme le serveur), et pas sur celui de l'appareil. Utilisé par aujourdhuiTexte() (streak,
// calendrier, Todo-List, Fil Rouge). Rempli au chargement par ParcoursFilRouge (monté sur toutes les pages).

export const CLE_FUSEAU = "sorea_timezone";
export const EVENEMENT_FUSEAU = "sorea_fuseau_update";

// Fuseau en cache (chaîne IANA, ex. "Europe/Paris"), ou "" si pas encore connu : l'appelant retombe alors
// sur l'heure locale de l'appareil (comportement d'avant, pour ne pas décaler le premier rendu).
export function lireFuseau(): string {
  try {
    return localStorage.getItem(CLE_FUSEAU) || "";
  } catch {
    return "";
  }
}

export function enregistrerFuseau(tz: string) {
  try {
    if (tz && localStorage.getItem(CLE_FUSEAU) !== tz) {
      localStorage.setItem(CLE_FUSEAU, tz);
      window.dispatchEvent(new Event(EVENEMENT_FUSEAU)); // les vues qui calculent « aujourd'hui » se rafraîchissent
    }
  } catch {}
}

let enCours = false;
// Récupère le fuseau du compte connecté et le met en cache (une seule requête à la fois).
export async function synchroniserFuseau() {
  if (typeof window === "undefined" || enCours) return;
  enCours = true;
  try {
    const r = await fetch("/api/auth/me", { credentials: "include" });
    if (r.ok) {
      const d = await r.json();
      if (d?.user?.timezone) enregistrerFuseau(d.user.timezone);
    }
  } catch {
    // silencieux : on garde l'heure locale de l'appareil en secours
  } finally {
    enCours = false;
  }
}
