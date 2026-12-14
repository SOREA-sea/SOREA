import { NextResponse } from "next/server";
import { getUserFromRequest } from "../middleware/auth";
import prisma from "@/lib/prisma";

// Jeux suivis (action réelle). Volontairement exclus : respiration, carnet/journaling, mot à moi.
const JEUX_SUIVIS = new Set([
  "roue-nutrition",
  "roue-sport",
  "roue-bien-etre",
  "miroir",
  "fil-rouge",
  "visualisation",
]);

// POST — enregistre un usage de jeu pour l'utilisatrice connectée (une action réelle = une ligne).
export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const game = typeof body?.game === "string" ? body.game : "";
    if (!JEUX_SUIVIS.has(game)) {
      return NextResponse.json({ error: "Jeu inconnu" }, { status: 400 });
    }

    await prisma.$executeRaw`
      INSERT INTO "GamePlay" ("userId", "at", "game")
      VALUES (${user.id}, ${new Date().toISOString()}, ${game})`;

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erreur game-usage POST:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
