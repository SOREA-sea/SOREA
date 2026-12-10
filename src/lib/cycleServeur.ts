// Côté serveur : historique des règles et informations du cycle du jour (jour du cycle, prochaines règles, phase).
// La phase du jour (roues, Miroir, affirmation du jour) est calculée exactement comme dans le calendrier et la page
// Suivi (src/lib/phasesCalendrier.ts) : situation, périménopause et retard de règles signalé compris.

import prisma from "@/lib/prisma";
import { computeCycleInfo, todayString, type PeriodEntry } from "@/lib/cycleCalc";
import { historiqueAvecRetard } from "@/lib/retardRegles";
import { phasePourJour } from "@/lib/phasesCalendrier";

const toDay = (date: Date) => date.toISOString().slice(0, 10);

// Historique des règles, au format jour « AAAA-MM-JJ », du plus ancien au plus récent
export async function historiqueRegles(userId: number, lastPeriodStartDate: Date | null): Promise<PeriodEntry[]> {
  // Date inconnue (« Je ne sais pas ») : pas d'historique, le calcul part d'une valeur par défaut
  if (!lastPeriodStartDate) return [];
  const lastStr = toDay(lastPeriodStartDate);

  const rows = await prisma.periodHistory.findMany({
    where: { userId },
    orderBy: { startDate: "desc" },
    take: 24,
  });

  // Une seule entrée par date de début (on garde celle qui a une date de fin)
  const byStart = new Map<string, PeriodEntry>();
  for (const row of rows) {
    const startDate = toDay(row.startDate);
    const endDate = row.endDate ? toDay(row.endDate) : null;
    const existing = byStart.get(startDate);
    if (!existing || (!existing.endDate && endDate)) byStart.set(startDate, { startDate, endDate });
  }

  // Le dernier début de règles du profil doit toujours exister (comptes anciens ou historique vidé)
  if (!byStart.has(lastStr)) byStart.set(lastStr, { startDate: lastStr, endDate: null });

  return Array.from(byStart.values())
    .filter((e) => e.startDate <= lastStr)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

type ProfilCycle = {
  isActive: boolean;
  cycleLength: number;
  periodLength: number;
  lastPeriodStartDate: Date | null;
  situation?: string | null;
};

// Infos du cycle du jour. Jour du cycle et prochaines règles : calcul habituel (retard signalé compris) ;
// phase : même calcul que le calendrier (la périménopause y suit la médiane de ses cycles irréguliers).
export async function infosCycleDuJour(userId: number, profile: ProfilCycle, history: PeriodEntry[], timezone: string) {
  const aujourdhui = todayString(timezone);
  const info = computeCycleInfo(
    profile.isActive,
    { cycleLength: profile.cycleLength, periodLength: profile.periodLength },
    await historiqueAvecRetard(userId, profile, history, aujourdhui),
    timezone
  );
  if (!profile.isActive) return info;

  const retards = await prisma.cycleDay.findMany({ where: { userId, late: true }, select: { day: true } });
  const phase = phasePourJour(aujourdhui, {
    situation: profile.situation || "reglee",
    isActive: profile.isActive,
    cycleLength: profile.cycleLength,
    periodLength: profile.periodLength,
    lastPeriodStartDate: profile.lastPeriodStartDate ? toDay(profile.lastPeriodStartDate) : null,
    history,
    joursRetard: retards.map((r) => r.day),
    aujourdhui,
  });
  // Aucune phase prévisible (ex. périménopause au-delà de la fourchette) : on garde la phase habituelle
  return phase ? { ...info, phase } : info;
}
