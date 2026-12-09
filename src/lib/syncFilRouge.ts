// Synchronisation du Fil Rouge avec la base, au chargement d'une page (et au retour sur l'onglet) :
// - visiteuse (pas de compte) : rien ne change, tout reste dans le navigateur ;
// - connectée, des données en base : les changements en attente (faits hors connexion) partent d'abord,
//   puis la base remplace la copie du navigateur (on retrouve tout sur n'importe quel appareil, et deux
//   comptes sur le même navigateur ne se mélangent plus) ;
// - connectée, rien en base (première fois) : les données de ce navigateur y sont transférées une fois,
//   pour ne perdre ni ses Fils Rouges, ni sa série, ni ses médailles. Si elles appartiennent à un autre
//   compte (connu de ce navigateur), on repart des Fils Rouges par défaut.

import { definirSynchronisee, fileVide } from "./filRougeServeur";
import { FilRougeItem, lireFilRouges, oublierFilRouges, remplacerFilRouges } from "./favorites-store";
import {
  EngagementFilRouge,
  Medaille,
  ParcoursFilRouge,
  SerieRompue,
  lireDonneesFilRouge,
  oublierDonneesFilRouge,
  remplacerDonneesFilRouge,
} from "./parcoursFilRouge";

const CLE_COMPTE = "sorea_fil_rouge_compte"; // compte dont ce navigateur garde la copie

type EtatServeur = {
  userId: number;
  vide: boolean;
  filsRouges: FilRougeItem[];
  engagement: EngagementFilRouge | null;
  medailles: Medaille[];
  parcours: ParcoursFilRouge | null;
  serieRompue?: SerieRompue | null;
};

let enCours: Promise<void> | null = null;

export function synchroniserFilRouge(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!enCours) enCours = synchroniser().finally(() => (enCours = null));
  return enCours;
}

async function lireServeur(): Promise<EtatServeur | "visiteuse" | null> {
  try {
    const r = await fetch("/api/fil-rouge", { credentials: "include", cache: "no-store" });
    if (r.status === 401) return "visiteuse";
    return r.ok ? ((await r.json()) as EtatServeur) : null;
  } catch {
    return null;
  }
}

function appliquer(etat: EtatServeur) {
  remplacerFilRouges(etat.filsRouges);
  remplacerDonneesFilRouge({
    engagement: etat.engagement,
    medailles: etat.medailles,
    parcours: etat.parcours,
    serieRompue: etat.serieRompue ?? null,
  });
}

async function synchroniser() {
  // Compte déjà connu de ce navigateur : ses changements en attente peuvent partir, et ceux faits
  // hors connexion s'ajoutent à la liste d'attente (ils partiront au retour d'internet)
  const connu = localStorage.getItem(CLE_COMPTE);
  if (connu) definirSynchronisee(connu);
  // Les changements en attente partent AVANT de relire la base (sinon elle écraserait ce qui n'est pas encore parti)
  let toutEnvoye = await fileVide();
  const etat = await lireServeur();
  if (etat === "visiteuse") {
    definirSynchronisee(null);
    return;
  }
  if (!etat) return; // hors connexion : on garde la copie du navigateur, la liste d'attente patiente
  const compte = String(etat.userId);
  if (compte !== connu) {
    // Autre compte que celui de ce navigateur : ses changements en attente ne partent pas vers ce compte-ci
    definirSynchronisee(compte);
    toutEnvoye = true;
  }
  // Des changements n'ont pas pu partir : la copie du navigateur reste la plus récente, on ne l'écrase pas
  if (!toutEnvoye) return;

  if (etat.vide) {
    // Copie d'un autre compte : on ne la transfère pas
    const ancien = localStorage.getItem(CLE_COMPTE);
    if (ancien && ancien !== compte) {
      oublierFilRouges();
      oublierDonneesFilRouge();
    }
    const { engagement, medailles, parcours } = lireDonneesFilRouge();
    try {
      const r = await fetch("/api/fil-rouge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "importer", filsRouges: lireFilRouges(), engagement, medailles, parcours }),
      });
      if (r.ok) appliquer((await r.json()) as EtatServeur);
      else if (r.status === 409) {
        // Déjà transféré (autre onglet) : on relit la base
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
  definirSynchronisee(compte);
}
