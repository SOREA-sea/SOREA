import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../middleware/auth";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimiter";
import { envoyerLienChangementEmail, lireEmailEnAttente, origineDe } from "@/lib/verificationEmail";
import { anniversaireEnTexte, lireAnniversaire, lireReve, MESSAGE_ANNIVERSAIRE, MESSAGE_REVE_LONG } from "@/lib/anniversaireReve";

// Plus grand rêve : colonne récente, lue en SQL (pas besoin de régénérer le client Prisma)
async function reveDe(userId: number): Promise<string> {
  const [ligne] = await prisma.$queryRaw<{ plusGrandReve: string | null }[]>`
    SELECT "plusGrandReve" FROM "User" WHERE id = ${userId}`;
  return ligne?.plusGrandReve ?? "";
}

// GET — Retourne les infos profil du user connecté
export async function GET() {
  try {
    const user = await getUserFromRequest();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    return NextResponse.json({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarUrl: user.avatarUrl,
      twoFactorEnabled: user.twoFactorEnabled,
      role: user.role,
      createdAt: user.createdAt,
      timezone: user.timezone,
      // Champs du formulaire : « AAAA-MM-JJ » (vide si jamais donnée) et le rêve (vide si jamais donné)
      birthDate: anniversaireEnTexte(user.birthDate),
      plusGrandReve: await reveDe(user.id),
      emailEnAttente: await lireEmailEnAttente(user.id), // nouvelle adresse pas encore confirmée
    });
  } catch (error) {
    console.error("Erreur dashboard/profile GET:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}

// PATCH — Met à jour le profil du user connecté
export async function PATCH(request: Request) {
  try {
    const user = await getUserFromRequest();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const body = await request.json();
    const texte = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const firstName = texte(body.firstName);
    const lastName = texte(body.lastName);
    const email = texte(body.email).toLowerCase();
    const timezone = texte(body.timezone);

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Adresse email invalide" }, { status: 400 });
    }
    if (timezone) {
      try {
        new Intl.DateTimeFormat("fr-FR", { timeZone: timezone });
      } catch {
        return NextResponse.json({ error: "Fuseau horaire invalide" }, { status: 400 });
      }
    }
    if (firstName.length > 60 || lastName.length > 60) {
      return NextResponse.json({ error: "Prénom ou nom trop long (60 caractères au maximum)" }, { status: 400 });
    }

    // Date d'anniversaire et plus grand rêve (envoyés seulement depuis Mon compte) : vides, ils sont effacés
    const changeAnniversaire = typeof body.birthDate === "string";
    const anniversaire = changeAnniversaire && body.birthDate.trim() ? lireAnniversaire(body.birthDate) : null;
    if (changeAnniversaire && body.birthDate.trim() && !anniversaire) {
      return NextResponse.json({ error: MESSAGE_ANNIVERSAIRE }, { status: 400 });
    }
    const changeReve = typeof body.plusGrandReve === "string";
    const reve = changeReve ? lireReve(body.plusGrandReve) : "";
    if (reve === null) {
      return NextResponse.json({ error: MESSAGE_REVE_LONG }, { status: 400 });
    }

    // Validation basique
    if (!firstName && !lastName && !email && !timezone && !changeAnniversaire && !changeReve) {
      return NextResponse.json(
        { error: "Au moins un champ à modifier est requis (firstName, lastName, email, timezone)" },
        { status: 400 }
      );
    }

    // Vérifier l'unicité de l'email si modifié
    if (email && email !== user.email) {
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return NextResponse.json(
          { error: "Cet email est déjà utilisé par un autre compte" },
          { status: 409 }
        );
      }
      // Un lien de changement d'adresse par minute et 5 par heure au plus
      if (
        !checkRateLimit(`changement-email-minute:${user.id}`, 1, 60_000).allowed ||
        !checkRateLimit(`changement-email-heure:${user.id}`, 5, 60 * 60_000).allowed
      ) {
        return NextResponse.json(
          { error: "Un e-mail de confirmation vient déjà de partir. Attends une minute avant d'en redemander un." },
          { status: 429 }
        );
      }
    }

    const updateData: Record<string, string | Date | null> = {};
    if (changeAnniversaire) updateData.birthDate = anniversaire;
    if (firstName) updateData.firstName = firstName;
    if (lastName) updateData.lastName = lastName;
    // Nouvelle adresse : elle ne remplace l'actuelle qu'une fois confirmée par le lien qu'elle reçoit
    const changementEmail = !!email && email !== user.email;
    if (timezone) updateData.timezone = timezone;

    // Nouveau pays (nouveau minuit) : la série du Fil Rouge repart de zéro. L'engagement de 7 jours et le
    // Fil Rouge du jour s'arrêtent (les médailles et les jours déjà validés restent). Prévenue sur la page avant.
    if (timezone && timezone !== user.timezone) {
      await prisma.$transaction([
        prisma.filRougeEngagement.deleteMany({ where: { userId: user.id } }),
        prisma.filRougeParcours.deleteMany({ where: { userId: user.id } }),
      ]);
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        timezone: true,
        twoFactorEnabled: true,
        birthDate: true,
      },
    });
    if (changeReve) {
      await prisma.$executeRaw`UPDATE "User" SET "plusGrandReve" = ${reve || null} WHERE id = ${user.id}`;
    }

    if (changementEmail) {
      // Même adresse déjà en attente : le lien est simplement renvoyé (sans reprévenir l'ancienne adresse)
      const dejaDemandee = (await lireEmailEnAttente(user.id)) === email;
      await envoyerLienChangementEmail(user, email, origineDe(request), !dejaDemandee);
    }

    return NextResponse.json({
      message: "Profil mis à jour",
      changementEmail,
      user: { ...updatedUser, birthDate: anniversaireEnTexte(updatedUser.birthDate), plusGrandReve: await reveDe(user.id), emailEnAttente: await lireEmailEnAttente(user.id) },
    });
  } catch (error) {
    console.error("Erreur dashboard/profile PATCH:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}