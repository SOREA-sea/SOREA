import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { enregistrerConnexion } from "@/lib/historiqueConnexion";
import { checkRateLimit } from "@/lib/rateLimiter";
import { userAgentDe } from "@/lib/appareil";
import { echeanceSession, optionsCookieSession } from "@/lib/session";
import { empreinteJeton, lireEmailEnAttente } from "@/lib/verificationEmail";

/**
 * POST /api/auth/verifier-email : { token }
 * Lien de confirmation reçu par e-mail, le lien ne sert qu'une fois :
 * - après l'inscription : l'adresse est vérifiée et l'utilisatrice est connectée ;
 * - après un changement d'adresse (Mon compte) : la nouvelle adresse remplace l'ancienne (pas de nouvelle connexion).
 */
export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!checkRateLimit(`verifier-email-ip:${ip}`, 10, 15 * 60_000).allowed) {
      return NextResponse.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429 });
    }

    const body = await request.json().catch(() => ({}));
    const token = typeof body.token === "string" ? body.token : "";
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return NextResponse.json({ error: "Ce lien n'est pas valide." }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { emailVerificationToken: empreinteJeton(token), emailVerificationExpiry: { gt: new Date() } },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Ce lien a expiré ou a déjà servi. Connecte-toi pour en recevoir un nouveau." },
        { status: 400 }
      );
    }

    // Changement d'adresse demandé dans Mon compte
    const nouvelle = await lireEmailEnAttente(user.id);
    if (nouvelle) {
      const prise = await prisma.user.findFirst({ where: { email: nouvelle, id: { not: user.id } }, select: { id: true } });
      if (prise) {
        await prisma.$executeRaw`
          UPDATE "User" SET "emailEnAttente" = NULL, "emailVerificationToken" = NULL, "emailVerificationExpiry" = NULL
          WHERE id = ${user.id}`;
        return NextResponse.json(
          { error: "Cette adresse est déjà utilisée par un autre compte. Ton adresse actuelle reste inchangée." },
          { status: 409 }
        );
      }
      await prisma.$executeRaw`
        UPDATE "User" SET "email" = ${nouvelle}, "emailVerified" = true, "emailEnAttente" = NULL,
          "emailVerificationToken" = NULL, "emailVerificationExpiry" = NULL
        WHERE id = ${user.id}`;
      return NextResponse.json({ verifie: true, changement: true, email: nouvelle });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationToken: null, emailVerificationExpiry: null },
    });

    // Adresse confirmée : connexion directe
    const session = await prisma.userSession.create({
      data: { userId: user.id, expiresAt: echeanceSession(), userAgent: userAgentDe(request) },
    });

    // Historique de connexion (admin)
    await enregistrerConnexion(user.id, request);

    const cookieStore = await cookies();
    cookieStore.set("sorea_session", session.id, optionsCookieSession());

    return NextResponse.json({ verifie: true });
  } catch (error) {
    console.error("Erreur vérification de l'e-mail:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
