import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimiter";
import { envoyerLienVerification, origineDe } from "@/lib/verificationEmail";

/**
 * POST /api/auth/verifier-email/renvoyer : { email }
 * Renvoie le lien de confirmation. La réponse est toujours la même, que le compte existe ou non :
 * on ne révèle pas quelles adresses sont inscrites.
 */
const REPONSE = {
  message: "Si cette adresse attend encore sa confirmation, un nouvel e-mail vient de partir. Pense à regarder dans tes courriers indésirables.",
};

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!checkRateLimit(`renvoyer-verif-ip:${ip}`, 10, 15 * 60_000).allowed) {
      return NextResponse.json({ error: "Trop de demandes. Réessaie dans quelques minutes." }, { status: 429 });
    }

    const body = await request.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
    }

    // Un e-mail par minute et 5 par heure au plus pour une même adresse
    if (!checkRateLimit(`renvoyer-verif-minute:${email}`, 1, 60_000).allowed) {
      return NextResponse.json({ error: "Un e-mail vient déjà de partir. Attends une minute avant d'en redemander un." }, { status: 429 });
    }
    if (!checkRateLimit(`renvoyer-verif-heure:${email}`, 5, 60 * 60_000).allowed) {
      return NextResponse.json(REPONSE);
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, firstName: true, isActive: true, emailVerified: true },
    });
    if (user && user.isActive && !user.emailVerified) {
      await envoyerLienVerification(user, origineDe(request));
    }
    return NextResponse.json(REPONSE);
  } catch (error) {
    console.error("Erreur renvoi de la vérification:", error);
    return NextResponse.json({ error: "Impossible d'envoyer l'e-mail pour le moment. Réessaie plus tard." }, { status: 500 });
  }
}
