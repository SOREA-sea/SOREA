// Phase de chaque jour telle que l'affiche le calendrier menstruel, partagée avec la page Suivi de l'espace
// personnel (/dashboard/suivi) : les deux montrent toujours la même phase pour un même jour.
// Tient compte de la situation (pas de phase sans cycle), de la périménopause (cycles irréguliers : médiane des
// derniers cycles, prévision en fourchette) et d'un retard de règles signalé (« Mes règles sont en retard »).

import {
  dayDiff,
  addDays,
  getCyclePositionForDay,
  phaseForCycleDay,
  type CyclePhaseName,
  type PeriodEntry,
} from "./cycleCalc";

export type DonneesPhases = {
  situation: string; // reglee, enceinte, menopausee, autres, projet, perimenopause, postpartum
  isActive: boolean; // suivi des règles activé
  cycleLength: number;
  periodLength: number;
  lastPeriodStartDate: string | null; // « AAAA-MM-JJ… » (dernier début de règles du profil)
  refDate?: string | null; // date de référence renvoyée par le serveur (à défaut de date de début)
  history: PeriodEntry[]; // historique réel des règles
  joursRetard: string[]; // jours où « Mes règles sont en retard » a été validé
  aujourdhui: string; // « AAAA-MM-JJ » (heure locale)
};

const SANS_CYCLE = ["enceinte", "menopausee", "postpartum"];

// Retard en cours : « Mes règles sont en retard » validé après le début des dernières règles, sans nouveau début
// depuis. Les règles prévues ne comptent plus et les prévisions repartent de demain.
export function retardEnCours(d: DonneesPhases): { attendu: string; jours: number } | null {
  if ([...SANS_CYCLE, "perimenopause"].includes(d.situation)) return null;
  if (!d.isActive || !d.lastPeriodStartDate) return null;
  const debut = String(d.lastPeriodStartDate).slice(0, 10);
  const attendu = d.joursRetard.filter((j) => j > debut && j <= d.aujourdhui).sort().pop();
  if (!attendu) return null;
  return { attendu, jours: dayDiff(attendu, d.aujourdhui) + 1 };
}

// Historique avec un début fictif demain pendant un retard (le cycle s'allonge jusqu'aux vraies règles)
export function avecRetard(entries: PeriodEntry[], d: DonneesPhases): PeriodEntry[] {
  return retardEnCours(d) ? [...entries, { startDate: addDays(d.aujourdhui, 1), endDate: null }] : entries;
}

// Historique réel ; à défaut, la date de début connue (ou la date de référence du serveur)
function entreesConnues(d: DonneesPhases): PeriodEntry[] {
  if (d.history.length > 0) return d.history;
  const ref = d.lastPeriodStartDate || d.refDate;
  return ref ? [{ startDate: String(ref).slice(0, 10), endDate: null }] : [];
}

// Périménopause : durée = médiane des 6 derniers cycles réels, fourchette mini / maxi
export function donneesPerimenopause(d: DonneesPhases) {
  const base = entreesConnues(d).map((h) => h.startDate.slice(0, 10));
  if (base.length === 0) return null;

  const starts = [...base].sort();
  const longueurs: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    const ecart = dayDiff(starts[i - 1], starts[i]);
    if (ecart >= 15 && ecart <= 120) longueurs.push(ecart);
  }
  const recentes = longueurs.slice(-6);
  const triees = [...recentes].sort((a, b) => a - b);
  const mediane =
    triees.length > 0
      ? triees.length % 2
        ? triees[(triees.length - 1) / 2]
        : Math.round((triees[triees.length / 2 - 1] + triees[triees.length / 2]) / 2)
      : d.cycleLength || 28;

  return {
    dernierDebut: starts[starts.length - 1],
    mediane,
    mini: triees.length >= 2 ? triees[0] : Math.max(15, mediane - 7),
    maxi: triees.length >= 2 ? triees[triees.length - 1] : mediane + 7,
    nbCycles: recentes.length,
    periodLength: d.periodLength || 5,
  };
}

// Périménopause, un jour donné : undefined = jour passé (calcul habituel), null = aucune phase prévisible,
// sinon la phase et si elle est estimée
export function perimenopausePourJour(
  jour: string,
  d: DonneesPhases
): { phase: CyclePhaseName; estimated: boolean } | null | undefined {
  if (d.situation !== "perimenopause") return undefined;
  const p = donneesPerimenopause(d);
  if (!p) return undefined;

  const ecart = dayDiff(p.dernierDebut, jour);
  if (ecart < 0) return undefined;
  if (ecart < p.periodLength) return { phase: "Hiver", estimated: false };
  if (ecart >= p.mini && ecart <= p.maxi) return { phase: "Hiver", estimated: true };
  if (ecart < p.mini) return { phase: phaseForCycleDay(ecart + 1, Math.max(p.mediane, 20), p.periodLength), estimated: true };
  return null;
}

// Phase d'un jour (« AAAA-MM-JJ »), null si aucune (pas de cycle, ou aucune date de règles connue)
export function phasePourJour(jour: string, d: DonneesPhases): CyclePhaseName | null {
  if (SANS_CYCLE.includes(d.situation)) return null;
  if (d.situation === "perimenopause") {
    const peri = perimenopausePourJour(jour, d);
    if (peri !== undefined) return peri ? peri.phase : null;
  }
  const entries = entreesConnues(d);
  if (entries.length === 0) return null;
  const position = getCyclePositionForDay(
    jour,
    { cycleLength: d.cycleLength || 28, periodLength: d.periodLength || 5 },
    avecRetard(entries, d)
  );
  return position ? position.phase : null;
}
