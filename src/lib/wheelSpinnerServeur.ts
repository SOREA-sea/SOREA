// Wheel-Spinner enregistré en base (/api/wheel-spinner), quand l'utilisatrice est connectée.
// Les roues gardent leur copie dans le navigateur (affichage immédiat) ; chaque changement entre dans une liste
// d'attente du navigateur puis part en base, dans l'ordre (hors connexion, il repart au retour d'internet).
// Au chargement, la base remplace la copie du navigateur : la roue bloquée du jour, le défi en attente et les
// tirages suivent le compte (impossible de débloquer la roue en changeant de navigateur, et deux comptes sur le
// même navigateur ne se mélangent plus). Sans compte (visiteuse), tout reste dans le navigateur.

export type Roue = "bienetre" | "sport" | "nutrition";
const ROUES: Roue[] = ["bienetre", "sport", "nutrition"];
const NOM_COULEUR: Record<Roue, string> = { bienetre: "BienEtre", sport: "Sport", nutrition: "Nutrition" };
export const EVENEMENT_SYNC_WS = "sorea_ws_sync"; // les roues relisent leur état (données venues de la base)

const CLE_ATTENTE = "sorea_ws_en_attente";
const CLE_COMPTE = "sorea_ws_compte";
const CLE_FAVORI = "sorea_favori_wheel";
const CLE_FUSEAU = "sorea_ws_fuseau"; // fuseau horaire du compte (celui du serveur)
const PREFIXE_DEFIS = "sorea_used_defis_";

const cleLock = (r: Roue) => `sorea_ws_${r}_lock`;
const clePending = (r: Roue) => `sorea_ws_${r}_pending`;
const cleThemes = (r: Roue, mode: string) => `sorea_ws_${r}_themes_sortis_${mode}`;
const cleCouleur = (r: Roue) => `soreaThemeActif_${NOM_COULEUR[r]}`;

// Jour local AAAA-MM-JJ
const jourLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Jour (AAAA-MM-JJ) d'un moment, au fuseau du compte : la roue se renouvelle au même minuit que sur le serveur,
// quelle que soit l'heure de l'ordinateur. Sans compte (visiteuse), au fuseau de l'ordinateur.
export function jourWS(moment: number = Date.now()): string {
  const fuseau = typeof window !== "undefined" ? localStorage.getItem(CLE_FUSEAU) : null;
  if (fuseau) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(moment));
    } catch {
      // fuseau inconnu : celui de l'ordinateur
    }
  }
  return jourLocal(new Date(moment));
}

// Roue bloquée aujourd'hui ? (blocage enregistré avec son jour ; les anciens, seulement avec l'heure du blocage)
export const verrouDuJour = (lock: { jour?: string; timestamp?: number } | null) =>
  !!lock && (lock.jour ?? (lock.timestamp ? jourWS(lock.timestamp) : null)) === jourWS();

const lire = <T,>(cle: string, defaut: T): T => {
  try {
    const v = localStorage.getItem(cle);
    return v ? (JSON.parse(v) as T) : defaut;
  } catch {
    return defaut;
  }
};

// --- Envois, dans l'ordre (liste d'attente gardée dans le navigateur) ---
type Envoi = { id: string; compte: string; action: string; donnees: Record<string, unknown> };
let compteCourant: string | null = null;
let envoiEnCours: Promise<boolean> | null = null;

// Compte connecté connu (pour ranger un défi dans la Todo-List du bon compte), null : visiteuse
export const compteWS = () => compteCourant ?? (typeof window !== "undefined" ? localStorage.getItem(CLE_COMPTE) : null);

function definirCompte(compte: string | null) {
  compteCourant = compte;
  if (!compte) localStorage.removeItem(CLE_ATTENTE);
}

export function pousserWS(action: string, donnees: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  // Compte pas encore relu (la page vient de s'ouvrir) : celui déjà connu de ce navigateur
  if (!compteCourant) compteCourant = localStorage.getItem(CLE_COMPTE);
  if (!compteCourant) return;
  const liste = lire<Envoi[]>(CLE_ATTENTE, []);
  liste.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, compte: compteCourant, action, donnees });
  localStorage.setItem(CLE_ATTENTE, JSON.stringify(liste));
  void envoyer();
}

