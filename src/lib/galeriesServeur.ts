// Galeries du Miroir (affirmations) et de la Visualisation (pellicules) enregistrées en base (/api/galeries),
// quand l'utilisatrice est connectée ; de même pour les cartes « Vente » (affirmations et visualisations) que
// l'admin prépare dans /dashboard/admin/products. Les galeries gardent leur copie dans le navigateur (affichage immédiat) ;
// chaque changement (carte ajoutée, modifiée, mise à la Corbeille, restaurée, supprimée définitivement, favori)
// part en base. Au chargement, la base remplace la copie du navigateur : effacer les données du navigateur ne
// fait donc rien disparaître, seule « Supprimer définitivement » retire une carte. Sans compte (visiteuse),
// tout reste dans le navigateur. L'affirmation lancée par « M'affirmer » (Miroir) et la pellicule projetée
// (Visualisation) partent aussi en base : elles sont retrouvées sur un autre appareil.

export type NomGalerie = "miroir" | "visualisation" | "admin_affirmations" | "admin_visualisations";
const NOMS: NomGalerie[] = ["miroir", "visualisation", "admin_affirmations", "admin_visualisations"];
export const EVENEMENT_SYNC_GALERIES = "sorea_galeries_sync"; // les galeries relisent leurs cartes (venues de la base)

// Ce que chaque galerie garde dans le navigateur (la Boutique, elle, vient déjà de la base). Les cartes
// « Vente » de l'admin n'ont pas de favori.
const CLES: Record<NomGalerie, { cartes: string; corbeille: string; favori?: string; choisie?: string }> = {
  miroir: {
    cartes: "sorea_affirmations",
    corbeille: "sorea_affirmations_trash",
    favori: "sorea_affirmations_favorites",
    choisie: "sorea_active_custom_affirmation", // carte lancée par « M'affirmer »
  },
  visualisation: {
    cartes: "sorea_visualisation_pellicules",
    corbeille: "sorea_visualisation_trash",
    favori: "sorea_visualisation_favorites",
    choisie: "sorea_active_visualisation_pellicule", // pellicule projetée (« Projeter »)
  },
  admin_affirmations: { cartes: "sorea_admin_vente_affirmations", corbeille: "sorea_admin_vente_trash" },
  admin_visualisations: { cartes: "sorea_admin_vente_visualisations", corbeille: "sorea_admin_vente_visualisation_trash" },
};
// « M'affirmer » ouvre le Miroir sur l'affirmation choisie (mode « custom », une fois) : effacé à la déconnexion
const CLES_MODE_MIROIR = { mode: "sorea_active_mode", index: "sorea_custom_index" };
const CLE_COMPTE = "sorea_galeries_compte"; // compte à qui appartient la copie du navigateur
const CLE_ATTENTE = "sorea_galeries_en_attente"; // { compte, noms } : galeries modifiées pas encore parties
const INTERVALLE = 1500; // ms entre deux vérifications des changements

type Galerie = { cartes: unknown[]; corbeille: unknown[]; favori: string | null; choisie?: unknown };
// Galerie absente de la réponse : elle ne concerne pas ce compte (cartes « Vente » pour une non-admin)
type EtatServeur = { userId: number } & Partial<Record<NomGalerie, Galerie | null>>;
type Attente = { compte: string; noms: NomGalerie[] };

const lire = <T,>(cle: string, defaut: T): T => {
  try {
    const v = localStorage.getItem(cle);
    return v ? (JSON.parse(v) as T) : defaut;
  } catch {
    return defaut;
  }
};

// Photo d'une galerie dans le navigateur, pour voir si elle a changé
const photo = (nom: NomGalerie) => Object.values(CLES[nom]).map((k) => localStorage.getItem(k) ?? "").join("\u0000");

function favoriLocal(nom: NomGalerie): string | null {
  const cle = CLES[nom].favori;
  if (!cle) return null;
  const v = lire<unknown>(cle, null);
  if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : null;
  return typeof v === "string" && v ? v : null;
}

