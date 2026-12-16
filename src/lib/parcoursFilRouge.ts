// Parcours Fil Rouge du jour : quel Fil Rouge est en cours, et combien de ses jeux sont terminés.
//
// Règles (consigne SOREA) :
// - chaque jeu terminé est enregistré : si l'utilisatrice quitte, elle reprend au jeu où elle s'était arrêtée ;
// - le jour n'est validé (streak) que lorsque TOUS les jeux du Fil Rouge sont terminés ce jour-là ;
// - le lendemain, le parcours de la veille ne compte plus : on repart du premier jeu (et sans Fil Rouge
//   terminé la veille, la série repart de zéro : c'est le calcul des jours consécutifs du streak qui le fait).
//
// Deux façons de jouer un Fil Rouge :
// - engagée : le Fil Rouge favori, lancé avec « Je m'engage » (puis « Continuer mon Fil Rouge ») : engagement de
//   7 jours, tâche verrouillée du Quotidien, témoin, série (streak), médaille, avertissement si elle quitte le jeu ;
// - libre : « Je me lance ! » sur un autre Fil Rouge, ou une tâche Fil Rouge non verrouillée de la to-do : les jeux
//   s'enchaînent, mais sans tâche créée, sans témoin, sans série. Permis même pendant un engagement.
// Les deux parcours du jour sont enregistrés à part : jouer librement n'efface pas la progression engagée.
//
// Les jeux signalent leur fin avec signalerJeuTermine(cle) ; le composant ParcoursFilRouge (layout) réagit
// à l'événement EVENEMENT_PARCOURS (témoin, avertissement, félicitations).

import { preparerJeu } from "./reglagesFilRouge";
import { lireFuseau } from "./fuseauCompte";
import { FilRougeItem, devaliderJourFilRouge, getAllFilRouges, getFeature, validerJourFilRouge } from "./favorites-store";
import { pousserFilRouge } from "./filRougeServeur";

const CLE_PARCOURS = "sorea_parcours_fil_rouge"; // parcours engagé du jour
const CLE_PARCOURS_LIBRE = "sorea_parcours_fil_rouge_libre"; // parcours libre du jour
const CLE_PARCOURS_COURANT = "sorea_parcours_fil_rouge_courant"; // le dernier lancé : "engage" ou "libre"
export type ModeParcours = "engage" | "libre";
const CLE_MODE: Record<ModeParcours, string> = { engage: CLE_PARCOURS, libre: CLE_PARCOURS_LIBRE };
export const EVENEMENT_PARCOURS = "sorea_parcours_update";
// « Recommencer » dans la fenêtre « Jeu accompli », sur la page du jeu (detail : clé du jeu) : le jeu repart du début
export const EVENEMENT_RECOMMENCER_JEU = "sorea_recommencer_jeu";
// Étoile (favori) touchée pendant un engagement (detail : titre du Fil Rouge engagé)
export const EVENEMENT_ETOILE_BLOQUEE = "sorea_etoile_bloquee";
// Suppression ou modification du Fil Rouge engagé tentée pendant l'engagement (detail : { titre, action })
export const EVENEMENT_FIL_ROUGE_PROTEGE = "sorea_fil_rouge_protege";
const CLE_ENGAGEMENT = "sorea_engagement_fil_rouge";
const CLE_MEDAILLES = "sorea_medailles_fil_rouge"; // séries de 7 jours réussies (médailles gagnées)
// Série rompue (un jour passé sans Fil Rouge terminé) : le témoin le dit une fois à l'utilisatrice
const CLE_SERIE_ROMPUE = "sorea_serie_rompue";
// Jour de la dernière rupture lue ici : une relecture de la base partie avant « J'ai compris » ne la fait pas revenir
const CLE_SERIE_ROMPUE_LUE = "sorea_serie_rompue_lue";
export const JOURS_ENGAGEMENT = 7; // une série dure 7 jours

export type ParcoursFilRouge = {
  filRougeId: string;
  titre: string;
  date: string; // AAAA-MM-JJ : le parcours ne vaut que pour ce jour-là
  etapes: string[]; // clés des jeux, dans l'ordre du Fil Rouge
  termines: number; // nombre de jeux terminés (les premiers de la liste)
  dernierJeuTermine?: string; // clé du dernier jeu terminé (pour les félicitations)
};

