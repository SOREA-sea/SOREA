import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { supprimerPhotosOrphelines } from "@/lib/galeriePhotosServeur";

/**
 * Galeries de l'utilisatrice connectée, enregistrées en base : « miroir » (affirmations du Miroir) et
 * « visualisation » (pellicules de la Visualisation), plus, pour l'admin, les cartes « Vente » préparées dans
 * /dashboard/admin/products (« admin_affirmations », « admin_visualisations »). Pour chacune : les cartes,
 * la Corbeille et le favori (pas de favori pour celles de l'admin). Pour « miroir » et « visualisation », aussi le
 * choix (choisie) : l'affirmation lancée par « M'affirmer », la pellicule projetée (numéro et titre seulement), pour
 * les retrouver sur un autre appareil.
 * Le navigateur en garde une copie et renvoie la galerie entière à chaque changement : une carte ne disparaît
 * de la base que lorsqu'elle n'est plus ni dans la galerie ni dans la Corbeille (« Supprimer définitivement »).
 * Effacer les données du navigateur ne supprime donc rien : la galerie revient au prochain chargement.
 *
 * GET : { userId, miroir, visualisation, admin_affirmations, admin_visualisations } (null pour une galerie
 *       encore jamais enregistrée ; celles de l'admin seulement pour un compte admin).
 * PUT : { nom, cartes, corbeille, favori, choisie? } : remplace la galerie.
 *
 * Requêtes SQL directes (table Galerie) : elles marchent même si le client Prisma n'a pas pu être régénéré
 * pendant que le serveur tourne.
 */

const NOMS = ["miroir", "visualisation", "admin_affirmations", "admin_visualisations"] as const;
const NOMS_ADMIN: readonly string[] = ["admin_affirmations", "admin_visualisations"];
type Nom = (typeof NOMS)[number];
const MAX_CORPS = 30 * 1024 * 1024; // les photos des pellicules sont envoyées en entier (data URL)
const MAX_CARTES = 300;
const MAX_CHOISIE = 20000; // affirmation ou pellicule choisie (JSON), une seule carte
const NOMS_CHOIX: readonly string[] = ["miroir", "visualisation"];

type Ligne = { nom: string; cartes: string; corbeille: string; favori: string | null; choisie: string | null };

async function utilisateurConnecte() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expiresAt < new Date()) return null;
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { role: true } });
  return user ? { userId: session.userId, admin: user.role === "admin" } : null;
}

const refus = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Liste de cartes : chacune est un objet avec un id texte
const listeCartes = (v: unknown): Record<string, unknown>[] | null =>
  Array.isArray(v) &&
  v.length <= MAX_CARTES &&
  v.every((c) => c && typeof c === "object" && !Array.isArray(c) && typeof (c as { id?: unknown }).id === "string" && (c as { id: string }).id.length <= 100)
    ? (v as Record<string, unknown>[])
    : null;

// Affirmation ou pellicule choisie : une carte (objet avec un id texte), sinon rien
const carteChoisie = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) && typeof (v as { id?: unknown }).id === "string" ? (v as Record<string, unknown>) : null;

const lireChoisie = (s: string | null) => {
  if (!s) return null;
  try {
    return carteChoisie(JSON.parse(s));
  } catch {
    return null;
  }
};

const lireJson = (s: string): unknown[] => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export async function GET() {
  const compte = await utilisateurConnecte();
  if (!compte) return refus("Non connectée", 401);
  const { userId, admin } = compte;
  const lignes = await prisma.$queryRaw<Ligne[]>`SELECT nom, cartes, corbeille, favori, choisie FROM "Galerie" WHERE userId = ${userId}`;
  const galerie = (nom: Nom) => {
    const l = lignes.find((x) => x.nom === nom);
    if (!l) return null;
    const g = { cartes: lireJson(l.cartes), corbeille: lireJson(l.corbeille), favori: l.favori };
    return NOMS_CHOIX.includes(nom) ? { ...g, choisie: lireChoisie(l.choisie) } : g;
  };
  return NextResponse.json({
    userId,
    miroir: galerie("miroir"),
    visualisation: galerie("visualisation"),
    ...(admin && { admin_affirmations: galerie("admin_affirmations"), admin_visualisations: galerie("admin_visualisations") }),
  });
}

export async function PUT(request: Request) {
  const compte = await utilisateurConnecte();
  if (!compte) return refus("Non connectée", 401);
  const { userId, admin } = compte;

  const texte = await request.text();
  if (texte.length > MAX_CORPS) return refus("Galerie trop lourde", 413);
  let corps: Record<string, unknown>;
  try {
    corps = JSON.parse(texte);
  } catch {
    return refus("Données illisibles");
  }

  const nom = corps.nom;
  if (typeof nom !== "string" || !(NOMS as readonly string[]).includes(nom)) return refus("Galerie inconnue");
  if (NOMS_ADMIN.includes(nom) && !admin) return refus("Réservé à l'admin", 403);
  const cartes = listeCartes(corps.cartes);
  const corbeille = listeCartes(corps.corbeille);
  if (!cartes || !corbeille) return refus("Cartes invalides");
  const favori = typeof corps.favori === "string" && corps.favori.length <= 100 ? corps.favori : null;
  const choisieCarte = NOMS_CHOIX.includes(nom) ? carteChoisie(corps.choisie) : null;
  const choisie = choisieCarte ? JSON.stringify(choisieCarte) : null;
  if (choisie && choisie.length > MAX_CHOISIE) return refus("Choix trop long", 413);

  // updatedAt : même format que celui écrit par Prisma (millisecondes)
  await prisma.$executeRaw`
    INSERT INTO "Galerie" (userId, nom, cartes, corbeille, favori, choisie, updatedAt)
    VALUES (${userId}, ${nom}, ${JSON.stringify(cartes)}, ${JSON.stringify(corbeille)}, ${favori}, ${choisie}, ${Date.now()})
    ON CONFLICT(userId, nom) DO UPDATE SET
      cartes = excluded.cartes, corbeille = excluded.corbeille, favori = excluded.favori, choisie = excluded.choisie,
      updatedAt = excluded.updatedAt`;
  // Album de la Visualisation : les photos qui ne sont plus dans aucune pellicule (album ou Corbeille) sont
  // supprimées de la base (« Supprimer définitivement », photo retirée d'une pellicule)
  if (nom === "visualisation") await supprimerPhotosOrphelines(userId, JSON.stringify(cartes), JSON.stringify(corbeille));
  return NextResponse.json({ ok: true });
}
