import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { optionsCookieSession } from "@/lib/session";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionId = cookieStore.get("sorea_session")?.value;

    if (!sessionId) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401 }
      );
    }

    // Récupérer la session et vérifier l'expiration
    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            trialEndsAt: true,
            subscriptionStatus: true,
            birthDate: true, // anniversaire : gâteau et feu d'artifice ce jour-là dans le calendrier
            timezone: true, // fuseau enregistré : le client calcule « aujourd'hui » dessus (streak, calendrier, Todo-List)
          }
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      // Session invalide ou expirée, nettoyer la BDD et le cookie
      if (session) {
        await prisma.userSession.delete({ where: { id: sessionId } });
      }
      cookieStore.delete("sorea_session");
      return NextResponse.json(
        { error: "Session expirée" },
        { status: 401 }
      );
    }

    // Connexion sans date de fin : le cookie (limité à 400 jours par les navigateurs) est renouvelé à chaque visite
    cookieStore.set("sorea_session", sessionId, optionsCookieSession());

    return NextResponse.json({ user: session.user }, { status: 200 });

  } catch (error) {
    console.error("Erreur auth/me:", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur" },
      { status: 500 }
    );
  }
}