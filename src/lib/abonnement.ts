import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { abonnementBloque, type ZoneAbonnement } from "@/lib/regleAbonnement";

type Resultat =
  | { erreur: NextResponse; user?: undefined }
  | { erreur?: undefined; user: NonNullable<Awaited<ReturnType<typeof chercherUtilisateur>>> };

async function chercherUtilisateur() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({
    where: { id: sessionId },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date()) return null;
  return session.user;
}

// À appeler en début de route : refuse l'accès si l'abonnement est requis pour ce rôle et cette zone
// (voir la règle dans regleAbonnement.ts)
export async function exigerAbonnement(zone: ZoneAbonnement = "jeux"): Promise<Resultat> {
  const user = await chercherUtilisateur();
  if (!user) {
    return { erreur: NextResponse.json({ error: "Non connecté" }, { status: 401 }) };
  }
  if (abonnementBloque(user, zone)) {
    return {
      erreur: NextResponse.json({ error: "Abonnement requis", code: "ABONNEMENT_REQUIS" }, { status: 402 }),
    };
  }
  return { user };
}

// À appeler dans un layout.tsx : renvoie vers /dashboard/dossierperso, où la frame d'abonnement s'ouvre,
// si l'abonnement est requis pour ce rôle et cette zone.
// Les visiteurs non connectés ne sont pas concernés (la page gère elle-même sa connexion).
export async function exigerAbonnementPage(zone: ZoneAbonnement) {
  const user = await chercherUtilisateur();
  if (!user) return;
  if (abonnementBloque(user, zone)) redirect("/dashboard/dossierperso?abonnement=requis");
}
