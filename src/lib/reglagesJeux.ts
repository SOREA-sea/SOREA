// Point de départ de chaque jeu d'un Fil Rouge (choisi dans l'éditeur de la routine) : quand la routine lance le jeu,
// il s'ouvre directement sur ce réglage, sans avoir à choisir. Les boutons restent utilisables en pause.
// - Miroir (« miroire »)   : « Mon rythme / Par défaut » (rythme) ou une affirmation de la galerie (carte)
// - Photo (« appareil »)   : « Aléatoire » (aleatoire) ou une pellicule de l'album (carte)
// - Roue (« roue »)        : « Mon rythme » (rythme) ou « Par défaut » (defaut)
// Sans réglage, le jeu s'ouvre comme d'habitude (Favoris pour le Miroir et la Photo, « Par défaut » pour la roue).
// Utilisé par le navigateur et par le serveur (/api/fil-rouge) : pas d'accès au navigateur ici.

export type ReglageJeu =
  | { mode: "rythme" }
  | { mode: "defaut" }
  | { mode: "aleatoire" }
  | { mode: "carte"; id: string };

export type ReglagesJeux = Record<string, ReglageJeu>;

// Demande déposée pour la roue (« cycle » ou « default »), lue puis effacée par la page de la roue
export const CLE_MODE_WS_DEMANDE = "sorea_ws_mode_demande";

// Modes permis pour chaque jeu
export const MODES_PAR_JEU: Record<string, ReglageJeu["mode"][]> = {
  miroire: ["rythme", "carte"],
  appareil: ["aleatoire", "carte"],
  roue: ["rythme", "defaut"],
};

export const jeuReglable = (cle: string) => cle in MODES_PAR_JEU;

// Réglages des deux Fils Rouges de départ de SOREA (tant que l'utilisatrice ne les a pas changés) :
// « Mon matin » : l'affirmation et la pellicule en favori au départ (« Mon Bien-être »), la roue « Par défaut » ;
// « Ma journée chargée » : celles qui ne sont pas en favori (« Projet & Objectifs »)
export const REGLAGES_DE_DEPART: Record<string, ReglagesJeux> = {
  conseille: { miroire: { mode: "carte", id: "1" }, appareil: { mode: "carte", id: "1" }, roue: { mode: "defaut" } },
  "journee-chargee": { miroire: { mode: "carte", id: "2" }, appareil: { mode: "carte", id: "2" } },
};

// Réglage reçu valable pour ce jeu (sinon null)
export function lireReglage(cle: string, v: unknown): ReglageJeu | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const modes = MODES_PAR_JEU[cle];
  if (!modes || typeof o.mode !== "string" || !modes.includes(o.mode as ReglageJeu["mode"])) return null;
  if (o.mode === "carte") {
    return typeof o.id === "string" && o.id.length > 0 && o.id.length <= 120 ? { mode: "carte", id: o.id } : null;
  }
  return { mode: o.mode as "rythme" | "defaut" | "aleatoire" };
}

// Réglages reçus, gardés seulement pour les jeux de la routine (null : rien de valable n'a été envoyé)
export function lireReglages(v: unknown, etapes: string[]): ReglagesJeux | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const reglages: ReglagesJeux = {};
  for (const cle of etapes) {
    const r = lireReglage(cle, (v as Record<string, unknown>)[cle]);
    if (r) reglages[cle] = r;
  }
  return reglages;
}

// Réglages d'une routine : les siens, sinon ceux de départ de SOREA (routines « Mon matin », « Ma journée chargée »)
export const reglagesDe = (item: { id: string; reglages?: ReglagesJeux }): ReglagesJeux =>
  item.reglages ?? REGLAGES_DE_DEPART[item.id] ?? {};
