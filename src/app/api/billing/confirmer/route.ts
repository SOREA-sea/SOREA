import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import Stripe from "stripe";
import prisma from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  apiVersion: "2025-01-27.acacia" as any,
});

/**
 * Confirmation de l'abonnement au retour du paiement Stripe (page d'accueil ?abonnement=ok&session_id=...).
 * D'habitude, c'est le webhook Stripe qui enregistre l'abonnement ; mais il peut arriver en retard, ou jamais
 * (par exemple sur le site local, sans relais du webhook). On demande donc directement à Stripe l'état de CE
 * paiement : s'il appartient bien à l'utilisatrice connectée et qu'il est terminé, l'abonnement est enregistré
 * tout de suite et la fenêtre d'abonnement ne s'affiche plus.
 *
 * POST : { sessionId: "cs_..." } → { statut } (statut Stripe de l'abonnement : trialing, active…)
 */

const idDe = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionSorea = cookieStore.get("sorea_session")?.value;
    const session = sessionSorea ? await prisma.userSession.findUnique({ where: { id: sessionSorea } }) : null;
    if (!session || session.expiresAt <= new Date()) return NextResponse.json({ error: "Non connecté." }, { status: 401 });

    const body = await request.json().catch(() => null);
    const idPaiement = typeof body?.sessionId === "string" ? body.sessionId : "";
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(idPaiement)) return NextResponse.json({ error: "Paiement manquant." }, { status: 400 });

    let paiement: Stripe.Checkout.Session;
    try {
      paiement = await stripe.checkout.sessions.retrieve(idPaiement, { expand: ["subscription"] });
    } catch {
      return NextResponse.json({ error: "Paiement introuvable." }, { status: 404 });
    }
    // Uniquement un abonnement terminé, payé par la personne connectée
    if (paiement.mode !== "subscription" || paiement.status !== "complete") {
      return NextResponse.json({ error: "Paiement non terminé." }, { status: 409 });
    }
    if (paiement.metadata?.userId !== String(session.userId)) {
      return NextResponse.json({ error: "Paiement d'un autre compte." }, { status: 403 });
    }

    const abonnement = paiement.subscription as Stripe.Subscription | string | null;
    const statut = typeof abonnement === "object" && abonnement ? abonnement.status : null;
    await prisma.user.update({
      where: { id: session.userId },
      data: {
        stripeCustomerId: idDe(paiement.customer as string | { id: string } | null),
        stripeSubscriptionId: idDe(abonnement as string | { id: string } | null),
        ...(statut ? { subscriptionStatus: statut } : {}),
      },
    });
    return NextResponse.json({ statut }, { status: 200 });
  } catch (error) {
    console.error("Erreur confirmation abonnement :", error);
    return NextResponse.json({ error: "Erreur interne." }, { status: 500 });
  }
}
