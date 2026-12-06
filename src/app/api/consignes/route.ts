import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";

/**
 * Consignes de jeu, retenues sur le compte (donc sur tous les appareils).
 * GET  : { masquees: string[], vues: { [jeu]: "AAAA-MM-JJ" } }
 *        masquees : jeux dont la consigne ne s'affiche plus (« Ne plus afficher ») ;
 *        vues : jour (date locale de l'utilisatrice) où chaque consigne a été affichée : une seule fois par jour.
 * POST : { jeu }              : la consigne de ce jeu ne s'affichera plus jamais pour ce compte ;
 *        { jeu, vue: "AAAA-MM-JJ" } : la consigne de ce jeu a été affichée ce jour-là.
 * Requêtes SQL directes (colonnes User.consignesMasquees et User.consignesVues) : elles marchent même si le client
 * Prisma n'a pas pu être régénéré pendant que le serveur tourne.
 */

const JEUX: readonly string[] = ["miroir", "ws", "ws_bienetre", "ws_nutrition", "ws_sport"];
const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}$/;

async function utilisatriceConnectee(): Promise<number | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.userId;
}

async function lireConsignes(userId: number): Promise<{ masquees: string[]; vues: Record<string, string> }> {
  const lignes = await prisma.$queryRaw<{ consignesMasquees: string; consignesVues: string }[]>`
    SELECT consignesMasquees, consignesVues FROM "User" WHERE id = ${userId}`;
  let masquees: string[] = [];
  const vues: Record<string, string> = {};
  try {
    const v = JSON.parse(lignes[0]?.consignesMasquees ?? "[]");
    if (Array.isArray(v)) masquees = v.filter((j): j is string => typeof j === "string" && JEUX.includes(j));
  } catch {}
  try {
    const v = JSON.parse(lignes[0]?.consignesVues ?? "{}");
    if (v && typeof v === "object") {
      for (const [jeu, jour] of Object.entries(v)) {
        if (JEUX.includes(jeu) && typeof jour === "string" && FORMAT_JOUR.test(jour)) vues[jeu] = jour;
      }
    }
  } catch {}
  return { masquees, vues };
}

export async function GET() {
  const userId = await utilisatriceConnectee();
  if (!userId) return NextResponse.json({ error: "Non connectée" }, { status: 401 });
  return NextResponse.json(await lireConsignes(userId));
}

export async function POST(request: Request) {
  const userId = await utilisatriceConnectee();
  if (!userId) return NextResponse.json({ error: "Non connectée" }, { status: 401 });
  let corps: { jeu?: unknown; vue?: unknown } | null;
  try {
    corps = await request.json();
  } catch {
    return NextResponse.json({ error: "Données illisibles" }, { status: 400 });
  }
  const jeu = corps?.jeu;
  const vue = corps?.vue;
  if (typeof jeu !== "string" || !JEUX.includes(jeu)) return NextResponse.json({ error: "Jeu inconnu" }, { status: 400 });
  const { masquees, vues } = await lireConsignes(userId);

  // Consigne affichée aujourd'hui : elle ne revient que le lendemain
  if (vue !== undefined) {
    if (typeof vue !== "string" || !FORMAT_JOUR.test(vue)) return NextResponse.json({ error: "Jour illisible" }, { status: 400 });
    await prisma.$executeRaw`UPDATE "User" SET consignesVues = ${JSON.stringify({ ...vues, [jeu]: vue })} WHERE id = ${userId}`;
    return NextResponse.json({ ok: true });
  }

  // « Ne plus afficher »
  if (!masquees.includes(jeu)) {
    await prisma.$executeRaw`UPDATE "User" SET consignesMasquees = ${JSON.stringify([...masquees, jeu])} WHERE id = ${userId}`;
  }
  return NextResponse.json({ ok: true });
}
