// Envoi au serveur (/api/fil-rouge) des changements du Fil Rouge, quand l'utilisatrice est connectée.
// Le navigateur garde une copie (affichage immédiat) ; chaque changement part ensuite en base, DANS L'ORDRE
// (file d'attente) : par exemple la progression du jour avant la validation du jour, que le serveur vérifie.
// Sans compte (visiteuse), rien n'est envoyé : tout reste dans le navigateur.

let connectee = false;
let file: Promise<unknown> = Promise.resolve();

export const estSynchronisee = () => connectee;
export const definirSynchronisee = (oui: boolean) => {
  connectee = oui;
};

export function pousserFilRouge(action: string, donnees: Record<string, unknown> = {}) {
  if (!connectee || typeof window === "undefined") return;
  file = file
    .then(() =>
      fetch("/api/fil-rouge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, ...donnees }),
      })
    )
    .then((r) => {
      if (r instanceof Response && !r.ok && r.status !== 409) console.warn(`Fil Rouge : « ${action} » non enregistré (${r.status})`);
    })
    .catch(() => {
      // Hors ligne : le changement reste seulement dans ce navigateur (la base sera relue au prochain chargement)
    });
}

// Attendre que tous les envois en cours soient faits
export const fileVide = () => file;
