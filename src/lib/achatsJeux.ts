import type Stripe from "stripe";
import prisma from "@/lib/prisma";

// Achats des jeux (affirmations, pellicules, « Rejouer » d'un Wheel-Spinner), enregistrés dans GameProduct
// UNIQUEMENT une fois le paiement confirmé par Stripe (jamais à l'ouverture de la page de paiement : une
// personne qui abandonne le paiement ne doit pas apparaître comme acheteuse, ni compter dans les revenus).

// « Rejouer » d'une roue : prix fixe, toujours 0,99 €
export const PRIX_REJOUER = 0.99;

// Nom du produit « Rejouer » de chaque roue (type d'achat de /api/checkout)
export const PRODUITS_ROUES: Record<string, string> = {
  "bien-etre": "Wheel-Spinner Bien-être",
  nutrition: "Wheel-Spinner Nutrition",
  sport: "Wheel-Spinner Sport",
};

// Affirmation ou pellicule payée : le produit est marqué « acheté » (avec l'acheteuse si elle était connectée).
// Sans effet si le paiement n'est pas réglé. Peut être appelé plusieurs fois (retour sur la page + webhook).
// Renvoie l'id du produit acheté, ou null.
export async function enregistrerAchatProduit(paiement: Stripe.Checkout.Session): Promise<number | null> {
  if (paiement.mode !== "payment" || paiement.payment_status !== "paid") return null;
  const produitId = Number(paiement.metadata?.productId);
  if (!Number.isInteger(produitId) || produitId <= 0) return null;
  const userId = Number(paiement.metadata?.userId);
  const acheteuse =
    Number.isInteger(userId) && userId > 0
      ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, firstName: true, lastName: true } })
      : null;
  const maj = await prisma.gameProduct.updateMany({
    where: { id: produitId },
    data: {
      isPurchased: true,
      ...(acheteuse ? { buyerId: acheteuse.id, buyerFirstName: acheteuse.firstName, buyerLastName: acheteuse.lastName } : {}),
    },
  });
  return maj.count > 0 ? produitId : null;
}

// « Rejouer » payé (paiement déjà vérifié, et compté une seule fois par /api/wheel-spinner) : une ligne d'achat
// « Wheel-Spinner … » est ajoutée, au prix réellement payé
export async function enregistrerAchatRoue(type: string, paiement: Stripe.Checkout.Session) {
  const titre = PRODUITS_ROUES[type];
  if (!titre) return;
  await prisma.gameProduct
    .create({
      data: {
        title: titre,
        text: `Paiement pour rejouer à la roue ${titre.replace("Wheel-Spinner ", "")}`,
        price: (paiement.amount_total ?? 0) / 100,
        type,
        isActive: true,
        isPurchased: true,
      },
    })
    .catch((e) => console.error("Erreur enregistrement achat Wheel-Spinner :", e));
}
