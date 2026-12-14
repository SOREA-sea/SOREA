import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { lireReglages, type ReglagesJeux } from "@/lib/reglagesJeux";
import prisma from "@/lib/prisma";

/**
 * Fil Rouge de l'utilisatrice connectée, enregistré en base : ses Fils Rouges, leurs jours validés (la série),
 * son engagement de 7 jours, ses médailles et la progression du jour de son Fil Rouge engagé.
 * Le navigateur en garde une copie (affichage immédiat) et envoie chaque changement ici.
 *
 * GET  : tout l'état ({ vide: true } si rien n'est encore en base).
 * POST : { action, ... } :
 *   - "importer"    : premier transfert des données du navigateur (seulement si rien n'est en base) ;
 *   - "filsRouges"  : liste des Fils Rouges (titre, objectif, jeux, favori, ordre) ;
 *   - "engagement"  : engagement en cours (ou null : terminé, abandonné, rompu) ;
 *   - "parcours"    : progression du jour du Fil Rouge engagé (ou null) ;
 *   - "validerJour" : jour validé, accepté seulement si tous les jeux du Fil Rouge engagé sont faits ce jour-là ;
 *   - "devaliderJour" : jour du jour retiré de la série (un jeu ne compte plus : tâche du Wheel-Spinner décochée) ;
 *   - "medaille"    : médaille, acceptée seulement si les 7 jours de l'engagement sont validés ;
 *   - "serieRompue" : série rompue à annoncer (titre du Fil Rouge, premier jour manqué), sur tous les appareils ;
 *   - "serieRompueVue" : message de série rompue lu (« J'ai compris ») : il ne s'affiche plus nulle part.
 */

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const CLE = /^[\w-]{1,80}$/;
const MAX_FILS_ROUGES = 100;
const MAX_ETAPES = 20;

async function utilisateurConnecte() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.userId;
}

// --- Dates (AAAA-MM-JJ, au fuseau de l'utilisatrice) ---
function aujourdhuiPour(fuseau: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
}
const jourPlus = (jour: string, n: number) => {
  const [a, m, j] = jour.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j + n));
  return d.toISOString().slice(0, 10);
};
// Jour proche d'aujourd'hui (une journée d'écart permise : minuit, fuseau du téléphone…)
const procheDe = (jour: string, aujourdhui: string, avant = 1, apres = 1) =>
  jour >= jourPlus(aujourdhui, -avant) && jour <= jourPlus(aujourdhui, apres);

// --- Lecture et contrôle des données reçues ---
const texte = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const texteOuNull = (v: unknown, max: number) => texte(v, max) || null;
const etapesValides = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length <= MAX_ETAPES && v.every((e) => typeof e === "string" && CLE.test(e)) ? (v as string[]) : null;

// reglages : point de départ de chaque jeu (null : pas envoyé, les réglages de départ de SOREA s'appliquent)
type FilRougeRecu = { cle: string; titre: string; objectif: string | null; etapes: string[]; favori: boolean; reglages: ReglagesJeux | null };
function lireFilsRouges(v: unknown): FilRougeRecu[] | null {
  if (!Array.isArray(v) || v.length > MAX_FILS_ROUGES) return null;
  const liste: FilRougeRecu[] = [];
  for (const f of v) {
    if (!f || typeof f !== "object") return null;
    const o = f as Record<string, unknown>;
    const cle = typeof o.id === "string" && CLE.test(o.id) ? o.id : null;
    const etapes = etapesValides(o.steps);
    if (!cle || !etapes) return null;
    liste.push({ cle, titre: texte(o.title, 120), objectif: texteOuNull(o.objectif, 300), etapes, favori: o.favori === true, reglages: lireReglages(o.reglages, etapes) });
  }
  // Un seul favori (le premier marqué), et des clés uniques
  let favoriVu = false;
  const cles = new Set<string>();
  return liste
    .filter((f) => (cles.has(f.cle) ? false : (cles.add(f.cle), true)))
    .map((f) => {
      const favori = f.favori && !favoriVu;
      if (favori) favoriVu = true;
      return { ...f, favori };
    });
}

type EngagementRecu = { filRougeCle: string; titre: string; objectif: string | null; debut: string; renouvellement: string | null };
function lireEngagement(v: unknown): EngagementRecu | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const filRougeCle = typeof o.filRougeId === "string" && CLE.test(o.filRougeId) ? o.filRougeId : null;
  const debut = typeof o.debut === "string" && JOUR.test(o.debut) ? o.debut : null;
  if (!filRougeCle || !debut) return null;
  const renouvellement = o.renouvellement === "oui" || o.renouvellement === "non" ? o.renouvellement : null;
  return { filRougeCle, titre: texte(o.titre, 120) || "Sans titre", objectif: texteOuNull(o.objectif, 300), debut, renouvellement };
}

