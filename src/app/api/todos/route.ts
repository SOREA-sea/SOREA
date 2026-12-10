import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";

/**
 * Agenda Todo-List de l'utilisatrice connectée, enregistré en base : tâches de chaque jour et tâches du Quotidien.
 * Le navigateur en garde une copie (affichage immédiat) et envoie chaque changement ici, dans l'ordre.
 *
 * GET  : { importe, jours: { "AAAA-MM-JJ": [...] }, quotidien: [...] } (importe = false : rien encore en base).
 * POST : { compte, action, ... } — compte : identifiant du compte pour lequel l'envoi a été préparé ; un envoi
 *        préparé pour un autre compte (changement de compte sur le navigateur) est refusé (409) et abandonné.
 *   - "importer"  : premier transfert de l'agenda du navigateur (seulement si rien n'est encore en base) ;
 *   - "jour"      : tâches d'un jour (liste vide : le jour est supprimé) ;
 *   - "quotidien" : tâches du Quotidien.
 */

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const MAX_JOUR = 200_000; // caractères JSON pour les tâches d'un jour
const MAX_QUOTIDIEN = 500_000; // caractères JSON pour le Quotidien
const MAX_JOURS_IMPORT = 3_000;

async function utilisateurConnecte() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.userId;
}

const refus = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Liste de tâches valide (tableau d'objets), sérialisée ; null si invalide ou trop lourde
function listeJson(v: unknown, max: number): string | null {
  if (!Array.isArray(v) || !v.every((t) => !!t && typeof t === "object" && !Array.isArray(t))) return null;
  const json = JSON.stringify(v);
  return json.length <= max ? json : null;
}

const lire = (json: string): unknown[] => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

async function etatComplet(userId: number) {
  const [jours, quotidien] = await Promise.all([
    prisma.todoJour.findMany({ where: { userId }, orderBy: { jour: "asc" } }),
    prisma.todoQuotidien.findUnique({ where: { userId } }),
  ]);
  return {
    importe: !!quotidien,
    jours: Object.fromEntries(jours.map((j) => [j.jour, lire(j.taches)]).filter(([, t]) => (t as unknown[]).length > 0)),
    quotidien: quotidien ? lire(quotidien.taches) : [],
  };
}

export async function GET() {
  try {
    const userId = await utilisateurConnecte();
    if (!userId) return refus("Non authentifié", 401);
    return NextResponse.json(await etatComplet(userId), { status: 200 });
  } catch (error) {
    console.error("Erreur todos GET:", error);
    return refus("Erreur interne", 500);
  }
}

export async function POST(request: Request) {
  try {
    const userId = await utilisateurConnecte();
    if (!userId) return refus("Non authentifié", 401);

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") return refus("Action manquante");
    // Envoi préparé pour un autre compte (autre personne connectée sur ce navigateur) : jamais enregistré ici
    if (String(body.compte ?? "") !== String(userId)) return refus("Envoi d'un autre compte", 409);

    switch (body.action) {
      case "importer": {
        if (await prisma.todoQuotidien.findUnique({ where: { userId } })) return refus("Déjà en base", 409);
        const quotidien = listeJson(body.quotidien ?? [], MAX_QUOTIDIEN);
        const joursRecus = body.jours && typeof body.jours === "object" ? Object.entries(body.jours as Record<string, unknown>) : [];
        if (!quotidien || joursRecus.length > MAX_JOURS_IMPORT) return refus("Agenda invalide");
        const jours: { jour: string; taches: string }[] = [];
        for (const [jour, taches] of joursRecus) {
          const json = listeJson(taches, MAX_JOUR);
          if (JOUR.test(jour) && json && json !== "[]") jours.push({ jour, taches: json });
        }
        await prisma.$transaction([
          ...jours.map((j) => prisma.todoJour.create({ data: { userId, ...j } })),
          prisma.todoQuotidien.create({ data: { userId, taches: quotidien } }),
        ]);
        return NextResponse.json(await etatComplet(userId), { status: 200 });
      }

      case "jour": {
        const jour = typeof body.jour === "string" && JOUR.test(body.jour) ? body.jour : "";
        const taches = listeJson(body.taches, MAX_JOUR);
        if (!jour || !taches) return refus("Jour invalide");
        await prisma.$transaction([
          taches === "[]"
            ? prisma.todoJour.deleteMany({ where: { userId, jour } })
            : prisma.todoJour.upsert({
                where: { userId_jour: { userId, jour } },
                update: { taches },
                create: { userId, jour, taches },
              }),
          // L'agenda est désormais en base (même sans Quotidien) : plus de transfert depuis le navigateur
          prisma.todoQuotidien.upsert({ where: { userId }, update: {}, create: { userId, taches: "[]" } }),
        ]);
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      case "quotidien": {
        const taches = listeJson(body.taches, MAX_QUOTIDIEN);
        if (!taches) return refus("Quotidien invalide");
        await prisma.todoQuotidien.upsert({ where: { userId }, update: { taches }, create: { userId, taches } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      default:
        return refus("Action inconnue");
    }
  } catch (error) {
    console.error("Erreur todos POST:", error);
    return refus("Erreur interne", 500);
  }
}
