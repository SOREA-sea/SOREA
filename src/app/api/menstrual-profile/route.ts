import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { aConsentiSante, refusSansConsentement } from "@/lib/consentementSante";
import {
  addDays,
  CYCLES_RECENTS,
  REGLES_MAX,
  clampCycleLength,
  clampPeriodLength,
  dureeCycleHabituelle,
  mediane,
  computeCycleInfo,
  dayDiff,
  entryPeriodLength,
  todayString,
} from "@/lib/cycleCalc";
import { historiqueRegles, infosCycleDuJour } from "@/lib/cycleServeur";

const toDay = (date: Date) => date.toISOString().slice(0, 10);

// Situation (modale « Vous êtes... ») : valeurs acceptées
const SITUATIONS = ["reglee", "enceinte", "menopausee", "autres", "projet", "perimenopause", "postpartum"];
// "AAAA-MM-JJ" -> minuit UTC ; "" ou null -> null ; autre chose -> undefined (champ ignoré)
const jourVersDate = (valeur: unknown): Date | null | undefined => {
  if (valeur === null || valeur === "") return null;
  if (typeof valeur === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valeur)) return new Date(`${valeur}T00:00:00.000Z`);
  return undefined;
};


// Dernier début de règles connu dans l'historique, même quand le suivi de cycle est désactivé
// (OFF, grossesse, ménopause...) : sert à pré-remplir les dates au lieu de les redemander
async function loadLastKnownPeriodStart(userId: number): Promise<string | null> {
  const row = await prisma.periodHistory.findFirst({
    where: { userId },
    orderBy: { startDate: "desc" },
    select: { startDate: true },
  });
  return row ? toDay(row.startDate) : null;
}

