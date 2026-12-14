import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../middleware/auth";
import prisma from "@/lib/prisma";

type LigneConnexion = { at: string; timezone: string; userAgent: string | null };
type LigneJeu = { game: string; n: number | bigint; derniere: string };

// GET — Activité d'une utilisatrice (admin only) : historique des connexions (heure gardée en UTC,
// fuseau de l'utilisatrice fourni pour l'affichage local) et usage des jeux (compte + le plus utilisé).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getUserFromRequest();
    if (!admin) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    if (admin.role !== "admin") {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    const { id } = await params;
    const userId = parseInt(id, 10);
    if (Number.isNaN(userId)) {
      return NextResponse.json({ error: "ID invalide" }, { status: 400 });
    }

    const connexions = await prisma.$queryRaw<LigneConnexion[]>`
      SELECT "at" as at, "timezone" as timezone, "userAgent" as userAgent
      FROM "LoginEvent"
      WHERE "userId" = ${userId}
      ORDER BY "at" DESC
      LIMIT 100`;

    const jeuxBruts = await prisma.$queryRaw<LigneJeu[]>`
      SELECT "game" as game, COUNT(*) as n, MAX("at") as derniere
      FROM "GamePlay"
      WHERE "userId" = ${userId}
      GROUP BY "game"
      ORDER BY n DESC`;

    const jeux = jeuxBruts.map((j) => ({ game: j.game, n: Number(j.n), derniere: j.derniere }));
    const jeuLePlusUtilise = jeux.length ? jeux[0].game : null;

    return NextResponse.json({ connexions, jeux, jeuLePlusUtilise });
  } catch (error) {
    console.error("Erreur admin activity GET:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
