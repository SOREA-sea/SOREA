import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { enregistrerAchatRoue } from "@/lib/achatsJeux";
import { REJOUER_OFFERT, rejouerOffert } from "@/lib/roles";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  apiVersion: "2025-01-27.acacia" as any,
});

/**
 * Wheel-Spinner de l'utilisatrice connectée, enregistré en base : pour chaque roue (bienetre, sport, nutrition)
 * le défi en attente, la roue bloquée du jour, les thèmes déjà tombés et la couleur ; plus la roue favorite
 * et les défis déjà tirés. Le navigateur en garde une copie et envoie chaque changement ici.
 *
 * GET  : tout l'état ({ vide: true } si rien n'est encore en base).
 * POST : { action, ... } :
 *   - "importer" : premier transfert des données du navigateur (seulement si rien n'est en base) ;
 *   - "tirage"   : un défi vient d'être tiré. Refusé si un défi attend déjà, ou si la roue a déjà été jouée
 *                  aujourd'hui (elle se renouvelle à minuit, au fuseau de l'utilisatrice) ;
 *   - "choix"    : « C'est parti ! » ou « Je ne peux pas le faire » : la roue est bloquée jusqu'à minuit ;
 *   - "rejouer"  : retour du paiement « Rejouer » : la roue n'est débloquée que si Stripe confirme que CE paiement
 *                  a été réglé, par CE compte, pour CETTE roue, et qu'il n'a pas déjà servi ;
 *                  sessionId « offert » : sans paiement, seulement pour l'admin et les ambassadrices ;
 *   - "couleur"  : Pastel / Pop ;
 *   - "favori"   : roue favorite.
 */

const ROUES = ["bienetre", "sport", "nutrition"] as const;
type Roue = (typeof ROUES)[number];
const FAVORIS = ["bien-etre", "sport", "nutrition"];
// Type d'achat Stripe (/api/checkout) de chaque roue
const TYPE_PAIEMENT: Record<Roue, string> = { bienetre: "bien-etre", sport: "sport", nutrition: "nutrition" };
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const MAX_JSON = 20000;

async function utilisateurConnecte() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.userId;
}

function aujourdhuiPour(fuseau: string) {
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  try {
    return format(fuseau);
  } catch {
    return format("Europe/Paris");
  }
}

const refus = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const estRoue = (v: unknown): v is Roue => typeof v === "string" && (ROUES as readonly string[]).includes(v);

// Défi tiré : { name, iconPath, objectifs[], defiDuJour } (texte limité)
function lireResultat(v: unknown): string | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.name !== "string" || typeof o.defiDuJour !== "string") return null;
  const propre = {
    name: o.name.slice(0, 200),
    iconPath: typeof o.iconPath === "string" ? o.iconPath.slice(0, 300) : "",
    objectifs: Array.isArray(o.objectifs) ? o.objectifs.filter((x) => typeof x === "string").slice(0, 20).map((x) => (x as string).slice(0, 300)) : [],
    defiDuJour: o.defiDuJour.slice(0, 1000),
  };
  return JSON.stringify(propre);
}

const listeNoms = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === "string" && x.length <= 200) ? (v as string[]) : null;
const listeIndices = (v: unknown): number[] | null =>
  Array.isArray(v) && v.length <= 50 && v.every((x) => Number.isInteger(x) && x >= 0 && x < 100) ? (v as number[]) : null;
const lireJson = <T,>(s: string | null | undefined, defaut: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : defaut;
  } catch {
    return defaut;
  }
};

async function etatComplet(userId: number, aujourdhui: string, fuseau: string) {
  const [roues, pref] = await Promise.all([
    prisma.wheelSpinnerRoue.findMany({ where: { userId } }),
    prisma.wheelSpinnerPreference.findUnique({ where: { userId } }),
  ]);
  const parRoue: Record<string, unknown> = {};
  for (const r of roues) {
    parRoue[r.roue] = {
      attente: lireJson(r.attente, null),
      // Roue jouée un autre jour : elle est de nouveau libre (renouvelée à minuit)
      verrou: r.verrouJour === aujourdhui ? { jour: r.verrouJour, resultat: lireJson(r.verrouResultat, null) } : null,
      themesSortis: lireJson<Record<string, string[]>>(r.themesSortis, {}),
      couleur: r.couleur,
    };
  }
  return {
    userId,
    aujourdhui,
    fuseau, // fuseau du compte : la page calcule le même minuit que le serveur
    vide: roues.length === 0 && !pref,
    roues: parRoue,
    favori: pref?.favori ?? null,
    defisSortis: lireJson<Record<string, number[]>>(pref?.defisSortis, {}),
  };
}

