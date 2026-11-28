// Badge turquoise « synthèse enregistrée » : posé au clic sur « Enregistrer les symptômes » du calendrier.
// - sur le bouton « Mon espace » de la barre du haut : disparaît au clic sur ce bouton ;
// - sur la rubrique « Suivi » de la barre latérale du /dashboard : disparaît à l'ouverture de « Suivi ».
// Même principe que les autres badges (WS, galeries) : un indicateur dans le navigateur + un événement.

export const CLE_NOTIF_ESPACE = "sorea_espace_suivi_notification";
export const CLE_NOTIF_SUIVI = "sorea_dashboard_suivi_notification";
export const EVENEMENT_NOTIF_SUIVI = "sorea_suivi_notification_update";

export function signalerSyntheseEnregistree() {
  localStorage.setItem(CLE_NOTIF_ESPACE, "true");
  localStorage.setItem(CLE_NOTIF_SUIVI, "true");
  window.dispatchEvent(new Event(EVENEMENT_NOTIF_SUIVI));
}

export function lireNotif(cle: string): boolean {
  return typeof window !== "undefined" && localStorage.getItem(cle) === "true";
}

export function effacerNotif(cle: string) {
  localStorage.removeItem(cle);
  window.dispatchEvent(new Event(EVENEMENT_NOTIF_SUIVI));
}
