import { cookies } from "next/headers";
import prisma from "@/lib/prisma";

// Photos des pellicules de la Visualisation, gardées en base (table GaleriePhoto, côté serveur uniquement).
// Requêtes SQL directes : elles marchent même si le client Prisma n'a pas pu être régénéré pendant que le
// serveur tourne.

export const PREFIXE_PHOTO = "/api/galeries/photos/";
const ID_PHOTO = /\/api\/galeries\/photos\/([0-9a-f-]{36})/g;
const DELAI_ORPHELINE = 24 * 60 * 60 * 1000; // une photo pas encore rangée dans une pellicule est gardée 24 h

export async function compteConnecte(): Promise<number | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  if (!sessionId) return null;
  const session = await prisma.userSession.findUnique({ where: { id: sessionId } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.userId;
}

// Type réel de l'image, d'après ses premiers octets (le type annoncé par le navigateur ne suffit pas)
export function typeImage(o: Uint8Array): string | null {
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  if (o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47) return "image/png";
  if (o[0] === 0x52 && o[1] === 0x49 && o[2] === 0x46 && o[3] === 0x46 && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50)
    return "image/webp";
  return null;
}

// Photos qui ne servent plus à aucune pellicule (ni dans l'album, ni dans la Corbeille) : supprimées de la base.
// Celles envoyées depuis moins de 24 h sont gardées (pellicule en cours de création, pas encore enregistrée).
export async function supprimerPhotosOrphelines(userId: number, ...json: string[]) {
  const utilisees = new Set<string>();
  for (const texte of json) for (const m of texte.matchAll(ID_PHOTO)) utilisees.add(m[1]);
  const limite = Date.now() - DELAI_ORPHELINE;
  const photos = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "GaleriePhoto" WHERE userId = ${userId} AND createdAt < ${limite}`;
  for (const { id } of photos) {
    if (!utilisees.has(id)) await prisma.$executeRaw`DELETE FROM "GaleriePhoto" WHERE id = ${id} AND userId = ${userId}`;
  }
}
