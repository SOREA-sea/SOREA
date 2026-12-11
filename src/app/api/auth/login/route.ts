import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import { userAgentDe } from "@/lib/appareil";
import { echeanceSession, optionsCookieSession } from "@/lib/session";
import bcrypt from "bcrypt";
import crypto from "crypto";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = body;

    const blockedEmails1 = [
      "rangassamysharmila@gmail.com",
      "sharmilabondy93@gmail.com",
    ];
    const blockedEmails2 = [
      "nchariffou@gmail.com",
      "chariffoufarahna01@gmail.com",
      "elsabaghheba2003@gmail.com",
      "mayssaahmanache@gmail.com",
    ];

    if (email && blockedEmails1.includes(email.toLowerCase().trim())) {
      return Response.json(
        { error: "Accès refusé au site : Sharmila Rangassamy, Nous vous conseillons d'aller vous faire soigner dans un hôpital psychiatrique avant de venir emmerder le monde. :)" },
        { status: 403 }
      );
    }

    if (email && blockedEmails2.includes(email.toLowerCase().trim())) {
      return Response.json(
        { error: "Accès refusé : Nous sommes désolé, mais vous n'êtes pas autorisé d'accéder au site." },
        { status: 403 }
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { error: "L'email et le mot de passe sont requis" },
        { status: 400 }
      );
    }

    // Récupérer l'utilisateur
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        password: true,
        isActive: true,
        twoFactorEnabled: true,
        emailVerified: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Identifiants invalides" },
        { status: 401 }
      );
    }

    // Vérifier le mot de passe
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return NextResponse.json(
        { error: "Identifiants invalides" },
        { status: 401 }
      );
    }

    // Adresse e-mail pas encore confirmée : pas de connexion (le mot de passe est bon, on peut le dire)
    if (!user.emailVerified) {
      return NextResponse.json(
        {
          error: "Confirme d'abord ton adresse e-mail grâce au lien que nous t'avons envoyé. Pense à regarder dans tes courriers indésirables.",
          verificationRequise: true,
          email: user.email,
        },
        { status: 403 }
      );
    }

    // Si 2FA est activée, créer une session temporaire
    if (user.twoFactorEnabled) {
      const tempSessionId = crypto.randomBytes(16).toString('hex');
      const tempSessionData = JSON.stringify({ userId: user.id });

      // Sauvegarder les données de session temporaire dans un cookie sécurisé (expire dans 10 minutes)
      const cookieStore = await cookies();
      cookieStore.set(`2fa_temp_${tempSessionId}`, tempSessionData, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 600, // 10 minutes
        path: "/",
      });

      return NextResponse.json({
        message: "Authentification à deux facteurs requise",
        requiresTwoFactor: true,
        tempSessionId,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
        },
      }, { status: 206 });
    }

    // Créer la session en base de données (ouverte jusqu'à ce que l'utilisatrice se déconnecte)
    const expiresAt = echeanceSession();
    const session = await prisma.userSession.create({
      data: {
        userId: user.id,
        expiresAt,
        userAgent: userAgentDe(request),
      },
    });

    // Définir le cookie sécurisé "sorea_session"
    const cookieStore = await cookies();
    cookieStore.set("sorea_session", session.id, optionsCookieSession());

    return NextResponse.json(
      {
        message: "Connexion réussie",
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
        },
      },
      { status: 200 }
    );

  } catch (error) {
    console.error("Erreur login:", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur" },
      { status: 500 }
    );
  }
}