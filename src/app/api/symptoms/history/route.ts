import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { aConsentiSante } from "@/lib/consentementSante";

/**
 * GET /api/symptoms/history
 * Toutes les synthèses quotidiennes (SymptomLog) de l'utilisatrice connectée, + son prénom et son nom.
 * Sert à /dashboard/suivi : regroupement par cycle, période « Par date » et rapport médecin.
 * Données de santé : uniquement celles de la session en cours, jamais d'un autre compte.
 */
export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get("sorea_session")?.value;

    if (!sessionId) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    }

    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { firstName: true, lastName: true } } },
    });

    if (!session || session.expiresAt < new Date()) {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }

    // Sans consentement aux données de santé : rien n'est lu
    if (!(await aConsentiSante(session.userId))) {
      return NextResponse.json({ user: session.user, logs: [], consentementRequis: true }, { status: 200 });
    }

    const logs = await prisma.symptomLog.findMany({
      where: { userId: session.userId },
      orderBy: { date: "asc" },
    });

    return NextResponse.json(
      {
        user: session.user,
        logs: logs.map((log) => ({
          id: log.id,
          // /api/symptoms enregistre minuit UTC du jour : le jour se relit sans dépendre du fuseau du serveur
          day: new Date(log.date).toISOString().slice(0, 10),
          flow: log.flow,
          mood: log.mood,
          physicalSymptoms: log.physicalSymptoms,
          note: log.note,
          updatedAt: log.updatedAt,
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Erreur symptoms/history GET:", error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
