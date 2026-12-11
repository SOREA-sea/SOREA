import crypto from "crypto";
import prisma from "@/lib/prisma";
import { envoyerEmail } from "@/lib/email";

// Vérification de l'adresse e-mail (comme Discord : un lien de confirmation reçu par e-mail).
// Obligatoire : sans adresse vérifiée, pas de connexion. Le lien est valable 24 heures et ne sert qu'une fois ;
// seule son empreinte (SHA-256) est enregistrée en base (emailVerificationToken).

export const DUREE_LIEN_VERIFICATION_MS = 24 * 60 * 60_000;

export const empreinteJeton = (jeton: string) => crypto.createHash("sha256").update(jeton).digest("hex");

// Origine des liens : NEXT_PUBLIC_APP_URL en production, sinon l'adresse de la requête
export const origineDe = (request: Request) => process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

const echapper = (texte: string) => texte.replace(/[<>&"]/g, "");

// Nouveau lien (l'ancien ne marche plus) envoyé par e-mail
export async function envoyerLienVerification(user: { id: number; email: string; firstName: string }, origine: string) {
  const jeton = crypto.randomBytes(32).toString("hex");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerificationToken: empreinteJeton(jeton),
      emailVerificationExpiry: new Date(Date.now() + DUREE_LIEN_VERIFICATION_MS),
    },
  });
  const lien = `${origine}/verifier-email?token=${jeton}`;
  const prenom = echapper(user.firstName);

  // Objet clair et sans mots « publicitaires », version texte en plus du HTML : moins de risque d'atterrir
  // dans les courriers indésirables
  return envoyerEmail({
    to: user.email,
    subject: "SOREA : confirme ton adresse e-mail",
    text:
      `Bonjour ${user.firstName},\n\n` +
      `Bienvenue sur SOREA ! Pour terminer ton inscription, confirme ton adresse e-mail en ouvrant ce lien (valable 24 heures) :\n${lien}\n\n` +
      `Si tu ne t'es pas inscrite sur SOREA, ignore simplement cet e-mail : aucun compte ne sera activé.\n\nL'équipe SOREA`,
    html:
      `<div style="font-family:Arial,sans-serif;color:#212121;line-height:1.5;max-width:520px">` +
      `<p>Bonjour ${prenom},</p>` +
      `<p>Bienvenue sur SOREA ! Pour terminer ton inscription, confirme ton adresse e-mail (lien valable 24 heures) :</p>` +
      `<p style="margin:28px 0"><a href="${lien}" style="background:#8B47FF;color:#ffffff;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:bold">Confirmer mon adresse e-mail</a></p>` +
      `<p style="font-size:13px;color:#666">Si le bouton ne marche pas, copie ce lien dans ton navigateur :<br>${lien}</p>` +
      `<p style="font-size:13px;color:#666">Si tu ne t'es pas inscrite sur SOREA, ignore simplement cet e-mail : aucun compte ne sera activé.</p>` +
      `<p>L'équipe SOREA</p></div>`,
  });
}

// ── Changement d'adresse dans Mon compte ─────────────────────────────────────────────────────────────────────
// La nouvelle adresse attend dans « emailEnAttente » (colonne récente, lue et écrite en SQL : pas besoin de régénérer
// le client Prisma) : l'adresse actuelle reste celle du compte jusqu'au clic sur le lien envoyé à la nouvelle.

export async function lireEmailEnAttente(userId: number): Promise<string | null> {
  const [ligne] = await prisma.$queryRaw<{ emailEnAttente: string | null }[]>`
    SELECT "emailEnAttente" FROM "User" WHERE id = ${userId}`;
  return ligne?.emailEnAttente ?? null;
}

export async function annulerChangementEmail(userId: number) {
  await prisma.$executeRaw`
    UPDATE "User" SET "emailEnAttente" = NULL, "emailVerificationToken" = NULL, "emailVerificationExpiry" = NULL
    WHERE id = ${userId}`;
}