function envoyer(): Promise<boolean> {
  if (!envoiEnCours) envoiEnCours = vider().finally(() => (envoiEnCours = null));
  return envoiEnCours;
}

async function vider(): Promise<boolean> {
  if (!compteCourant) return lire<Envoi[]>(CLE_ATTENTE, []).length === 0;
  let refuse = false;
  for (;;) {
    const liste = lire<Envoi[]>(CLE_ATTENTE, []).filter((e) => e.compte === compteCourant);
    localStorage.setItem(CLE_ATTENTE, JSON.stringify(liste));
    const envoi = liste[0];
    if (!envoi) break;
    let statut: number;
    try {
      const r = await fetch("/api/wheel-spinner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: envoi.action, ...envoi.donnees }),
      });
      statut = r.status;
    } catch {
      return false; // hors connexion : on réessaiera
    }
    if (statut >= 500) return false;
    if (statut === 401) {
      definirCompte(null);
      return false;
    }
    // Refusé par le serveur (roue déjà jouée aujourd'hui sur un autre appareil, paiement non vérifié…) :
    // on relira la base, qui fait foi (la roue se rebloque si le déblocage a été refusé)
    if (statut >= 400) refuse = true;
    // Roue débloquée après paiement : on relit aussi la base (une relecture lancée juste avant l'aurait rebloquée)
    if (envoi.action === "rejouer" && statut < 300) refuse = true;
    localStorage.setItem(CLE_ATTENTE, JSON.stringify(lire<Envoi[]>(CLE_ATTENTE, []).filter((e) => e.id !== envoi.id)));
  }
  if (refuse) setTimeout(() => void synchroniserWS(), 0);
  return true;
}

// --- Copie du navigateur <-> base ---
type EtatRoue = {
  attente: unknown;
  verrou: { jour: string; resultat: unknown } | null;
  themesSortis: Record<string, string[]>;
  couleur: string | null;
};
type EtatServeur = {
  userId: number;
  fuseau?: string;
  vide: boolean;
  roues: Partial<Record<Roue, EtatRoue>>;
  favori: string | null;
  defisSortis: Record<string, number[]>;
};

// Photo de tout ce que les roues gardent dans le navigateur
function cles(): string[] {
  const liste: string[] = [CLE_FAVORI];
  for (const r of ROUES) liste.push(cleLock(r), clePending(r), cleThemes(r, "default"), cleThemes(r, "cycle"), cleCouleur(r));
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIXE_DEFIS)) liste.push(k);
  }
  return liste;
}
const photo = () => JSON.stringify(cles().sort().map((k) => [k, localStorage.getItem(k)]));

// Pour le premier transfert en base
function lireLocal() {
  const roues: Record<string, unknown> = {};
  const aujourdhui = jourLocal(new Date());
  for (const r of ROUES) {
    const lock = lire<{ jour?: string; timestamp?: number; resultat?: unknown } | null>(cleLock(r), null);
    const jour = lock?.jour ?? (lock?.timestamp ? jourLocal(new Date(lock.timestamp)) : null);
    roues[r] = {
      attente: lire<{ resultat?: unknown } | null>(clePending(r), null)?.resultat ?? null,
      verrouJour: jour === aujourdhui ? jour : null,
      verrouResultat: lock?.resultat ?? null,
      themesSortis: { default: lire<string[]>(cleThemes(r, "default"), []), cycle: lire<string[]>(cleThemes(r, "cycle"), []) },
      couleur: localStorage.getItem(cleCouleur(r)),
    };
  }
  const defisSortis: Record<string, number[]> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIXE_DEFIS)) defisSortis[k.slice(PREFIXE_DEFIS.length)] = lire<number[]>(k, []);
  }
  return { roues, favori: localStorage.getItem(CLE_FAVORI), defisSortis };
}

function oublierLocal() {
  for (const k of cles()) localStorage.removeItem(k);
}

