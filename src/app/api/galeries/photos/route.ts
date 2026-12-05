import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { PREFIXE_PHOTO, compteConnecte, typeImage } from "@/lib/galeriePhotosServeur";

/**
 * POST : une photo de pellicule (les octets de l'image, déjà réduite par le navigateur) est gardée en base.
 * Réponse : { url } — l'adresse à ranger dans la pellicule, lisible seulement par sa propriétaire.
 * Pas de limite de nombre ; chaque photo est limitée à 5 Mo.
 */

const MAX_PHOTO = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const userId = await compteConnecte();
  if (!userId) return NextResponse.json({ error: "Non connectée" }, { status: 401 });

  const octets = new Uint8Array(await request.arrayBuffer());
  if (octets.length === 0) return NextResponse.json({ error: "Photo vide" }, { status: 400 });
  if (octets.length > MAX_PHOTO) return NextResponse.json({ error: "Photo trop lourde" }, { status: 413 });
  const type = typeImage(octets);
  if (!type) return NextResponse.json({ error: "Ce fichier n'est pas une image" }, { status: 400 });

  const id = randomUUID();
  // createdAt : même format que celui écrit par Prisma (millisecondes)
  await prisma.$executeRaw`
    INSERT INTO "GaleriePhoto" (id, userId, type, donnees, createdAt)
    VALUES (${id}, ${userId}, ${type}, ${Buffer.from(octets)}, ${Date.now()})`;
  return NextResponse.json({ url: PREFIXE_PHOTO + id });
}
