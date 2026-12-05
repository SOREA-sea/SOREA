import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { compteConnecte } from "@/lib/galeriePhotosServeur";

/**
 * GET : une photo de pellicule, seulement pour sa propriétaire connectée (sinon 404, sans dire si elle existe).
 * Une photo ne change jamais (nouvelle photo = nouvelle adresse) : le navigateur la garde en cache.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await compteConnecte();
  if (!userId) return new NextResponse(null, { status: 401 });

  const lignes = await prisma.$queryRaw<{ type: string; donnees: Uint8Array }[]>`
    SELECT type, donnees FROM "GaleriePhoto" WHERE id = ${id} AND userId = ${userId}`;
  const photo = lignes[0];
  if (!photo) return new NextResponse(null, { status: 404 });

  return new NextResponse(Buffer.from(photo.donnees), {
    headers: {
      "Content-Type": photo.type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