// Durée moyenne des règles sur les 6 dernières règles terminées (null s'il y en a moins de 2)
async function recomputeAveragePeriodLength(userId: number): Promise<number | null> {
  const rows = await prisma.periodHistory.findMany({
    where: { userId, endDate: { not: null } },
    orderBy: { startDate: "desc" },
    take: 12,
  });

  const seen = new Set<string>();
  const lengths: number[] = [];
  for (const row of rows) {
    const startDate = toDay(row.startDate);
    if (seen.has(startDate) || lengths.length >= 6) continue;
    seen.add(startDate);
    lengths.push(entryPeriodLength({ startDate, endDate: toDay(row.endDate) }, 5));
  }

  if (lengths.length < 2) return null;
  // Médiane, comme pour la durée du cycle : une période exceptionnelle ne fausse pas la durée habituelle
  return mediane(lengths);
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get("sorea_session")?.value;

    if (!sessionId) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    }

    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { timezone: true } } }
    });

    if (!session || session.expiresAt < new Date()) {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }

    // Sans consentement aux données de santé : le profil n'est pas lu (même réponse que sans profil)
    const consenti = await aConsentiSante(session.userId);
    const profile = consenti
      ? await prisma.menstrualProfile.findUnique({ where: { userId: session.userId } })
      : null;

    if (!profile) {
      // Si aucun profil n'existe, on retourne les infos par défaut
      const defaultInfo = computeCycleInfo(false, { cycleLength: 28, periodLength: 5 }, [], session.user.timezone);
      return NextResponse.json({
        profile: {
          isActive: false,
          cycleLength: 28,
          periodLength: 5,
          lastPeriodStartDate: null,
          discreetMode: null
        },
        cycleInfo: defaultInfo,
        ...(consenti ? {} : { consentementRequis: true })
      }, { status: 200 });
    }

    const history = await historiqueRegles(session.userId, profile.lastPeriodStartDate);
    // Phase du jour (roues, affirmations) : tient compte d'un retard de règles signalé
    const cycleInfo = await infosCycleDuJour(session.userId, profile, history, session.user.timezone);

    const lastKnownPeriodStart = await loadLastKnownPeriodStart(session.userId);
    return NextResponse.json({ profile, cycleInfo, history, lastKnownPeriodStart }, { status: 200 });
  } catch (error) {
    console.error("Erreur menstrual-profile GET:", error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get("sorea_session")?.value;

    if (!sessionId) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    }

    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { timezone: true } } }
    });

    if (!session || session.expiresAt < new Date()) {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
    if (!(await aConsentiSante(session.userId))) return refusSansConsentement();

    const body = await request.json();
    const { isActive, cycleLength: rawCycleLength, periodLength: rawPeriodLength, lastPeriodStartDate } = body;

    // Valeurs validées : entiers dans des bornes réalistes (cycle 20-90 jours, règles 1-10 jours)
    const cycleLength: number | undefined =
      rawCycleLength !== undefined ? clampCycleLength(rawCycleLength) : undefined;
    const periodLength: number | undefined =
      rawPeriodLength !== undefined ? clampPeriodLength(rawPeriodLength) : undefined;

    // Actions rapides du calendrier : « Mes règles sont finies » (ended) / « Mes règles continuent » (continues)
    if (body.periodAction === "ended" || body.periodAction === "continues") {
      const currentProfile = await prisma.menstrualProfile.findUnique({
        where: { userId: session.userId }
      });
      if (!currentProfile || !currentProfile.lastPeriodStartDate) {
        return NextResponse.json({ error: "Aucune date de début de règles enregistrée" }, { status: 400 });
      }

      const startStr = toDay(currentProfile.lastPeriodStartDate);
      const todayStr = todayString(session.user.timezone);
      // Jour concerné : aujourd'hui par défaut, ou un jour passé choisi dans le calendrier (correction après coup)
      let refDay = todayStr;
      if (body.day !== undefined) {
        if (typeof body.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.day) || dayDiff(body.day, todayStr) < 0) {
          return NextResponse.json({ error: "Jour invalide : choisis aujourd'hui ou un jour passé." }, { status: 400 });
        }
        refDay = body.day;
      }
      const daysSinceStart = dayDiff(startStr, refDay); // 0 = 1er jour des règles

      if (daysSinceStart < 0) {
        return NextResponse.json(
          { error: "Ce jour est avant le début de tes dernières règles." },
          { status: 400 }
        );
      }
      if (daysSinceStart > 14) {
        return NextResponse.json(
          { error: "Ces règles datent de trop longtemps : utilise « Mes règles ont commencé aujourd’hui »." },
          { status: 400 }
        );
      }

      let entry = await prisma.periodHistory.findFirst({
        where: { userId: session.userId, startDate: currentProfile.lastPeriodStartDate },
        orderBy: { id: "desc" },
      });
      if (!entry) {
        entry = await prisma.periodHistory.create({
          data: { userId: session.userId, startDate: currentProfile.lastPeriodStartDate },
        });
      }

      // Dernier jour de règles actuellement connu (0 = 1er jour)
      const knownEndOffset = entry.endDate
        ? dayDiff(startStr, toDay(entry.endDate))
        : clampPeriodLength(currentProfile.periodLength) - 1;

      // « Mes règles continuent » au-delà de 10 jours de règles : la durée suivie ne va pas plus loin
      // (avant, rien ne se passait et rien n'était dit)
      if (body.periodAction === "continues" && daysSinceStart > REGLES_MAX - 1) {
        // Ton bienveillant : on l'oriente vers sa synthèse à montrer à un médecin (lien vers la page Suivi,
        // qui met en évidence le « Rapport pour le médecin »)
        return NextResponse.json(
          {
            titre: "Prends soin de toi 💜",
            error: `Ton calendrier suit des règles jusqu'à ${REGLES_MAX} jours : les tiennes y sont déjà notées en entier. Comme elles durent plus longtemps que d'habitude, pense à en parler à un médecin : tu peux télécharger ta synthèse dans ton espace Suivi pour la lui montrer, elle l'aidera à mieux t'accompagner.`,
            lien: { texte: "télécharger ta synthèse", href: "/dashboard/suivi?pour=gynecologue" },
          },
          { status: 400 }
        );
      }

      let newEndOffset: number | null = null;
      if (body.periodAction === "ended") {
        // Elle n'avait plus ses règles ce jour-là : le dernier jour de règles est la veille (au moins le 1er jour)
        newEndOffset = Math.min(Math.max(daysSinceStart - 1, 0), REGLES_MAX - 1);
      } else if (daysSinceStart > knownEndOffset) {
        // Règles qui continuent au-delà de la durée prévue : on prolonge jusqu'à ce jour-là (10 jours maximum, voir plus haut)
        newEndOffset = daysSinceStart;
      }

      if (newEndOffset !== null) {
        await prisma.periodHistory.update({
          where: { id: entry.id },
          data: { endDate: new Date(`${addDays(startStr, newEndOffset)}T00:00:00.000Z`) },
        });
      }

      // La durée moyenne des règles se met à jour automatiquement à partir de 2 règles terminées
      const averagePeriodLength = await recomputeAveragePeriodLength(session.userId);
      const updatedProfile =
        averagePeriodLength !== null
          ? await prisma.menstrualProfile.update({
              where: { userId: session.userId },
              data: { periodLength: averagePeriodLength },
            })
          : currentProfile;

      const history = await historiqueRegles(session.userId, updatedProfile.lastPeriodStartDate);
      // Phase du jour (roues, affirmations) : tient compte d'un retard de règles signalé
      const cycleInfo = await infosCycleDuJour(session.userId, updatedProfile, history, session.user.timezone);
      const lastKnownPeriodStart = await loadLastKnownPeriodStart(session.userId);
      return NextResponse.json({ profile: updatedProfile, cycleInfo, history, lastKnownPeriodStart }, { status: 200 });
    }

    const data: any = {};
    if (isActive !== undefined) data.isActive = isActive;
    if (periodLength !== undefined) data.periodLength = periodLength;

    // Situation et ses dates : enregistrées en base, propres au compte (plus dans le navigateur)
    if (typeof body.situation === "string" && SITUATIONS.includes(body.situation)) data.situation = body.situation;
    const ddr = jourVersDate(body.pregnancyStartDate);
    if (ddr !== undefined) data.pregnancyStartDate = ddr;
    const accouchement = jourVersDate(body.deliveryDate);
    if (accouchement !== undefined) data.deliveryDate = accouchement;
    if (typeof body.breastfeeding === "boolean") data.breastfeeding = body.breastfeeding;
    // Retour en « Réglée » : les dates de grossesse et d'accouchement ne servent plus, elles sont effacées
    // (RGPD : ne garder que les données de santé utiles)
    if (data.situation === "reglee") {
      data.pregnancyStartDate = null;
      data.deliveryDate = null;
      data.breastfeeding = false;
    }
    // Mode discret (flocon), propre au compte
    if (typeof body.discreetMode === "boolean") data.discreetMode = body.discreetMode;

    if (lastPeriodStartDate !== undefined) {
      const newStartDate = lastPeriodStartDate ? new Date(lastPeriodStartDate) : null;
      data.lastPeriodStartDate = newStartDate;
      
      if (newStartDate) {
        const currentProfile = await prisma.menstrualProfile.findUnique({
          where: { userId: session.userId }
        });
        
        // Check if the date changed
        const isDifferentDate = !currentProfile?.lastPeriodStartDate || 
          currentProfile.lastPeriodStartDate.toISOString().split("T")[0] !== newStartDate.toISOString().split("T")[0];
          
        if (isDifferentDate) {
          // Correction d'une erreur de saisie : si la nouvelle date est à moins de 15 jours de la dernière
          // date de l'historique, on remplace cette entrée au lieu d'en ajouter une (évite de fausser la moyenne)
          const latestEntry = await prisma.periodHistory.findFirst({
            where: { userId: session.userId },
            orderBy: { startDate: 'desc' },
          });
          const isCorrection =
            !!latestEntry &&
            Math.abs(Math.round((newStartDate.getTime() - latestEntry.startDate.getTime()) / (1000 * 60 * 60 * 24))) < 15;

          if (isCorrection && latestEntry) {
            await prisma.periodHistory.updateMany({
              where: { userId: session.userId, startDate: latestEntry.startDate },
              data: { startDate: newStartDate, endDate: null },
            });
          } else {
            // Add to history
            await prisma.periodHistory.create({
              data: {
                userId: session.userId,
                startDate: newStartDate,
              }
            });
          }
          
          // Re-calculate cycle length based on history
          // (assez de débuts pour les 6 derniers cycles, doublons de saisie compris)
          const history = await prisma.periodHistory.findMany({
            where: { userId: session.userId },
            orderBy: { startDate: 'desc' },
            take: (CYCLES_RECENTS + 1) * 2,
          });
          
          // Si la personne vient de modifier elle-même la durée du cycle, son choix est prioritaire sur la moyenne
          const userChangedCycleLength = cycleLength !== undefined && currentProfile?.cycleLength !== cycleLength;
          if ((history.length < 2 || userChangedCycleLength) && cycleLength !== undefined) {
            data.cycleLength = cycleLength;
          } 
          // Sinon, durée habituelle calculée sur ses vrais cycles : médiane des 6 derniers cycles réels
          // (20 à 90 jours, la même règle que partout ailleurs : calendrier, page Suivi, périménopause)
          else if (history.length >= 2) {
            const habituelle = dureeCycleHabituelle(history.map((h) => toDay(h.startDate)));
            if (habituelle !== null) {
              data.cycleLength = habituelle;
            } else if (cycleLength !== undefined) {
              data.cycleLength = cycleLength;
            }
          }
        } else if (cycleLength !== undefined) {
          // Date hasn't changed, but maybe they are just updating cycle length via survey
          data.cycleLength = cycleLength;
        }
      } else if (cycleLength !== undefined) {
          data.cycleLength = cycleLength;
      }
    } else if (cycleLength !== undefined) {
      data.cycleLength = cycleLength;
    }

    const profile = await prisma.menstrualProfile.upsert({
      where: { userId: session.userId },
      update: data,
      create: {
        userId: session.userId,
        ...data,
        // Fallbacks if not provided on create
        isActive: data.isActive || false,
        cycleLength: data.cycleLength || 28,
        periodLength: data.periodLength || 5,
      }
    });

    const history = await historiqueRegles(session.userId, profile.lastPeriodStartDate);
    // Phase du jour (roues, affirmations) : tient compte d'un retard de règles signalé
    const cycleInfo = await infosCycleDuJour(session.userId, profile, history, session.user.timezone);

    const lastKnownPeriodStart = await loadLastKnownPeriodStart(session.userId);
    return NextResponse.json({ profile, cycleInfo, history, lastKnownPeriodStart }, { status: 200 });

  } catch (error) {
    console.error("Erreur menstrual-profile PUT:", error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