// Ce qui part en base du choix « M'affirmer » / « Projeter ». Pour une pellicule, seuls son numéro et son titre :
// c'est toujours la version de l'album qui est projetée (src/lib/pelliculeActive.ts), photos comprises
function choisieAEnvoyer(nom: NomGalerie): unknown {
  const cle = CLES[nom].choisie;
  if (!cle) return null;
  const v = lire<{ id?: unknown; title?: unknown } | null>(cle, null);
  if (!v || typeof v !== "object" || typeof v.id !== "string") return null;
  return nom === "visualisation" ? { id: v.id, title: v.title } : v;
}

function oublierLocal(nom: NomGalerie) {
  for (const k of Object.values(CLES[nom])) localStorage.removeItem(k);
  localStorage.removeItem(CLE_CHOIX_FRAIS(nom));
  if (nom === "miroir") Object.values(CLES_MODE_MIROIR).forEach((k) => localStorage.removeItem(k));
  if (nom === "visualisation") localStorage.removeItem("sorea_visualisation_projection_demandee"); // « Me projeter » en attente
}

// Données venues de la base : elles remplacent la copie du navigateur. false : navigateur plein, copie ratée.
// garderChoisie : choix fait dans ce navigateur qui n'a pas pu partir avant la relecture (galerie pas encore copiée
// ici, juste après une connexion) : il n'est pas remplacé par l'ancien choix de la base, il y part ensuite
function appliquer(nom: NomGalerie, g: Galerie, garderChoisie = false): boolean {
  const cles = CLES[nom];
  try {
    localStorage.setItem(cles.cartes, JSON.stringify(g.cartes));
    localStorage.setItem(cles.corbeille, JSON.stringify(g.corbeille));
    if (cles.favori) {
      if (g.favori) localStorage.setItem(cles.favori, JSON.stringify([g.favori]));
      else localStorage.removeItem(cles.favori);
    }
    // Affirmation ou pellicule choisie en base : elle remplace celle du navigateur (le mode du jeu, lui, ne change
    // pas : on arrive toujours sur Favoris). Rien en base : celle du navigateur est gardée (elle partira en base)
    if (cles.choisie && !garderChoisie && g.choisie && JSON.stringify(g.choisie) !== JSON.stringify(choisieAEnvoyer(nom))) {
      localStorage.setItem(cles.choisie, JSON.stringify(g.choisie));
      if (nom === "miroir") window.dispatchEvent(new Event("customAffirmationChanged"));
    }
    return true;
  } catch (e) {
    // Navigateur plein (photos trop lourdes) : la galerie reste en base, elle n'est simplement pas gardée ici
    console.error("Stockage du navigateur plein : galerie non copiée", e);
    oublierLocal(nom); // pas de copie à moitié écrite
    return false;
  }
}

// Choix tout juste fait (« M'affirmer », « Me projeter », jeu lancé par un Fil Rouge) : marqué quelques minutes,
// le temps qu'il parte en base ; la relecture de la base ne le remplace pas pendant ce temps
const CLE_CHOIX_FRAIS = (nom: NomGalerie) => `sorea_choix_frais_${nom}`;
const DUREE_CHOIX_FRAIS = 2 * 60_000;
const choixFrais = (nom: NomGalerie) => Date.now() - Number(localStorage.getItem(CLE_CHOIX_FRAIS(nom)) || 0) < DUREE_CHOIX_FRAIS;

// --- État de la synchronisation ---
let compteCourant: string | null = null;
let pret = false; // la base a été relue : les changements du navigateur peuvent partir
const dernierePhoto: Partial<Record<NomGalerie, string>> = {}; // ce que la base contient déjà
const envoisEnCours: Partial<Record<NomGalerie, boolean>> = {};
let minuterie: ReturnType<typeof setInterval> | null = null;
let gerees: NomGalerie[] = []; // galeries de ce compte (renvoyées par la base)

function marquer(nom: NomGalerie, aEnvoyer: boolean) {
  if (!compteCourant) return;
  const a = lire<Attente | null>(CLE_ATTENTE, null);
  const noms = new Set(a?.compte === compteCourant ? a.noms : []);
  if (aEnvoyer) noms.add(nom);
  else noms.delete(nom);
  if (noms.size) localStorage.setItem(CLE_ATTENTE, JSON.stringify({ compte: compteCourant, noms: [...noms] }));
  else localStorage.removeItem(CLE_ATTENTE);
}