export const aujourdhuiTexte = () => {
  // Fuseau enregistré du compte si on le connaît (comme le serveur) ; sinon heure locale de l'appareil
  const fuseau = lireFuseau();
  if (fuseau) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    } catch {}
  }
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// Jour (AAAA-MM-JJ) décalé de n jours
export const jourPlusTexte = (jour: string, n: number) => {
  const [a, m, j] = jour.split("-").map(Number);
  const d = new Date(a, m - 1, j + n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const prevenir = () => window.dispatchEvent(new Event(EVENEMENT_PARCOURS));

// Parcours du jour, engagé (par défaut) ou libre (null : aucun, ou celui d'un autre jour)
export function lireParcours(mode: ModeParcours = "engage"): ParcoursFilRouge | null {
  if (typeof window === "undefined") return null;
  try {
    const p: ParcoursFilRouge | null = JSON.parse(localStorage.getItem(CLE_MODE[mode]) || "null");
    if (!p || p.date !== aujourdhuiTexte()) return null;
    // Fil Rouge supprimé entre-temps : plus de parcours (ni témoin, ni avertissement, ni suivi)
    if (!getAllFilRouges().some((f) => f.id === p.filRougeId)) {
      effacerParcours(mode);
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

// La progression engagée part aussi en base (connectée) : on la retrouve sur un autre appareil.
// Le jeu libre reste dans le navigateur : il ne compte pour rien.
// prevenirPages = false : c'est l'appelant qui préviendra les pages, après ses propres envois (voir signalerJeuTermine)
function enregistrer(p: ParcoursFilRouge, mode: ModeParcours, prevenirPages = true) {
  localStorage.setItem(CLE_MODE[mode], JSON.stringify(p));
  if (mode === "engage") pousserFilRouge("parcours", { parcours: p });
  if (prevenirPages) prevenir();
}

function effacerParcours(mode: ModeParcours) {
  localStorage.removeItem(CLE_MODE[mode]);
  if (mode === "engage") pousserFilRouge("parcours", { parcours: null });
}

// Engagement : dans le navigateur et en base (null : terminé, abandonné, rompu)
function ecrireEngagement(e: EngagementFilRouge | null) {
  if (e) localStorage.setItem(CLE_ENGAGEMENT, JSON.stringify(e));
  else localStorage.removeItem(CLE_ENGAGEMENT);
  pousserFilRouge("engagement", { engagement: e });
}

// Le parcours lancé en dernier (celui que les jeux font avancer en priorité)
export const lireCourant = (): ModeParcours =>
  typeof window !== "undefined" && localStorage.getItem(CLE_PARCOURS_COURANT) === "libre" ? "libre" : "engage";

// « Continuer » vers le jeu suivant d'un parcours : il redevient le parcours courant
export function choisirCourant(mode: ModeParcours) {
  localStorage.setItem(CLE_PARCOURS_COURANT, mode);
}

// Reprendre le parcours du jour de ce Fil Rouge (même Fil Rouge pas fini) ou en commencer un nouveau
function lancer(item: FilRougeItem, mode: ModeParcours): string {
  choisirCourant(mode);
  const actuel = lireParcours(mode);
  if (actuel && actuel.filRougeId === item.id && !parcoursTermine(actuel)) {
    prevenir();
    preparerJeu(item, actuel.etapes[actuel.termines]); // le jeu s'ouvre sur son réglage (affirmation, pellicule, mode)
    return lienJeu(actuel.etapes[actuel.termines]);
  }
  // Nouveau parcours (ou Fil Rouge déjà terminé aujourd'hui : on le refait depuis le début)
  enregistrer({ filRougeId: item.id, titre: item.title || "Sans titre", date: aujourdhuiTexte(), etapes: [...item.steps], termines: 0 }, mode);
  preparerJeu(item, item.steps[0]);
  return lienJeu(item.steps[0]);
}

export const parcoursTermine = (p: ParcoursFilRouge) => p.termines >= p.etapes.length;

// Adresse d'un jeu, ouvert directement sur l'activité (?play=true)
export const lienJeu = (cle: string) => {
  const href = getFeature(cle).href;
  return href.includes("?") ? `${href}&play=true` : `${href}?play=true`;
};

// Chemin (sans paramètres) de la page d'un jeu, pour savoir si on est « en plein dedans »
export const cheminJeu = (cle: string) => getFeature(cle).href.split("?")[0];

// Le Fil Rouge favori est-il engagé en ce moment (engagement de 7 jours en cours) ?
export const estEngage = (id: string) => {
  const e = etatEngagement();
  return e?.statut === "actif" && e.filRougeId === id;
};

// « Je m'engage » (puis « Continuer mon Fil Rouge ») sur le Fil Rouge favori : au premier clic, l'engagement de
// 7 jours commence aujourd'hui (tâche verrouillée du Quotidien, témoin, série, médaille) ; ensuite, on reprend
// le jeu du jour. Renvoie l'adresse du jeu à faire.
export function sEngager(item: FilRougeItem): string | null {
  if (item.steps.length === 0) return null;
  const e = etatEngagement();
  // Déjà engagée dans un autre Fil Rouge (ne devrait pas arriver : l'étoile est bloquée) : on joue librement
  if (e?.statut === "actif" && e.filRougeId !== item.id) return lancerLibre(item);
  if (e?.statut !== "actif") {
    ecrireEngagement({ filRougeId: item.id, titre: item.title || "Sans titre", objectif: item.objectif, debut: aujourdhuiTexte() });
    // Sa tâche arrive dans le Quotidien : badge turquoise comme pour les Wheel-Spinner (« Mon suivi »,
    // bouton « Agenda Todo-List » et date du jour), qui disparaît dès qu'on clique dessus
    localStorage.setItem("sorea_has_notification", "true");
    localStorage.setItem("sorea_todo_notification", "true");
    window.dispatchEvent(new Event("sorea_notification_update"));
  }
  return lancer(item, "engage");
}

// « Je me lance ! » : jouer un Fil Rouge librement (sans tâche, sans témoin, sans série)
export function lancerLibre(item: FilRougeItem): string | null {
  if (item.steps.length === 0) return null;
  return lancer(item, "libre");
}

// Tâche Fil Rouge de la to-do : la tâche verrouillée (engagement) continue l'engagement ; les autres se jouent librement
export function lancerDepuisTache(titre: string, objectif: string | undefined, tacheEngagement: boolean): string | null {
  const filsRouges = getAllFilRouges();
  const filRouge =
    filsRouges.find((f) => (f.title || "Sans titre") === titre && f.objectif === objectif) ??
    filsRouges.find((f) => (f.title || "Sans titre") === titre);
  if (!filRouge) return "/fil_rouge";
  return tacheEngagement && estEngage(filRouge.id) ? sEngager(filRouge) : lancerLibre(filRouge);
}

// Un jeu vient d'être terminé : s'il s'agit du jeu attendu dans le parcours du jour, on avance.
// Dernier jeu du Fil Rouge engagé : le jour est validé pour ce Fil Rouge.
// (Parcours libre : on avance aussi, mais rien n'est validé.) Le parcours lancé en dernier passe en premier.
export function signalerJeuTermine(cle: string) {
  if (typeof window === "undefined") return;
  const courant = lireCourant();
  const ordre: ModeParcours[] = courant === "libre" ? ["libre", "engage"] : ["engage", "libre"];
  for (const mode of ordre) {
    const p = lireParcours(mode);
    if (!p || parcoursTermine(p) || p.etapes[p.termines] !== cle) continue;
    const suivant: ParcoursFilRouge = { ...p, termines: p.termines + 1, dernierJeuTermine: cle };
    const valider = mode === "engage" && parcoursTermine(suivant) && estEngage(p.filRougeId);
    if (valider) validerJourFilRouge(p.filRougeId, p.date);
    // Ordre des envois : la progression, puis le jour validé, et seulement ensuite les pages sont prévenues.
    // (Prévenues plus tôt, elles verraient le 7e jour validé et enverraient la médaille avant le jour lui-même :
    // le serveur, qui vérifie les 7 jours, la refuserait.)
    enregistrer(suivant, mode, false);
    if (valider) pousserFilRouge("validerJour", { filRougeId: p.filRougeId, jour: p.date });
    prevenir();
    return;
  }
}

// Jeu dé-compté : il ne compte plus comme terminé (tâche du défi du Wheel-Spinner décochée). Seulement s'il est le
// dernier jeu terminé du parcours (les jeux se font dans l'ordre). Journée déjà validée : elle ne l'est plus.
export function annulerJeuTermine(cle: string) {
  if (typeof window === "undefined") return;
  const courant = lireCourant();
  const ordre: ModeParcours[] = courant === "libre" ? ["libre", "engage"] : ["engage", "libre"];
  for (const mode of ordre) {
    const p = lireParcours(mode);
    if (!p || p.termines === 0 || p.etapes[p.termines - 1] !== cle) continue;
    const devalider = mode === "engage" && parcoursTermine(p) && estEngage(p.filRougeId);
    if (devalider) devaliderJourFilRouge(p.filRougeId, p.date);
    enregistrer({ ...p, termines: p.termines - 1, dernierJeuTermine: undefined }, mode, false);
    if (devalider) pousserFilRouge("devaliderJour", { filRougeId: p.filRougeId, jour: p.date });
    prevenir();
    return;
  }
}

// Abandonner son Fil Rouge (témoin), ou annuler celui d'un Fil Rouge supprimé (filRougeId donné).
// Tout s'efface : engagement, parcours du jour, témoin, tâche du Quotidien, médaille. Les jours déjà validés
// ne sont pas touchés ; la journée n'étant pas validée, la série repartira de zéro.
export function annulerParcours(filRougeId?: string) {
  if (typeof window === "undefined") return;
  // Lecture brute : le Fil Rouge peut déjà être supprimé
  const p = lireBrut<ParcoursFilRouge>(CLE_PARCOURS);
  const e = lireBrut<EngagementFilRouge>(CLE_ENGAGEMENT);
  const viseParcours = !!p && (!filRougeId || p.filRougeId === filRougeId);
  const viseEngagement = !!e && (!filRougeId || e.filRougeId === filRougeId);
  if (!viseParcours && !viseEngagement) return;
  if (viseParcours) effacerParcours("engage");
  if (viseEngagement) ecrireEngagement(null);
  prevenir();
}

// Fil Rouge supprimé : son parcours libre du jour disparaît aussi
export function annulerParcoursLibre(filRougeId: string) {
  if (typeof window === "undefined") return;
  const p = lireBrut<ParcoursFilRouge>(CLE_PARCOURS_LIBRE);
  if (p?.filRougeId !== filRougeId) return;
  localStorage.removeItem(CLE_PARCOURS_LIBRE);
  prevenir();
}

function lireBrut<T>(cle: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(cle) || "null");
  } catch {
    return null;
  }
}

// --- ENGAGEMENT (7 jours) ---
// Il commence avec « Je m'engage » sur le Fil Rouge favori et dure 7 jours. Il s'arrête :
// - au bout des 7 jours (statut « termine » si le 7e jour est validé : la médaille est gagnée et archivée).
//   L'utilisatrice choisit alors de continuer sa série (7 nouveaux jours avec le même Fil Rouge, à partir du
//   lendemain du 7e jour) ou non (et choisit, si elle le veut, un autre Fil Rouge dans /fil_rouge) ;
// - à l'abandon depuis le témoin, ou à la suppression du Fil Rouge (annulerParcours) ;
// - dès qu'un jour passe sans Fil Rouge terminé : la série est rompue, tout s'efface.
export type EngagementFilRouge = {
  filRougeId: string;
  titre: string;
  objectif?: string;
  debut: string;
  renouvellement?: "oui" | "non"; // choix fait après le 7e jour validé
};
export type Medaille = { date: string; titre: string }; // 7e jour d'une série réussie
export type EtatEngagement = EngagementFilRouge & {
  fin: string; // 7e jour (médaille)
  jour: number; // jour de l'engagement aujourd'hui (1 à 7)
  statut: "actif" | "termine";
  finValidee: boolean; // 7e jour validé (médaille gagnée)
};

export function etatEngagement(): EtatEngagement | null {
  if (typeof window === "undefined") return null;
  const e = lireBrut<EngagementFilRouge>(CLE_ENGAGEMENT);
  if (!e) return null;
  const filRouge = getAllFilRouges().find((f) => f.id === e.filRougeId);
  const effacer = () => {
    ecrireEngagement(null);
    const p = lireBrut<ParcoursFilRouge>(CLE_PARCOURS);
    if (p?.filRougeId === e.filRougeId) effacerParcours("engage");
    return null;
  };
  if (!filRouge) return effacer();
  const aujourdhui = aujourdhuiTexte();
  const fin = jourPlusTexte(e.debut, JOURS_ENGAGEMENT - 1);
  const valides = new Set(filRouge.datesValides ?? []);
  // Un jour passé (avant aujourd'hui) sans Fil Rouge terminé : série rompue
  for (let jour = e.debut; jour < aujourdhui && jour <= fin; jour = jourPlusTexte(jour, 1)) {
    if (!valides.has(jour)) {
      const rupture: SerieRompue = { titre: e.titre, jour };
      localStorage.setItem(CLE_SERIE_ROMPUE, JSON.stringify(rupture));
      localStorage.removeItem(CLE_SERIE_ROMPUE_LUE); // nouvelle rupture : à annoncer
      pousserFilRouge("serieRompue", rupture); // en base : le message s'affiche aussi sur les autres appareils
      return effacer();
    }
  }
  const finValidee = valides.has(fin);
  if (finValidee) archiverMedaille({ date: fin, titre: e.titre });
  if (aujourdhui > fin) {
    // Série continuée : 7 nouveaux jours avec le même Fil Rouge, dès le lendemain du 7e jour
    if (e.renouvellement === "oui") {
      ecrireEngagement(nouvelEngagement(e, jourPlusTexte(fin, 1)));
      return etatEngagement();
    }
    return { ...e, fin, jour: JOURS_ENGAGEMENT, statut: "termine", finValidee };
  }
  let jour = 1;
  while (jourPlusTexte(e.debut, jour) <= aujourdhui) jour++;
  return { ...e, fin, jour, statut: "actif", finValidee };
}

const nouvelEngagement = (e: EngagementFilRouge, debut: string): EngagementFilRouge => ({
  filRougeId: e.filRougeId,
  titre: e.titre,
  objectif: e.objectif,
  debut,
});

// Série rompue à annoncer (null : rien à dire) ; « J'ai compris » l'oublie
export type SerieRompue = { titre: string; jour: string }; // jour : le premier jour manqué
export function lireSerieRompue(): SerieRompue | null {
  if (typeof window === "undefined") return null;
  return lireBrut<SerieRompue>(CLE_SERIE_ROMPUE);
}
export function oublierSerieRompue() {
  const lue = lireBrut<SerieRompue>(CLE_SERIE_ROMPUE);
  if (lue) localStorage.setItem(CLE_SERIE_ROMPUE_LUE, lue.jour);
  localStorage.removeItem(CLE_SERIE_ROMPUE);
  pousserFilRouge("serieRompueVue"); // lu : il ne s'affiche plus sur aucun appareil
}

// Médailles gagnées (7e jour de chaque série réussie) : elles restent dans l'agenda même après la série
export function lireMedailles(): Medaille[] {
  if (typeof window === "undefined") return [];
  return lireBrut<Medaille[]>(CLE_MEDAILLES) ?? [];
}

function archiverMedaille(m: Medaille) {
  const medailles = lireMedailles();
  if (medailles.some((x) => x.date === m.date)) return;
  localStorage.setItem(CLE_MEDAILLES, JSON.stringify([...medailles, m]));
  pousserFilRouge("medaille", { date: m.date }); // le serveur vérifie que les 7 jours sont validés
}

// Série de 7 jours réussie, pas encore de choix : on demande si elle continue
export const serieAChoisir = (e: EtatEngagement | null) => !!e && e.finValidee && !e.renouvellement;

// « Oui, je continue » : 7 nouveaux jours avec le même Fil Rouge. Choisi le 7e jour, la nouvelle série commence
// le lendemain (la tâche du Quotidien et la série continuent sans coupure) ; choisi plus tard, elle commence aujourd'hui.
// Renvoie le premier jour de la nouvelle série.
export function continuerSerie(): string | null {
  const e = lireBrut<EngagementFilRouge>(CLE_ENGAGEMENT);
  if (!e) return null;
  const lendemain = jourPlusTexte(jourPlusTexte(e.debut, JOURS_ENGAGEMENT - 1), 1);
  const aujourdhui = aujourdhuiTexte();
  if (aujourdhui >= lendemain) {
    ecrireEngagement(nouvelEngagement(e, aujourdhui));
  } else {
    ecrireEngagement({ ...e, renouvellement: "oui" });
  }
  prevenir();
  return aujourdhui >= lendemain ? aujourdhui : lendemain;
}

// « Non » : la série s'arrête après son 7e jour (médaille gardée). Un autre Fil Rouge pourra être lancé.
export function arreterSerie() {
  const e = lireBrut<EngagementFilRouge>(CLE_ENGAGEMENT);
  if (!e) return;
  ecrireEngagement({ ...e, renouvellement: "non" });
  prevenir();
}

// Ce Fil Rouge est-il celui de l'engagement en cours ?
export function filRougeEngage(id: string): boolean {
  const e = etatEngagement();
  return e?.statut === "actif" && e.filRougeId === id;
}

// Fil Rouge engagé, pendant l'engagement :
// - « supprimer » : bloqué (seul « Abandonner » dans le témoin arrête l'engagement) ;
// - « modifier » : un avertissement prévient que l'enregistrement d'une modification annule tout (engagement,
//   Fil Rouge du jour : la série repart de zéro). « Modifier quand même » appelle `suite` (ouvre la modification).
// Renvoie true si l'avertissement s'affiche (l'action est alors suspendue).
export function filRougeProtege(id: string, action: "supprimer" | "modifier", suite?: () => void): boolean {
  if (!filRougeEngage(id)) return false;
  const titre = etatEngagement()?.titre ?? "";
  window.dispatchEvent(new CustomEvent(EVENEMENT_FIL_ROUGE_PROTEGE, { detail: { titre, action, suite } }));
  return true;
}

// Étoile (favori) pendant un engagement : bloquée, pour ne pas changer de Fil Rouge en pleine série (la série suit
// le Fil Rouge engagé). Changer de favori n'efface pourtant rien : les jours validés sont gardés.
// Renvoie true si bloquée (l'avertissement s'affiche).
export function etoileBloquee(): boolean {
  const e = etatEngagement();
  if (e?.statut !== "actif") return false;
  window.dispatchEvent(new CustomEvent(EVENEMENT_ETOILE_BLOQUEE, { detail: e.titre }));
  return true;
}

// --- Base de données ---
// Copie du navigateur de l'engagement, des médailles et de la progression engagée (premier transfert en base)
export function lireDonneesFilRouge() {
  return {
    engagement: lireBrut<EngagementFilRouge>(CLE_ENGAGEMENT),
    medailles: lireMedailles(),
    parcours: lireBrut<ParcoursFilRouge>(CLE_PARCOURS),
  };
}

// Données venues de la base : elles remplacent la copie du navigateur (sans les renvoyer)
export function remplacerDonneesFilRouge(d: {
  engagement: EngagementFilRouge | null;
  medailles: Medaille[];
  parcours: ParcoursFilRouge | null;
  serieRompue?: SerieRompue | null;
}) {
  // Série rompue à annoncer (détectée sur cet appareil ou sur un autre), ou déjà lue
  // (déjà lue ici, mais la base ne le sait pas encore : elle ne revient pas)
  const lue = localStorage.getItem(CLE_SERIE_ROMPUE_LUE);
  if (d.serieRompue && d.serieRompue.jour !== lue) localStorage.setItem(CLE_SERIE_ROMPUE, JSON.stringify(d.serieRompue));
  else localStorage.removeItem(CLE_SERIE_ROMPUE);
  if (!d.serieRompue) localStorage.removeItem(CLE_SERIE_ROMPUE_LUE); // la base est à jour : plus besoin de s'en souvenir
  if (d.engagement) localStorage.setItem(CLE_ENGAGEMENT, JSON.stringify(d.engagement));
  else localStorage.removeItem(CLE_ENGAGEMENT);
  localStorage.setItem(CLE_MEDAILLES, JSON.stringify(d.medailles));
  if (d.parcours) localStorage.setItem(CLE_PARCOURS, JSON.stringify(d.parcours));
  else localStorage.removeItem(CLE_PARCOURS);
  // detail.synchro : données relues, pas un jeu qui vient d'être terminé (pas de félicitations)
  window.dispatchEvent(new CustomEvent(EVENEMENT_PARCOURS, { detail: { synchro: true } }));
}

// Copie du navigateur d'un autre compte : tout ce qui est propre au compte est oublié
export function oublierDonneesFilRouge() {
  [CLE_ENGAGEMENT, CLE_MEDAILLES, CLE_PARCOURS, CLE_PARCOURS_LIBRE, CLE_PARCOURS_COURANT, CLE_SERIE_ROMPUE, CLE_SERIE_ROMPUE_LUE].forEach((k) => localStorage.removeItem(k));
}