// Données venues de la base : elles remplacent la copie du navigateur
function appliquer(etat: EtatServeur) {
  oublierLocal();
  for (const r of ROUES) {
    const e = etat.roues[r];
    if (!e) continue;
    if (e.attente) localStorage.setItem(clePending(r), JSON.stringify({ resultat: e.attente }));
    if (e.verrou?.resultat) {
      // Jour du blocage (au fuseau du compte) : la roue reste bloquée ce jour-là, libre dès minuit
      localStorage.setItem(cleLock(r), JSON.stringify({ jour: e.verrou.jour, timestamp: new Date(`${e.verrou.jour}T12:00:00`).getTime(), resultat: e.verrou.resultat }));
    }
    for (const mode of ["default", "cycle"]) {
      if (e.themesSortis?.[mode]?.length) localStorage.setItem(cleThemes(r, mode), JSON.stringify(e.themesSortis[mode]));
    }
    if (e.couleur) localStorage.setItem(cleCouleur(r), e.couleur);
  }
  if (etat.favori) localStorage.setItem(CLE_FAVORI, etat.favori);
  for (const [theme, indices] of Object.entries(etat.defisSortis ?? {})) localStorage.setItem(PREFIXE_DEFIS + theme, JSON.stringify(indices));
}

// Quelque chose a changé depuis le début de la synchronisation : les roues (et les pages qui montrent
// leurs couleurs ou la roue favorite) se réaffichent
function prevenirSiChange(avant: string) {
  if (photo() === avant) return;
  window.dispatchEvent(new Event(EVENEMENT_SYNC_WS));
  ["themeChange_BienEtre", "themeChange_Sport", "themeChange_Nutrition", "favoriChange"].forEach((n) => window.dispatchEvent(new Event(n)));
}

async function lireServeur(): Promise<EtatServeur | "visiteuse" | null> {
  try {
    const r = await fetch("/api/wheel-spinner", { credentials: "include", cache: "no-store" });
    if (r.status === 401) return "visiteuse";
    return r.ok ? ((await r.json()) as EtatServeur) : null;
  } catch {
    return null;
  }
}

let syncEnCours: Promise<void> | null = null;
export function synchroniserWS(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!syncEnCours) {
    const avant = photo(); // état affiché par les roues avant la synchronisation
    syncEnCours = synchroniser()
      .then(() => prevenirSiChange(avant))
      .finally(() => (syncEnCours = null));
  }
  return syncEnCours;
}

async function synchroniser() {
  const connu = localStorage.getItem(CLE_COMPTE);
  if (connu) compteCourant = connu;
  // Les changements en attente partent avant de relire la base (sinon elle écraserait ce qui n'est pas parti)
  let toutEnvoye = await envoyer();
  const etat = await lireServeur();
  if (etat === "visiteuse") {
    definirCompte(null);
    // Déconnectée : la copie du compte qui vient de partir (défi en attente, roue bloquée, tirages…) est effacée,
    // pour qu'une autre personne sur ce navigateur ne voie pas son défi
    if (connu) {
      oublierLocal();
      localStorage.removeItem(CLE_COMPTE);
    }
    localStorage.removeItem(CLE_FUSEAU);
    return;
  }
  if (!etat) return; // hors connexion : on garde la copie du navigateur
  if (etat.fuseau) localStorage.setItem(CLE_FUSEAU, etat.fuseau);
  const compte = String(etat.userId);
  if (compte !== connu) {
    compteCourant = compte; // les changements en attente d'un autre compte ne partent pas vers celui-ci
    toutEnvoye = true;
  }
  if (!toutEnvoye) return;

  if (etat.vide) {
    // Copie d'un autre compte (connu de ce navigateur) : on ne la transfère pas
    if (connu && connu !== compte) oublierLocal();
    try {
      const r = await fetch("/api/wheel-spinner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "importer", ...lireLocal() }),
      });
      if (r.ok) appliquer((await r.json()) as EtatServeur);
      else if (r.status === 409) {
        const relu = await lireServeur();
        if (relu && relu !== "visiteuse") appliquer(relu);
      } else return;
    } catch {
      return;
    }
  } else {
    appliquer(etat);
  }
  localStorage.setItem(CLE_COMPTE, compte);
  compteCourant = compte;
}