// Envoie la galerie telle qu'elle est dans le navigateur. false : pas partie (hors connexion, refus…)
async function envoyer(nom: NomGalerie): Promise<boolean> {
  const cles = CLES[nom];
  // Galerie jamais ouverte dans ce navigateur : rien à envoyer (la base garderait une galerie vide)
  if (localStorage.getItem(cles.cartes) === null) return true;
  const p = photo(nom);
  marquer(nom, true);
  let statut: number;
  try {
    const r = await fetch("/api/galeries", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        nom,
        cartes: lire<unknown[]>(cles.cartes, []),
        corbeille: lire<unknown[]>(cles.corbeille, []),
        favori: favoriLocal(nom),
        ...(cles.choisie && { choisie: choisieAEnvoyer(nom) }),
      }),
    });
    statut = r.status;
  } catch {
    return false; // hors connexion : on réessaiera
  }
  if (statut === 401) {
    compteCourant = null;
    pret = false;
    localStorage.removeItem(CLE_ATTENTE);
    return false;
  }
  if (statut === 403) {
    // Galerie réservée (cartes « Vente » de l'admin) : elle ne part plus
    marquer(nom, false);
    return true;
  }
  if (statut >= 400) return false;
  dernierePhoto[nom] = p;
  if (cles.choisie) localStorage.removeItem(CLE_CHOIX_FRAIS(nom)); // le choix est en base
  if (photo(nom) === p) marquer(nom, false); // changée pendant l'envoi : elle repartira
  return true;
}

// Vérifie régulièrement si une galerie a changé dans le navigateur et l'envoie
function verifier() {
  if (!pret || !compteCourant) return;
  for (const nom of gerees) {
    if (envoisEnCours[nom] || photo(nom) === dernierePhoto[nom]) continue;
    envoisEnCours[nom] = true;
    void envoyer(nom).finally(() => (envoisEnCours[nom] = false));
  }
}

function demarrerSurveillance() {
  if (minuterie) return;
  minuterie = setInterval(verifier, INTERVALLE);
  // Page quittée ou mise en arrière-plan : le dernier changement part tout de suite
  const partir = () => verifier();
  window.addEventListener("pagehide", partir);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") partir();
  });
}

async function lireServeur(): Promise<EtatServeur | "visiteuse" | null> {
  try {
    const r = await fetch("/api/galeries", { credentials: "include", cache: "no-store" });
    if (r.status === 401) return "visiteuse";
    return r.ok ? ((await r.json()) as EtatServeur) : null;
  } catch {
    return null;
  }
}

let syncEnCours: Promise<void> | null = null;

// À appeler quand une galerie s'affiche : relit la base (et envoie d'abord ce qui n'était pas parti)
export function synchroniserGaleries(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!syncEnCours) {
    const avant = NOMS.map(photo).join("\u0001");
    syncEnCours = synchroniser()
      .then(() => {
        if (NOMS.map(photo).join("\u0001") !== avant) window.dispatchEvent(new Event(EVENEMENT_SYNC_GALERIES));
      })
      .finally(() => (syncEnCours = null));
  }
  return syncEnCours;
}

// Choix « Me projeter » / « M'affirmer » fait à l'instant : noté « à envoyer » tout de suite (pas au prochain passage
// de la surveillance), pour que la relecture de la base faite à l'arrivée sur le jeu l'envoie d'abord au lieu de le
// remplacer par l'ancien choix enregistré
export function signalerChoix(nom: NomGalerie) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CLE_CHOIX_FRAIS(nom), String(Date.now()));
  const compte = compteCourant ?? localStorage.getItem(CLE_COMPTE);
  if (!compte) return; // sans compte : rien ne part en base
  const a = lire<Attente | null>(CLE_ATTENTE, null);
  const noms = new Set(a?.compte === compte ? a.noms : []);
  noms.add(nom);
  localStorage.setItem(CLE_ATTENTE, JSON.stringify({ compte, noms: [...noms] }));
  verifier();
}

