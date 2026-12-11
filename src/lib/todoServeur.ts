// Agenda Todo-List enregistré en base (/api/todos), avec une copie dans le navigateur pour l'affichage immédiat.
// - Chaque changement entre dans une LISTE D'ATTENTE gardée dans le navigateur, puis part en base dans l'ordre :
//   hors connexion, rien n'est perdu, la liste repart dès que possible (retour sur l'onglet, page suivante).
// - Chaque envoi porte le compte pour lequel il a été préparé : si une autre personne se connecte ensuite sur ce
//   navigateur, le serveur le refuse (jamais mélangé à un autre compte) et il est abandonné.
// - Sans compte, il n'y a pas de Todo-List : rien n'est enregistré, ni dans le navigateur ni en base.

export type Taches = Record<string, unknown>[];
export type Agenda = { jours: Record<string, Taches>; quotidien: Taches };

const CLE_ATTENTE = "sorea_todos_en_attente";
// Prévient les pages (calendrier ouvert) qu'une tâche a été ajoutée ou que l'agenda a été relu
export const EVENEMENT_TODOS = "sorea_todos_update";

export const cleTodos = (compte: string) => `sorea_todos_${compte}`;
export const cleQuotidien = (compte: string) => `sorea_quotidien_todos_${compte}`;

type Envoi = { id: string; compte: string; action: "jour" | "quotidien"; donnees: Record<string, unknown> };

function lireJson<T>(cle: string, defaut: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(cle) || "null");
    return v ?? defaut;
  } catch {
    return defaut;
  }
}

// Copie du navigateur de l'agenda d'un compte
export function lireAgendaLocal(compte: string): Agenda {
  const jours = lireJson<Record<string, Taches>>(cleTodos(compte), {});
  const quotidien = lireJson<Taches>(cleQuotidien(compte), []);
  return { jours: jours && typeof jours === "object" ? jours : {}, quotidien: Array.isArray(quotidien) ? quotidien : [] };
}

export function ecrireAgendaLocal(compte: string, agenda: Agenda) {
  localStorage.setItem(cleTodos(compte), JSON.stringify(agenda.jours));
  localStorage.setItem(cleQuotidien(compte), JSON.stringify(agenda.quotidien));
}

const lireAttente = (): Envoi[] => {
  const v = lireJson<Envoi[]>(CLE_ATTENTE, []);
  return Array.isArray(v) ? v : [];
};
const ecrireAttente = (liste: Envoi[]) => {
  if (liste.length) localStorage.setItem(CLE_ATTENTE, JSON.stringify(liste));
  else localStorage.removeItem(CLE_ATTENTE);
};

// Ajoute un changement à la liste d'attente (le plus récent remplace le précédent pour le même jour / le Quotidien)
export function pousserTodos(compte: string, action: "jour" | "quotidien", donnees: Record<string, unknown>) {
  if (typeof window === "undefined" || !compte) return;
  const liste = lireAttente();
  const envoi: Envoi = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, compte, action, donnees };
  const dernier = liste[liste.length - 1];
  const memeCible =
    dernier &&
    dernier.compte === compte &&
    dernier.action === action &&
    (action === "quotidien" || dernier.donnees.jour === donnees.jour);
  if (memeCible) liste[liste.length - 1] = envoi;
  else liste.push(envoi);
  ecrireAttente(liste);
  void envoyerAttente();
}

let envoiEnCours: Promise<boolean> | null = null;

// Envoie la liste d'attente, dans l'ordre. true : tout est parti (ou refusé pour de bon) ; false : il reste des
// changements (hors connexion, serveur indisponible, plus connectée).
export function envoyerAttente(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(true);
  if (!envoiEnCours) envoiEnCours = vider().finally(() => (envoiEnCours = null));
  return envoiEnCours;
}

async function vider(): Promise<boolean> {
  for (;;) {
    const envoi = lireAttente()[0];
    if (!envoi) return true;
    let statut: number;
    try {
      const r = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ compte: envoi.compte, action: envoi.action, ...envoi.donnees }),
      });
      statut = r.status;
    } catch {
      return false; // hors connexion : on réessaiera
    }
    if (statut >= 500 || statut === 401) return false; // serveur indisponible ou plus connectée : on réessaiera
    if (statut >= 400 && statut !== 409) console.warn(`Agenda : « ${envoi.action} » refusé par le serveur (${statut})`);
    // Parti, ou refusé pour de bon (autre compte, données invalides) : au suivant
    ecrireAttente(lireAttente().filter((e) => e.id !== envoi.id));
  }
}