// Ligne de la roue (créée si besoin)
const ligneRoue = (userId: number, roue: Roue) =>
  prisma.wheelSpinnerRoue.upsert({ where: { userId_roue: { userId, roue } }, update: {}, create: { userId, roue } });

export async function GET() {
  try {
    const userId = await utilisateurConnecte();
    if (!userId) return refus("Non authentifié", 401);
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    const fuseau = user?.timezone || "Europe/Paris";
    return NextResponse.json(await etatComplet(userId, aujourdhuiPour(fuseau), fuseau), { status: 200 });
  } catch (error) {
    console.error("Erreur wheel-spinner GET:", error);
    return refus("Erreur interne", 500);
  }
}

export async function POST(request: Request) {
  try {
    const userId = await utilisateurConnecte();
    if (!userId) return refus("Non authentifié", 401);
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    const fuseau = user?.timezone || "Europe/Paris";
    const aujourdhui = aujourdhuiPour(fuseau);

    const texte = await request.text();
    if (texte.length > MAX_JSON * 3) return refus("Trop de données");
    const body = lireJson<Record<string, unknown> | null>(texte, null);
    if (!body || typeof body.action !== "string") return refus("Action manquante");

    switch (body.action) {
      // Premier transfert : seulement si rien n'est encore en base pour ce compte
      case "importer": {
        const deja = (await prisma.wheelSpinnerRoue.count({ where: { userId } })) + (await prisma.wheelSpinnerPreference.count({ where: { userId } }));
        if (deja > 0) return refus("Déjà en base", 409);
        const roues = (body.roues && typeof body.roues === "object" ? body.roues : {}) as Record<string, Record<string, unknown>>;
        const operations = [];
        for (const roue of ROUES) {
          const r = roues[roue];
          if (!r || typeof r !== "object") continue;
          const sortis = r.themesSortis && typeof r.themesSortis === "object" ? (r.themesSortis as Record<string, unknown>) : {};
          const themesSortis: Record<string, string[]> = {};
          for (const mode of ["default", "cycle"]) {
            const liste = listeNoms(sortis[mode]);
            if (liste) themesSortis[mode] = liste;
          }
          // Roue jouée aujourd'hui : elle reste bloquée jusqu'à minuit ; un autre jour : libre
          const verrouJour = typeof r.verrouJour === "string" && JOUR.test(r.verrouJour) && r.verrouJour === aujourdhui ? r.verrouJour : null;
          operations.push(
            prisma.wheelSpinnerRoue.create({
              data: {
                userId,
                roue,
                attente: lireResultat(r.attente),
                verrouJour,
                verrouResultat: verrouJour ? lireResultat(r.verrouResultat) : null,
                themesSortis: JSON.stringify(themesSortis),
                couleur: r.couleur === "pop" || r.couleur === "pastel" ? r.couleur : null,
              },
            })
          );
        }
        const defis: Record<string, number[]> = {};
        if (body.defisSortis && typeof body.defisSortis === "object") {
          for (const [theme, indices] of Object.entries(body.defisSortis as Record<string, unknown>).slice(0, 200)) {
            const liste = listeIndices(indices);
            if (liste && theme.length <= 200) defis[theme] = liste;
          }
        }
        operations.push(
          prisma.wheelSpinnerPreference.create({
            data: {
              userId,
              favori: typeof body.favori === "string" && FAVORIS.includes(body.favori) ? body.favori : null,
              defisSortis: JSON.stringify(defis),
            },
          })
        );
        await prisma.$transaction(operations);
        return NextResponse.json(await etatComplet(userId, aujourdhui, fuseau), { status: 200 });
      }

      // Un défi vient d'être tiré : pas de nouveau tirage si un défi attend, ni si la roue a déjà été jouée aujourd'hui
      case "tirage": {
        if (!estRoue(body.roue)) return refus("Roue inconnue");
        const resultat = lireResultat(body.resultat);
        const mode = body.mode === "cycle" ? "cycle" : "default";
        const themes = listeNoms(body.themesSortis);
        const indices = listeIndices(body.defisSortis);
        if (!resultat || !themes || !indices || typeof body.theme !== "string" || body.theme.length > 200) return refus("Tirage invalide");
        const ligne = await ligneRoue(userId, body.roue);
        if (ligne.attente) return refus("Un défi attend déjà ton choix", 409);
        if (ligne.verrouJour === aujourdhui) return refus("Roue déjà jouée aujourd'hui", 409);
        const sortis = lireJson<Record<string, string[]>>(ligne.themesSortis, {});
        sortis[mode] = themes;
        const pref = await prisma.wheelSpinnerPreference.upsert({ where: { userId }, update: {}, create: { userId } });
        const defis = lireJson<Record<string, number[]>>(pref.defisSortis, {});
        defis[body.theme] = indices;
        await prisma.$transaction([
          prisma.wheelSpinnerRoue.update({ where: { id: ligne.id }, data: { attente: resultat, themesSortis: JSON.stringify(sortis) } }),
          prisma.wheelSpinnerPreference.update({ where: { userId }, data: { defisSortis: JSON.stringify(defis) } }),
        ]);
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Choix fait sur le défi en attente : la roue est bloquée jusqu'à minuit
      case "choix": {
        if (!estRoue(body.roue)) return refus("Roue inconnue");
        const ligne = await ligneRoue(userId, body.roue);
        if (!ligne.attente) return refus("Aucun défi en attente", 409);
        await prisma.wheelSpinnerRoue.update({
          where: { id: ligne.id },
          data: { verrouJour: aujourdhui, verrouResultat: ligne.attente, attente: null },
        });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      // Retour du paiement « Rejouer » : on vérifie le paiement auprès de Stripe avant de débloquer la roue
      case "rejouer": {
        if (!estRoue(body.roue)) return refus("Roue inconnue");
        // Admin et ambassadrices rejouent sans payer (vérifié ici, pas dans le navigateur)
        if (body.sessionId === REJOUER_OFFERT) {
          const compte = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
          if (!rejouerOffert(compte?.role)) return refus("Rejouer est payant pour ce compte", 402);
          const ligne = await ligneRoue(userId, body.roue);
          await prisma.wheelSpinnerRoue.update({
            where: { id: ligne.id },
            data: { verrouJour: null, verrouResultat: null, attente: null },
          });
          return NextResponse.json({ ok: true }, { status: 200 });
        }
        const idPaiement = typeof body.sessionId === "string" ? body.sessionId : "";
        if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(idPaiement)) return refus("Paiement manquant", 402);
        let paiement: Stripe.Checkout.Session;
        try {
          paiement = await stripe.checkout.sessions.retrieve(idPaiement);
        } catch {
          return refus("Paiement introuvable", 402);
        }
        const typeAttendu = TYPE_PAIEMENT[body.roue];
        if (paiement.payment_status !== "paid") return refus("Paiement non réglé", 402);
        if (paiement.metadata?.userId !== String(userId)) return refus("Paiement d'un autre compte", 403);
        if (paiement.metadata?.type !== typeAttendu) return refus("Paiement d'une autre roue", 403);
        const ligne = await ligneRoue(userId, body.roue);
        const utilises = lireJson<string[]>(ligne.paiementsUtilises, []);
        if (utilises.includes(idPaiement)) return refus("Paiement déjà utilisé", 409);
        // Tirages (thèmes et défis déjà sortis) gardés : rejouer ne redonne pas un défi déjà fait
        await prisma.wheelSpinnerRoue.update({
          where: { id: ligne.id },
          data: {
            verrouJour: null,
            verrouResultat: null,
            attente: null,
            paiementsUtilises: JSON.stringify([...utilises, idPaiement].slice(-100)),
          },
        });
        // Paiement vérifié et utilisé pour la première fois : l'achat est enregistré (revenus de l'admin)
        await enregistrerAchatRoue(typeAttendu, paiement);
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      case "couleur": {
        if (!estRoue(body.roue) || (body.couleur !== "pastel" && body.couleur !== "pop")) return refus("Couleur invalide");
        await prisma.wheelSpinnerRoue.upsert({
          where: { userId_roue: { userId, roue: body.roue } },
          update: { couleur: body.couleur },
          create: { userId, roue: body.roue, couleur: body.couleur },
        });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      case "favori": {
        if (typeof body.favori !== "string" || !FAVORIS.includes(body.favori)) return refus("Roue favorite invalide");
        await prisma.wheelSpinnerPreference.upsert({ where: { userId }, update: { favori: body.favori }, create: { userId, favori: body.favori } });
        return NextResponse.json({ ok: true }, { status: 200 });
      }

      default:
        return refus("Action inconnue");
    }
  } catch (error) {
    console.error("Erreur wheel-spinner POST:", error);
    return refus("Erreur interne", 500);
  }
}