type ParcoursRecu = { filRougeCle: string; titre: string; date: string; etapes: string[]; termines: number; dernierJeuTermine: string | null };
function lireParcours(v: unknown): ParcoursRecu | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const filRougeCle = typeof o.filRougeId === "string" && CLE.test(o.filRougeId) ? o.filRougeId : null;
  const date = typeof o.date === "string" && JOUR.test(o.date) ? o.date : null;
  const etapes = etapesValides(o.etapes);
  const termines = typeof o.termines === "number" && Number.isInteger(o.termines) ? o.termines : -1;
  if (!filRougeCle || !date || !etapes || termines < 0 || termines > etapes.length) return null;
  const dernier = typeof o.dernierJeuTermine === "string" && CLE.test(o.dernierJeuTermine) ? o.dernierJeuTermine : null;
  return { filRougeCle, titre: texte(o.titre, 120) || "Sans titre", date, etapes, termines, dernierJeuTermine: dernier };
}

// --- État complet, au format du navigateur ---
async function etatComplet(userId: number) {
  // Réglages des jeux : colonne récente, lue en SQL (pas besoin de régénérer le client Prisma)
  const lignesReglages = await prisma.$queryRaw<{ cle: string; reglages: string | null }[]>`
    SELECT "cle", "reglages" FROM "FilRouge" WHERE "userId" = ${userId}`;
  const reglagesParCle = new Map(lignesReglages.map((l) => [l.cle, l.reglages]));
  const reglagesEnBase = (cle: string, etapes: string[]): ReglagesJeux | undefined => {
    const texteReglages = reglagesParCle.get(cle);
    if (!texteReglages) return undefined;
    try {
      return lireReglages(JSON.parse(texteReglages), etapes) ?? undefined;
    } catch {
      return undefined;
    }
  };
  const [filsRouges, engagement, medailles, parcours, rupture] = await Promise.all([
    prisma.filRouge.findMany({ where: { userId }, orderBy: { ordre: "asc" }, include: { jours: { orderBy: { jour: "asc" } } } }),
    prisma.filRougeEngagement.findUnique({ where: { userId } }),
    prisma.filRougeMedaille.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.filRougeParcours.findUnique({ where: { userId } }),
    prisma.filRougeRupture.findUnique({ where: { userId } }),
  ]);
  return {
    userId,
    vide: filsRouges.length === 0,
    filsRouges: filsRouges.map((f) => ({
      id: f.cle,
      title: f.titre,
      objectif: f.objectif ?? undefined,
      favori: f.favori,
      steps: JSON.parse(f.etapes) as string[],
      reglages: reglagesEnBase(f.cle, JSON.parse(f.etapes) as string[]),
      datesValides: f.jours.map((j) => j.jour),
    })),
    engagement: engagement
      ? {
          filRougeId: engagement.filRougeCle,
          titre: engagement.titre,
          objectif: engagement.objectif ?? undefined,
          debut: engagement.debut,
          ...(engagement.renouvellement ? { renouvellement: engagement.renouvellement } : {}),
        }
      : null,
    medailles: medailles.map((m) => ({ date: m.date, titre: m.titre })),
    parcours: parcours
      ? {
          filRougeId: parcours.filRougeCle,
          titre: parcours.titre,
          date: parcours.date,
          etapes: JSON.parse(parcours.etapes) as string[],
          termines: parcours.termines,
          ...(parcours.dernierJeuTermine ? { dernierJeuTermine: parcours.dernierJeuTermine } : {}),
        }
      : null,
    serieRompue: rupture ? { titre: rupture.titre, jour: rupture.jour } : null,
  };
}

// Liste des Fils Rouges : ajout / mise à jour / ordre ; ceux qui ne sont plus dans la liste sont supprimés
// (avec leurs jours validés). Les jours validés ne s'écrivent jamais ici.
async function enregistrerFilsRouges(userId: number, liste: FilRougeRecu[]) {
  await prisma.$transaction([
    prisma.filRouge.deleteMany({ where: { userId, cle: { notIn: liste.map((f) => f.cle) } } }),
    ...liste.map((f, ordre) =>
      prisma.filRouge.upsert({
        where: { userId_cle: { userId, cle: f.cle } },
        update: { titre: f.titre, objectif: f.objectif, etapes: JSON.stringify(f.etapes), favori: f.favori, ordre },
        create: { userId, cle: f.cle, titre: f.titre, objectif: f.objectif, etapes: JSON.stringify(f.etapes), favori: f.favori, ordre },
      })
    ),
    // Réglages des jeux (colonne récente, écrite en SQL)
    ...liste.map(
      (f) => prisma.$executeRaw`
        UPDATE "FilRouge" SET "reglages" = ${f.reglages ? JSON.stringify(f.reglages) : null}
        WHERE "userId" = ${userId} AND "cle" = ${f.cle}`
    ),
  ]);
}

