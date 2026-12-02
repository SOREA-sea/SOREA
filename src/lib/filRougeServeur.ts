// Envoi au serveur (/api/fil-rouge) des changements du Fil Rouge, quand l'utilisatrice est connectée.
// Le navigateur garde une copie (affichage immédiat) ; chaque changement entre d'abord dans une LISTE D'ATTENTE
// enregistrée dans le navigateur, puis part en base, DANS L'ORDRE (par exemple la progression du jour avant la
// validation du jour, que le serveur vérifie).
// Hors connexion (ou serveur injoignable), les changements restent dans la liste et repartent dès que possible :
// retour d'internet, retour sur l'onglet, page suivante. Rien n'est perdu, même si l'onglet est fermé entre-temps.
// Sans compte (visiteuse), rien n'est envoyé : tout reste dans le navigateur.

const CLE_ATTENTE = "sorea_fil_rouge_en_attente";

type Envoi = { id: string; compte: string; action: string; donnees: Record<string, unknown> };

// Actions qui remplacent tout l'état précédent : deux envois consécutifs de la même action n'en font qu'un
const REMPLACABLES = new Set(["filsRouges", "engagement", "parcours"]);

let compteCourant: string | null = null;
let envoiEnCours: Promise<boolean> | null = null;

export const estSynchronisee = () => !!compteCourant;

// Compte dont les changements partent en base (null : visiteuse, rien n'est envoyé)
export function definirSynchronisee(compte: string | null) {
  compteCourant = compte;
  if (!compte) ecrireAttente([]);
}

function lireAttente(): Envoi[] {
  try {
    const liste = JSON.parse(localStorage.getItem(CLE_ATTENTE) || "[]");
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

function ecrireAttente(liste: Envoi[]) {
  try {
    if (liste.length) localStorage.setItem(CLE_ATTENTE, JSON.stringify(liste));
    else localStorage.removeItem(CLE_ATTENTE);
  } catch {
    // stockage indisponible : l'envoi est tenté directement
  }
}

export function pousserFilRouge(action: string, donnees: Record<string, unknown> = {}) {
  if (!compteCourant || typeof window === "undefined") return;
  const liste = lireAttente();
  const envoi: Envoi = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, compte: compteCourant, action, donnees };
  const dernier = liste[liste.length - 1];
  // Même état remplacé juste après (ex. deux fois la liste des Fils Rouges) : seul le plus récent compte
  if (dernier && dernier.action === action && dernier.compte === compteCourant && REMPLACABLES.has(action)) liste[liste.length - 1] = envoi;
  else liste.push(envoi);
  ecrireAttente(liste);
  void envoyerAttente();
}

// Envoie la liste d'attente, dans l'ordre. Renvoie true quand tout est parti (ou refusé définitivement par le
// serveur), false si des changements attendent encore (hors connexion, serveur injoignable).
export function envoyerAttente(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(true);
  if (!envoiEnCours) envoiEnCours = vider().finally(() => (envoiEnCours = null));
  return envoiEnCours;
}

async function vider(): Promise<boolean> {
  if (!compteCourant) return lireAttente().length === 0; // compte pas encore connu : on attend
  for (;;) {
    // Changements d'un autre compte (déconnexion, changement de compte) : ils ne partent pas
    const liste = lireAttente().filter((e) => e.compte === compteCourant);
    ecrireAttente(liste);
    const envoi = liste[0];
    if (!envoi) return true;
    let statut: number;
    try {
      const r = await fetch("/api/fil-rouge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: envoi.action, ...envoi.donnees }),
      });
      statut = r.status;
    } catch {
      return false; // hors connexion : on réessaiera
    }
    if (statut >= 500) return false; // serveur indisponible : on réessaiera
    if (statut === 401) {
      // Plus connectée : ces changements ne doivent pas partir vers un autre compte
      definirSynchronisee(null);
      return false;
    }
    if (statut >= 400 && statut !== 409) console.warn(`Fil Rouge : « ${envoi.action} » refusé par le serveur (${statut})`);
    // Parti (ou refusé pour de bon : données invalides, règle non respectée) : on passe au suivant
    ecrireAttente(lireAttente().filter((e) => e.id !== envoi.id));
  }
}

// Changements en attente ? (avant de relire la base, pour ne pas écraser ce qui n'est pas encore parti)
export const fileVide = () => envoyerAttente();
