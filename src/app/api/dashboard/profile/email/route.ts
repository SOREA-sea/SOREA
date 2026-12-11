import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../../middleware/auth";
import { checkRateLimit } from "@/lib/rateLimiter";
import {
  annulerChangementEmail,
  envoyerLienChangementEmail,
  lireEmailEnAttente,
  origineDe,
} from "@/lib/verificationEmail";

/**
 * Nouvelle adresse e-mail en attente de confirmation (Mon compte)
 * POST : renvoie le lien à la nouvelle adresse (une fois par minute au plus)
 * DELETE : annule le changement, l'adresse actuelle reste celle du compte
 */
export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest();
    if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

    const nouvelle = await lireEmailEnAttente(user.id);
    if (!nouvelle) return NextResponse.json({ error: "Aucun changement d'adresse en attente." }, { status: 400 });

    if (
      !checkRateLimit(`changement-email-minute:${user.id}`, 1, 60_000).allowed ||
      !checkRateLimit(`changement-email-heure:${user.id}`, 5, 60 * 60_000).allowed
    ) {
      return NextResponse.json(
        { error: "Un e-mail de confirmation vient déjà de partir. Attends une minute avant d'en redemander un." },
        { status: 429 }
      );
    }

    await envoyerLienChangementEmail(user, nouvelle, origineDe(request), false);
    return NextResponse.json({ message: "Nouveau lien envoyé", emailEnAttente: nouvelle });
  } catch (error) {
    console.error("Erreur renvoi du changement d'adresse:", error);
    return NextResponse.json({ error: "Impossible d'envoyer l'e-mail pour le moment. Réessaie plus tard." }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const user = await getUserFromRequest();
    if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    await annulerChangementEmail(user.id);
    return NextResponse.json({ message: "Changement d'adresse annulé", emailEnAttente: null });
  } catch (error) {
    console.error("Erreur annulation du changement d'adresse:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