const refus = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function GET() {
  try {
    const userId = await utilisateurConnecte();
    if (!userId) return refus("Non authentifié", 401);
    return NextResponse.json(await etatComplet(userId), { status: 200 });
  } catch (error) {
    console.error("Erreur fil-rouge GET:", error);
    return refus("Erreur interne", 500);
  }
}

export async function POST(request: Request) {
  try {
    const userId = await utilisateurConnecte();
    if (!userId) return refus("Non authentifié", 401);
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    const aujourdhui = aujourdhuiPour(user?.timezone || "Europe/Paris");

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") return refus("Action manquante");

    switch (body.action) {
      // Premier transfert des données du navigateur : seulement si rien n'est encore en base
      case "importer": {
        if ((await prisma.filRouge.count({ where: { userId } })) > 0) return refus("Déjà en base", 409);
        const liste = lireFilsRouges(body.filsRouges);
        if (!liste) return refus("Fils Rouges invalides");
        await enregistrerFilsRouges(userId, liste);
        // Jours validés déjà acquis dans le navigateur (repris tels quels, une seule fois)
        const enBase = await prisma.filRouge.findMany({ where: { userId }, select: { id: true, cle: true } });
        const idParCle = new Map(enBase.map((f) => [f.cle, f.id]));
        const jours: { filRougeId: number; jour: string }[] = [];
        for (const f of Array.isArray(body.filsRouges) ? (body.filsRouges as Record<string, unknown>[]) : []) {
          const id = typeof f?.id === "string" ? idParCle.get(f.id) : undefined;
          const dates = Array.isArray(f?.datesValides) ? f.datesValides : [];
          if (!id) continue;
          for (const d of new Set(dates.filter((x): x is string => typeof x === "string" && JOUR.test(x) && x <= jourPlus(aujourdhui, 1))))
            jours.push({ filRougeId: id, jour: d });
        }
        const engagement = lireEngagement(body.engagement);
        const parcours = lireParcours(body.parcours);
        const medailles = (Array.isArray(body.medailles) ? body.medailles : [])
          .filter((m): m is { date: string; titre?: unknown } => !!m && typeof m.date === "string" && JOUR.test(m.date))
          .map((m) => ({ userId, date: m.date, titre: texte(m.titre, 120) || "Fil Rouge" }));
        await prisma.$transaction([
          ...jours.map((j) => prisma.filRougeJour.upsert({ where: { filRougeId_jour: j }, update: {}, create: j })),
          ...medailles.map((m) => prisma.filRougeMedaille.upsert({ where: { userId_date: { userId, date: m.date } }, update: {}, create: m })),
          ...(engagement && idParCle.has(engagement.filRougeCle)
            ? [prisma.filRougeEngagement.create({ data: { userId, ...engagement } })]
            : []),
          ...(parcours && idParCle.has(parcours.filRougeCle) && procheDe(parcours.date, aujourdhui)
            ? [prisma.filRougeParcours.create({ data: { userId, ...parcours, etapes: JSON.stringify(parcours.etapes) } })]
            : []),
        ]);
        return NextResponse.json(await etatComplet(userId), { status: 200 });
      }

      case "filsRouges": {
        const liste = lireFilsRouges(body.filsRouges);
        if (!liste) return refus("Fils Rouges invalides");
        await enregistrerFilsRouges(userId, liste);
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      case "engagement": {
        if (body.engagement === null) {
          await prisma.filRougeEngagement.deleteMany({ where: { userId } });
          return NextResponse.json({ ok: true }, { status: 200 });
        }
        const e = lireEngagement(body.engagement);
        if (!e) return refus("Engagement invalide");
        if (!(await prisma.filRouge.findUnique({ where: { userId_cle: { userId, cle: e.filRougeCle } } })))
          return refus("Fil Rouge inconnu", 404);
        // Un engagement commence aujourd'hui, ou au plus tôt juste après une série de 7 jours (renouvellement)
        if (!procheDe(e.debut, aujourdhui, 8, 1)) return refus("Date de début impossible");
        await prisma.filRougeEngagement.upsert({ where: { userId }, update: e, create: { userId, ...e } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      case "parcours": {
        if (body.parcours === null) {
          await prisma.filRougeParcours.deleteMany({ where: { userId } });
          return NextResponse.json({ ok: true }, { status: 200 });
        }
        const p = lireParcours(body.parcours);
        if (!p) return refus("Progression invalide");
        if (!procheDe(p.date, aujourdhui)) return refus("Date de progression impossible");
        const donnees = { ...p, etapes: JSON.stringify(p.etapes) };
        await prisma.filRougeParcours.upsert({ where: { userId }, update: donnees, create: { userId, ...donnees } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Jour validé : seulement pour le Fil Rouge engagé, ce jour-là, et si tous ses jeux sont faits
      case "validerJour": {
        const cle = typeof body.filRougeId === "string" ? body.filRougeId : "";
        const jour = typeof body.jour === "string" && JOUR.test(body.jour) ? body.jour : "";
        if (!CLE.test(cle) || !jour || !procheDe(jour, aujourdhui)) return refus("Jour invalide");
        const [filRouge, engagement, parcours] = await Promise.all([
          prisma.filRouge.findUnique({ where: { userId_cle: { userId, cle } } }),
          prisma.filRougeEngagement.findUnique({ where: { userId } }),
          prisma.filRougeParcours.findUnique({ where: { userId } }),
        ]);
        const etapes = parcours ? (JSON.parse(parcours.etapes) as string[]) : [];
        const complet = !!parcours && parcours.filRougeCle === cle && parcours.date === jour && parcours.termines >= etapes.length;
        if (!filRouge || engagement?.filRougeCle !== cle || !complet) return refus("Journée pas encore terminée", 409);
        await prisma.filRougeJour.upsert({
          where: { filRougeId_jour: { filRougeId: filRouge.id, jour } },
          update: {},
          create: { filRougeId: filRouge.id, jour },
        });
        // Usage du jeu Fil Rouge (admin) : un jour validé = une utilisation réelle
        try {
          await prisma.$executeRaw`INSERT INTO "GamePlay" ("userId", "at", "game") VALUES (${userId}, ${new Date().toISOString()}, 'fil-rouge')`;
        } catch (e) {
          console.error("Enregistrement usage Fil Rouge échoué:", e);
        }
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Jour retiré de la série : seulement le jour même (un jeu du Fil Rouge ne compte plus comme terminé)
      case "devaliderJour": {
        const cle = typeof body.filRougeId === "string" ? body.filRougeId : "";
        const jour = typeof body.jour === "string" && JOUR.test(body.jour) ? body.jour : "";
        if (!CLE.test(cle) || !jour || !procheDe(jour, aujourdhui)) return refus("Jour invalide");
        const filRouge = await prisma.filRouge.findUnique({ where: { userId_cle: { userId, cle } } });
        if (filRouge) await prisma.filRougeJour.deleteMany({ where: { filRougeId: filRouge.id, jour } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Médaille : le 7e jour de l'engagement, si ses 7 jours sont tous validés
      case "medaille": {
        const date = typeof body.date === "string" && JOUR.test(body.date) ? body.date : "";
        const engagement = await prisma.filRougeEngagement.findUnique({ where: { userId } });
        if (!date || !engagement) return refus("Médaille invalide");
        if (jourPlus(engagement.debut, 6) !== date) return refus("Ce n'est pas le 7e jour", 409);
        const filRouge = await prisma.filRouge.findUnique({
          where: { userId_cle: { userId, cle: engagement.filRougeCle } },
          include: { jours: true },
        });
        const valides = new Set(filRouge?.jours.map((j) => j.jour) ?? []);
        for (let i = 0; i < 7; i++) if (!valides.has(jourPlus(engagement.debut, i))) return refus("Série incomplète", 409);
        await prisma.filRougeMedaille.upsert({
          where: { userId_date: { userId, date } },
          update: {},
          create: { userId, date, titre: engagement.titre },
        });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Série rompue : le message s'affichera sur tous les appareils (n'importe quel jour passé : elle a pu revenir
      // longtemps après ; une journée d'avance permise pour le fuseau du téléphone)
      case "serieRompue": {
        const titre = texte(body.titre, 120) || "Fil Rouge";
        const jour = typeof body.jour === "string" && JOUR.test(body.jour) ? body.jour : "";
        if (!jour || jour > jourPlus(aujourdhui, 1)) return refus("Jour invalide");
        await prisma.filRougeRupture.upsert({ where: { userId }, update: { titre, jour }, create: { userId, titre, jour } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Message de série rompue lu : il disparaît de tous les appareils
      case "serieRompueVue": {
        await prisma.filRougeRupture.deleteMany({ where: { userId } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      default:
        return refus("Action inconnue");
    }
  } catch (error) {
    console.error("Erreur fil-rouge POST:", error);
    return refus("Erreur interne", 500);
  }
}