// Relit l'agenda en base (les changements en attente partent d'abord) et met à jour la copie du navigateur.
// Première fois : l'agenda de ce navigateur, pour ce compte, est transféré en base.
// Renvoie l'agenda à jour, ou null (hors connexion, ou changements pas encore partis : la copie locale fait foi).
export async function synchroniserTodos(compte: string): Promise<Agenda | null> {
  if (typeof window === "undefined" || !compte) return null;
  const toutEnvoye = await envoyerAttente();
  if (!toutEnvoye && lireAttente().some((e) => e.compte === compte)) return null;
  try {
    const r = await fetch("/api/todos", { credentials: "include", cache: "no-store" });
    if (!r.ok) return null;
    let etat = (await r.json()) as Agenda & { importe: boolean };
    if (!etat.importe) {
      const local = lireAgendaLocal(compte);
      const imp = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ compte, action: "importer", jours: local.jours, quotidien: local.quotidien }),
      });
      if (imp.ok) etat = await imp.json();
      else if (imp.status === 409) {
        // Déjà transféré entre-temps (autre onglet) : on relit la base
        const relu = await fetch("/api/todos", { credentials: "include", cache: "no-store" });
        if (!relu.ok) return null;
        etat = await relu.json();
      } else return null;
    }
    const agenda: Agenda = { jours: etat.jours ?? {}, quotidien: etat.quotidien ?? [] };
    ecrireAgendaLocal(compte, agenda);
    return agenda;
  } catch {
    return null;
  }
}

// Ajoute une tâche au jour donné (défi d'une roue « C'est parti ! »…), dans le navigateur et en base.
// L'agenda est d'abord relu en base, pour ne pas écraser une tâche ajoutée sur un autre appareil.
// Une tâche au même texte déjà présente ce jour-là n'est pas ajoutée deux fois.
// Sans compte : pas de Todo-List, rien n'est ajouté (renvoie false).
export async function ajouterTacheDuJour(compte: string | null, jour: string, tache: Record<string, unknown>): Promise<boolean> {
  if (typeof window === "undefined" || !compte) return false;
  await synchroniserTodos(compte);
  const agenda = lireAgendaLocal(compte);
  const duJour = agenda.jours[jour] ?? [];
  if (duJour.some((t) => t.text === tache.text)) return true;
  const nouvelle = [...duJour, tache];
  agenda.jours[jour] = nouvelle;
  ecrireAgendaLocal(compte, agenda);
  pousserTodos(compte, "jour", { jour, taches: nouvelle });
  window.dispatchEvent(new Event(EVENEMENT_TODOS));
  return true;
}

// « Je me lance ! » sur un Fil Rouge (non favori) de /fil_rouge : sa tâche arrive dans la Todo-List du jour, la même
// que si elle avait été ajoutée depuis le calendrier (« Mon fil rouge » → Todo-List) : même texte « Titre pour
// Objectif », même marque de jeu. Le calendrier la reconnaît donc comme la sienne : on peut la cocher, la déplacer ou
// la passer au Quotidien. Déjà dans la Todo-List du jour ou au Quotidien : rien n'est ajouté en double.
// À attendre avant d'ouvrir le jeu (la tâche part en base). Une tâche ajoutée allume le badge turquoise (« Mon suivi », bouton « Agenda Todo-List », date du jour), comme les
// roues. Sans compte : pas de Todo-List, rien n'est ajouté (renvoie false).
export async function ajouterTacheFilRougeDuJour(titre: string, objectif: string | undefined, jour: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  let compte: string | null = null;
  try {
    const r = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
    if (r.ok) {
      const data = (await r.json()) as { user?: { id?: number | string } };
      if (data.user?.id != null) compte = String(data.user.id);
    }
  } catch {
    // hors connexion : rien n'est ajouté
  }
  if (!compte) return false;
  const texte = `${titre} pour ${objectif || "…"}`;
  const agenda = (await synchroniserTodos(compte)) ?? lireAgendaLocal(compte);
  const dejaLa =
    agenda.quotidien.some((t) => t.text === texte) ||
    (agenda.jours[jour] ?? []).some((t) => t.text === texte && !String(t.id).startsWith("q-"));
  if (dejaLa) return true;
  const ajoutee = await ajouterTacheDuJour(compte, jour, {
    id: `${jour}-${Date.now()}`,
    text: texte,
    completed: false,
    jeu: { type: "filrouge", titre, objectif },
  });
  if (ajoutee) {
    localStorage.setItem("sorea_has_notification", "true");
    localStorage.setItem("sorea_todo_notification", "true");
    window.dispatchEvent(new Event("sorea_notification_update"));
    // Le jeu s'ouvre juste après (la page peut se recharger) : on attend que la tâche soit partie en base
    await envoyerAttente();
  }
  return ajoutee;
}
