import prisma from "@/lib/prisma";
import { userAgentDe } from "@/lib/appareil";

// Enregistre une connexion réussie dans l'historique (consulté par l'admin).
// L'heure est gardée en UTC (ISO) ; le fuseau de l'utilisatrice est stocké à côté
// pour pouvoir afficher l'heure « selon son pays ». Ne fait jamais échouer la connexion.
export async function enregistrerConnexion(userId: number, request: Request): Promise<void> {
  try {
    await prisma.$executeRaw`
      INSERT INTO "LoginEvent" ("userId", "at", "timezone", "userAgent")
      VALUES (
        ${userId},
        ${new Date().toISOString()},
        COALESCE((SELECT "timezone" FROM "User" WHERE "id" = ${userId}), 'Europe/Paris'),
        ${userAgentDe(request)}
      )`;
  } catch (e) {
    console.error("Enregistrement de la connexion échoué:", e);
  }
}
