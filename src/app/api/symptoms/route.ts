import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { aConsentiSante, refusSansConsentement } from "@/lib/consentementSante";

// Jour « AAAA-MM-JJ » → minuit UTC de ce jour : la date enregistrée ne dépend jamais du fuseau du serveur
// (à Paris comme chez un hébergeur en UTC, le 28 novembre reste le 28 novembre). null : jour invalide.
const jourEnDate = (valeur: unknown): Date | null =>
  typeof valeur === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valeur) ? new Date(`${valeur}T00:00:00.000Z`) : null;

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get("sorea_session")?.value;

    if (!sessionId) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    }

    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.expiresAt < new Date()) {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
    // Sans consentement aux données de santé : rien n'est lu
    if (!(await aConsentiSante(session.userId))) {
      return NextResponse.json({ log: null, consentementRequis: true }, { status: 200 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    
    if (!dateParam) {
      return NextResponse.json({ error: "Date requise" }, { status: 400 });
    }

    const date = jourEnDate(dateParam);
    if (!date) {
      return NextResponse.json({ error: "Date invalide" }, { status: 400 });
    }

    const log = await prisma.symptomLog.findUnique({
      where: {
        userId_date: {
          userId: session.userId,
          date: date,
        }
      }
    });

    return NextResponse.json({ log: log || null }, { status: 200 });
  } catch (error) {
    console.error("Erreur symptoms GET:", error);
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
    });

    if (!session || session.expiresAt < new Date()) {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
    if (!(await aConsentiSante(session.userId))) return refusSansConsentement();

    const body = await request.json();
    const { date: dateStr, flow, mood, physicalSymptoms } = body;
    // Ressenti libre : non envoyé = inchangé ; texte limité pour éviter un stockage abusif
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) || null : body.note === null ? null : undefined;

    if (!dateStr) {
      return NextResponse.json({ error: "Date requise" }, { status: 400 });
    }

    const date = jourEnDate(dateStr);
    if (!date) {
      return NextResponse.json({ error: "Date invalide" }, { status: 400 });
    }

    // Synthèse vidée (plus de flux, d'humeur, de symptôme ni de note) : la ligne est supprimée, comme un jour
    // vidé de l'onglet Paramètre (pas de ligne vide gardée en base)
    const champVide = (v: unknown) => v === null || v === undefined || (typeof v === "string" && !v.trim());
    // (note non envoyée : c'est la note déjà enregistrée qui compte)
    const noteFinale =
      note !== undefined
        ? note
        : (await prisma.symptomLog.findUnique({ where: { userId_date: { userId: session.userId, date } } }))?.note ?? null;
    if (champVide(flow) && champVide(mood) && champVide(physicalSymptoms) && champVide(noteFinale)) {
      await prisma.symptomLog.deleteMany({ where: { userId: session.userId, date } });
      return NextResponse.json({ log: null }, { status: 200 });
    }

    const log = await prisma.symptomLog.upsert({
      where: {
        userId_date: {
          userId: session.userId,
          date: date,
        }
      },
      update: {
        flow,
        mood,
        physicalSymptoms,
        ...(note !== undefined ? { note } : {}),
      },
      create: {
        userId: session.userId,
        date: date,
        flow,
        mood,
        physicalSymptoms,
        note: note ?? null,
      }
    });

    return NextResponse.json({ log }, { status: 200 });

  } catch (error) {
    console.error("Erreur symptoms PUT:", error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
