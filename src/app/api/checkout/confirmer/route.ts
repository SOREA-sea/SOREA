import { NextResponse } from "next/server";
import Stripe from "stripe";
import { enregistrerAchatProduit } from "@/lib/achatsJeux";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  apiVersion: "2025-01-27.acacia" as any,
});

/**
 * Retour du paiement d'une affirmation ou d'une pellicule (?success=true&session_id=...).
 * On demande à Stripe l'état de CE paiement : s'il est réglé, le produit est enregistré comme acheté, et la page
 * peut le ranger dans la galerie / l'album. Sinon, rien n'est enregistré.
 *
 * POST : { sessionId: "cs_..." } → { produitId } (200) ; 402 si le paiement n'est pas réglé.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const idPaiement = typeof body?.sessionId === "string" ? body.sessionId : "";
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(idPaiement)) return NextResponse.json({ error: "Paiement manquant." }, { status: 400 });

    let paiement: Stripe.Checkout.Session;
    try {
      paiement = await stripe.checkout.sessions.retrieve(idPaiement);
    } catch {
      return NextResponse.json({ error: "Paiement introuvable." }, { status: 404 });
    }
    const produitId = await enregistrerAchatProduit(paiement);
    if (!produitId) return NextResponse.json({ error: "Paiement non réglé." }, { status: 402 });
    return NextResponse.json({ produitId }, { status: 200 });
  } catch (error) {
    console.error("Erreur confirmation achat :", error);
    return NextResponse.json({ error: "Erreur interne." }, { status: 500 });
  }
}