// Lien envoyé à la nouvelle adresse ; l'adresse actuelle est prévenue (si ce n'est pas elle, elle peut réagir)
export async function envoyerLienChangementEmail(
  user: { id: number; email: string; firstName: string },
  nouvelle: string,
  origine: string,
  prevenirAncienne = true
) {
  const jeton = crypto.randomBytes(32).toString("hex");
  const expire = new Date(Date.now() + DUREE_LIEN_VERIFICATION_MS);
  await prisma.$executeRaw`
    UPDATE "User" SET "emailEnAttente" = ${nouvelle}, "emailVerificationToken" = ${empreinteJeton(jeton)},
      "emailVerificationExpiry" = ${expire}
    WHERE id = ${user.id}`;
  const lien = `${origine}/verifier-email?token=${jeton}`;
  const prenom = echapper(user.firstName);

  await envoyerEmail({
    to: nouvelle,
    subject: "SOREA : confirme ta nouvelle adresse e-mail",
    text:
      `Bonjour ${user.firstName},\n\n` +
      `Tu as demandé à utiliser cette adresse pour ton compte SOREA. Confirme-la en ouvrant ce lien (valable 24 heures) :\n${lien}\n\n` +
      `Tant que tu n'as pas confirmé, ton ancienne adresse reste celle de ton compte.\n` +
      `Si ce n'est pas toi, ignore simplement cet e-mail.\n\nL'équipe SOREA`,
    html:
      `<div style="font-family:Arial,sans-serif;color:#212121;line-height:1.5;max-width:520px">` +
      `<p>Bonjour ${prenom},</p>` +
      `<p>Tu as demandé à utiliser cette adresse pour ton compte SOREA. Confirme-la (lien valable 24 heures) :</p>` +
      `<p style="margin:28px 0"><a href="${lien}" style="background:#8B47FF;color:#ffffff;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:bold">Confirmer ma nouvelle adresse</a></p>` +
      `<p style="font-size:13px;color:#666">Si le bouton ne marche pas, copie ce lien dans ton navigateur :<br>${lien}</p>` +
      `<p style="font-size:13px;color:#666">Tant que tu n'as pas confirmé, ton ancienne adresse reste celle de ton compte. Si ce n'est pas toi, ignore simplement cet e-mail.</p>` +
      `<p>L'équipe SOREA</p></div>`,
  });

  if (!prevenirAncienne) return;
  await envoyerEmail({
    to: user.email,
    subject: "SOREA : demande de changement d'adresse e-mail",
    text:
      `Bonjour ${user.firstName},\n\n` +
      `Une demande a été faite pour remplacer l'adresse e-mail de ton compte SOREA par : ${nouvelle}\n` +
      `Elle ne changera que si quelqu'un clique sur le lien envoyé à cette nouvelle adresse.\n\n` +
      `Si c'est bien toi, tu n'as rien à faire de plus ici.\n` +
      `Si ce n'est pas toi, connecte-toi, annule le changement dans « Mon compte » et change ton mot de passe.\n\nL'équipe SOREA`,
    html:
      `<div style="font-family:Arial,sans-serif;color:#212121;line-height:1.5;max-width:520px">` +
      `<p>Bonjour ${prenom},</p>` +
      `<p>Une demande a été faite pour remplacer l'adresse e-mail de ton compte SOREA par : <strong>${echapper(nouvelle)}</strong></p>` +
      `<p>Elle ne changera que si quelqu'un clique sur le lien envoyé à cette nouvelle adresse.</p>` +
      `<p>Si c'est bien toi, tu n'as rien à faire de plus ici.<br>` +
      `Si ce n'est pas toi, connecte-toi, annule le changement dans « Mon compte » et change ton mot de passe.</p>` +
      `<p>L'équipe SOREA</p></div>`,
  });
}
