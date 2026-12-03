import { NextResponse } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { cookies } from "next/headers";
import { PRIX_REJOUER, PRODUITS_ROUES } from "@/lib/achatsJeux";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
  apiVersion: "2025-01-27.acacia" as any, // Utilise la version récente de l'API Stripe
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { id, type } = body;

    // Le prix (et le nom) viennent TOUJOURS de la base, jamais du navigateur : sinon n'importe qui pourrait
    // payer 0,01 € au lieu du prix fixé dans /dashboard/admin/products.
    // - affirmation / pellicule : le produit acheté (son id), avec le prix fixé par l'admin ;
    // - « Rejouer » d'un Wheel-Spinner : toujours 0,99 € (prix fixe, pas un produit de l'admin).
    const ROUES = PRODUITS_ROUES;
    let price: number;
    let title: string;
    let produitId: number | null = null;
    if (id && id !== "undefined" && id !== "null") {
      const produit = await prisma.gameProduct.findUnique({ where: { id: Number(id) } });
      if (!produit || !produit.isActive) {
        return NextResponse.json({ error: "Produit introuvable ou indisponible." }, { status: 404 });
      }
      price = produit.price;
      title = produit.title;
      produitId = produit.id;
    } else if (typeof type === "string" && ROUES[type]) {
      price = PRIX_REJOUER;
      title = `${ROUES[type]} - Rejouer`;
    } else {
      return NextResponse.json({ error: "Achat inconnu." }, { status: 400 });
    }
    if (!Number.isFinite(price) || price < 0.5) {
      // Stripe refuse les paiements de moins de 0,50 € ; un prix plus bas est forcément une erreur de saisie
      return NextResponse.json({ error: "Prix invalide pour ce produit." }, { status: 400 });
    }

    // Conversion du prix en centimes (ex: 0.99 € devient 99)
    const unitAmount = Math.round(price * 100);

    // Détermination de la page de redirection selon le type d'achat
    let redirectPath = "mirror/miroir";
    if (type === "visualisation") {
      redirectPath = "visualization/visualisation";
    } else if (type === "bien-etre") {
      redirectPath = "Wheel-Spinner/BienEtre";
    } else if (type === "nutrition") {
      redirectPath = "Wheel-Spinner/Nutrition";
    } else if (type === "sport") {
      redirectPath = "Wheel-Spinner/Sport";
    }

    // Compte connecté (s'il y en a un) : le paiement lui est rattaché. Pour « Rejouer » d'un Wheel-Spinner,
    // le serveur vérifiera au retour que CE paiement a bien été réglé, par CE compte, pour CETTE roue.
    const cookieStore = await cookies();
    const sessionSorea = cookieStore.get("sorea_session")?.value;
    const sessionUtilisatrice = sessionSorea ? await prisma.userSession.findUnique({ where: { id: sessionSorea } }) : null;
    const userId = sessionUtilisatrice && sessionUtilisatrice.expiresAt > new Date() ? sessionUtilisatrice.userId : null;

    // Création de la session de paiement Stripe Checkout unique
    const session = await stripe.checkout.sessions.create({
      metadata: {
        type: String(type || ""),
        ...(userId ? { userId: String(userId) } : {}),
        ...(produitId ? { productId: String(produitId) } : {}),
      },
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: title || "Article SOREA",
            },
            unit_amount: unitAmount,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/${redirectPath}?success=true&itemId=${id}&session_id={CHECKOUT_SESSION_ID}`, // référence du paiement, vérifiée au retour
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/${redirectPath}?canceled=true`,
    });

    // Rien n'est enregistré ici : la personne n'a pas encore payé. L'achat est enregistré seulement une fois le
    // paiement confirmé par Stripe (/api/checkout/confirmer au retour, ou webhook ; « Rejouer » : /api/wheel-spinner).

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    console.error("Erreur Stripe:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}