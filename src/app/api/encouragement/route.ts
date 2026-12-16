import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";

/**
 * Citation du jour (DailyEncouragement) : renvoie le nombre de jours écoulés depuis le 1er janvier,
 * calculé au fuseau enregistré du compte connecté (comme le Wheel-Spinner et le Fil Rouge), pour que
 * la citation change au minuit de SON fuseau, pas à celui de l'appareil. Non connectée : Europe/Paris.
 * Le navigateur applique « jours % nombre de citations » : la liste des citations reste côté composant.
 */

function joursDepuisDebutAnnee(fuseau: string): number {
  let jour: string;
  try {
    jour = new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
  const [a, m, d] = jour.split("-").map(Number);
  const debut = Date.UTC(a, 0, 1);
  const courant = Date.UTC(a, m - 1, d);
  return Math.floor((courant - debut) / 86400000);
}

async function fuseauDuCompte(): Promise<string> {
  try {
    const sessionId = (await cookies()).get("sorea_session")?.value;
    if (!sessionId) return "Europe/Paris";
    const session = await prisma.userSession.findUnique({ where: { id: sessionId }, select: { userId: true, expiresAt: true } });
    if (!session || session.expiresAt < new Date()) return "Europe/Paris";
    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { timezone: true } });
    return user?.timezone || "Europe/Paris";
  } catch {
    return "Europe/Paris";
  }
}

export async function GET() {
  const fuseau = await fuseauDuCompte();
  return NextResponse.json({ jours: joursDepuisDebutAnnee(fuseau) }, { status: 200 });
}
