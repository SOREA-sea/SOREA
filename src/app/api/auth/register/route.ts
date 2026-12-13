import { NextRequest, NextResponse } from "next/server";
import { lireAnniversaire, anniversaireEnTexte, lireReve, MESSAGE_ANNIVERSAIRE, MESSAGE_REVE_LONG } from "@/lib/anniversaireReve";
import prisma from "@/lib/prisma";
import { envoyerLienVerification, origineDe } from "@/lib/verificationEmail";
import bcrypt from "bcrypt";
import { validateEmailFormat, validatePassword } from "@/app/api//utils/validation";
import { ipDe } from "@/lib/appareil";
import { checkRateLimit } from "@/lib/rateLimiter";

export async function POST(req: NextRequest) {
  try {
    // Anti-abus : pas de création de comptes en masse depuis une même adresse
    if (!checkRateLimit(`register-ip:${ipDe(req)}`, 5, 15 * 60_000).allowed) {
      return NextResponse.json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }, { status: 429 });
    }

    const body = await req.json();
    const { firstName, lastName, email, password, birthDate } = body;
//code d'interdiction juste après la récupération de l'email
    const blockedEmails1 = [
      "rangassamysharmila@gmail.com",
      "sharmilabondy93@gmail.com"
    ];
    const blockedEmails2 = [
      "nchariffou@gmail.com",
    ];

    if (email && blockedEmails1.includes(email.toLowerCase().trim())) {
      return Response.json(
        { error: "Accès refusé au site : Sharmila, Nous vous conseillons d'aller vous faire soigner dans un hôpital psychiatrique avant de venir emmerder le monde :)" },
        { status: 403 }
      );
    }
    if (email && blockedEmails2.includes(email.toLowerCase().trim())) {
      return Response.json(
        { error: "Accès refusé : vous n'êtes pas autorisé d'accéder au site." },
        { status: 403 }
      );
    }
    // ── 1. Champs obligatoires ───────────────────────────────────────────────
    if (!firstName || !lastName || !email || !password) {
      return NextResponse.json(
        { error: "Tous les champs obligatoires doivent être remplis." },
        { status: 400 }
      );
    }

    // ── 1 bis. Date d'anniversaire (AAAA-MM-JJ, envoyée par le champ jj/mm/aaaa) et plus grand rêve (30 caractères) ──
    const dateAnniversaire = lireAnniversaire(birthDate);
    if (!dateAnniversaire) {
      return NextResponse.json({ error: MESSAGE_ANNIVERSAIRE }, { status: 400 });
    }
    const anniversaire = anniversaireEnTexte(dateAnniversaire);
    const reve = lireReve(body.plusGrandReve);
    if (reve === null) {
      return NextResponse.json({ error: MESSAGE_REVE_LONG }, { status: 400 });
    }
    if (!reve) {
      return NextResponse.json({ error: "Dis-nous quel est ton plus grand rêve." }, { status: 400 });
    }

   // --- 2. Validation Email (Renvoie un boolean) ---
    // On n'utilise pas .valid ici car c'est un simple boolean
    const isEmailOk = validateEmailFormat(email); 
    if (!isEmailOk) {
      return NextResponse.json({ error: "Email invalide" }, { status: 400 });
    }

    // --- 3. Validation Password (Renvoie un objet) ---
    const passwordCheck = validatePassword(password, firstName, lastName, email, anniversaire);
    if (!passwordCheck.valid) {
      return NextResponse.json({ error: passwordCheck.message }, { status: 400 });
    }

    // ── 4. Email déjà utilisé ────────────────────────────────────────────────
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return NextResponse.json(
        { error: "Cet email est déjà utilisé." },
        { status: 409 }
      );
    }

    // ── 5. Hash du mot de passe ──────────────────────────────────────────────
    const passwordHash = await bcrypt.hash(password, 12);

    // Create the user directly (registration does not force 2FA)

    // If 2FA not requested, create the user directly (2FA optional)
    const user = await prisma.user.create({
      data: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.toLowerCase().trim(),
        password: passwordHash,
        // L'inscription publique crée toujours une membre. Un compte coach est attribué par une administratrice
        // (page Utilisateurs) : on ne fait jamais confiance à un « isCoach » envoyé par le navigateur.
        role: "user",
        birthDate: dateAnniversaire,
        twoFactorEnabled: false,
        // Consentement aux données de santé coché à l'inscription (facultatif, RGPD article 9)
        healthConsentAt: body.healthConsent === true ? new Date() : null,
        trialEndsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // essai gratuit de 5 jours
      },
    });

    // Plus grand rêve : colonne lue et écrite en SQL (pas besoin de régénérer le client Prisma)
    await prisma.$executeRaw`UPDATE "User" SET "plusGrandReve" = ${reve} WHERE id = ${user.id}`;

// Adresse à confirmer avant toute connexion (comme Discord) : lien envoyé par e-mail, pas de session ouverte
    // (envoi raté : le compte reste créé, le lien pourra être renvoyé depuis l'écran qui suit ou la connexion)
    try {
      await envoyerLienVerification(user, origineDe(req));
    } catch (erreur) {
      console.error("[REGISTER] envoi du lien de vérification impossible", erreur);
    }

    return NextResponse.json({ success: true, verificationRequise: true, email: user.email }, { status: 200 });

  } catch (error) {
    console.error("[REGISTER ERROR]", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'inscription." },
      { status: 500 }
    );
  }
}