// Change une galerie en dehors de son affichage (achat à la Boutique au retour du paiement…). Le changement est
// fait une fois la base relue (sinon la relecture l'écraserait) ; il est noté « à envoyer » (il part même si la
// page est quittée tout de suite) et les galeries affichées relisent leurs cartes. changer reçoit null quand la
// galerie n'a encore jamais été enregistrée dans ce navigateur.
export async function modifierGalerie(nom: NomGalerie, changer: (cartes: unknown[] | null) => unknown[]) {
  await synchroniserGaleries();
  const cle = CLES[nom].cartes;
  const avant = lire<unknown[] | null>(cle, null);
  localStorage.setItem(cle, JSON.stringify(changer(Array.isArray(avant) ? avant : null)));
  if (compteCourant && (gerees.includes(nom) || !pret)) marquer(nom, true);
  window.dispatchEvent(new Event(EVENEMENT_SYNC_GALERIES));
  verifier();
}

async function synchroniser() {
  const connu = localStorage.getItem(CLE_COMPTE);
  // Changements pas encore partis (hors connexion, page fermée trop tôt) : ils partent avant de relire la base,
  // sinon elle les écraserait
  const attente = lire<Attente | null>(CLE_ATTENTE, null);
  // Choix (« M'affirmer », « Me projeter », Fil Rouge) fait à l'instant mais pas encore parti (galerie pas encore
  // copiée dans ce navigateur, compte pas encore connu juste après une connexion) : la base ne le remplace pas
  const choixAGarder = new Set<NomGalerie>(NOMS.filter((nom) => choixFrais(nom) && choisieAEnvoyer(nom) !== null));
  if (connu && attente?.compte === connu) {
    compteCourant = connu;
    for (const nom of attente.noms) if (!(await envoyer(nom))) return; // pas partis : on garde la copie du navigateur
  }

  // État des galeries dans le navigateur avant la relecture : une galerie changée pendant celle-ci (favori choisi à
  // l'instant…) ne sera pas écrasée par la base, elle y repartira
  const avantLecture = Object.fromEntries(NOMS.map((nom) => [nom, photo(nom)]));
  const etat = await lireServeur();
  if (etat === "visiteuse") {
    pret = false;
    compteCourant = null;
    localStorage.removeItem(CLE_ATTENTE);
    // Déconnectée : les galeries du compte qui vient de partir sont effacées de ce navigateur (une autre personne
    // ne les voit pas) ; elles reviendront à la prochaine connexion
    if (connu) {
      NOMS.forEach(oublierLocal);
      localStorage.removeItem(CLE_COMPTE);
    }
    return;
  }
  if (!etat) return; // hors connexion : on garde la copie du navigateur

  const compte = String(etat.userId);
  if (compte !== connu) localStorage.removeItem(CLE_ATTENTE); // changements d'un autre compte : ils ne partent pas ici
  compteCourant = compte;
  gerees = NOMS.filter((nom) => etat[nom] !== undefined);
  // Galeries qui ne concernent pas ce compte : celles d'un autre compte connu de ce navigateur sont effacées
  if (connu && connu !== compte) NOMS.filter((nom) => !gerees.includes(nom)).forEach(oublierLocal);
  for (const nom of [...gerees]) {
    const g = etat[nom];
    // Changée dans ce navigateur pendant la relecture (même compte) : gardée, elle repart en base juste après
    if (g && connu === compte && photo(nom) !== avantLecture[nom]) {
      delete dernierePhoto[nom];
    } else if (g) {
      if (appliquer(nom, g, choixAGarder.has(nom))) {
        dernierePhoto[nom] = photo(nom);
        // Choix fait dans ce navigateur mais pas encore en base : il y part
        if (choixAGarder.has(nom) || (!g.choisie && choisieAEnvoyer(nom) !== null)) delete dernierePhoto[nom];
      }
      // Copie ratée : ce que la galerie affichera ici (cartes de départ…) ne doit pas remplacer celle de la base
      else gerees = gerees.filter((n) => n !== nom);
    } else {
      // Rien encore en base : la galerie du navigateur y part (première fois), sauf si elle appartient à un autre
      // compte connu de ce navigateur (la galerie repart alors de zéro)
      if (connu && connu !== compte) oublierLocal(nom);
      delete dernierePhoto[nom];
    }
  }
  localStorage.setItem(CLE_COMPTE, compte);
  pret = true;
  demarrerSurveillance();
  verifier();
}
