import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../middleware/auth";
import prisma from "@/lib/prisma";
import { writeFile, mkdir, unlink } from "fs/promises";
import { join, basename } from "path";
import { cheminEnvoi } from "@/lib/dossierEnvois";

export async function POST(request: Request) {
  try {
    const user = await getUserFromRequest();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("avatar") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Aucun fichier fourni" }, { status: 400 });
    }

    // Validation type
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Format non supporté. Utilisez JPG, PNG, WEBP ou GIF." },
        { status: 400 }
      );
    }

    // Validation taille (2MB max)
    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Image trop lourde. Maximum 2MB." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Créer le dossier si besoin
    const uploadDir = cheminEnvoi("avatars");
    await mkdir(uploadDir, { recursive: true });

    // Nom de fichier unique
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const filename = `avatar_${user.id}_${Date.now()}.${ext}`;
    const filepath = join(uploadDir, filename);

    await writeFile(filepath, buffer);

    const avatarUrl = `/uploads/avatars/${filename}`;

    // Mettre à jour en DB
    await prisma.user.update({
      where: { id: user.id },
      data: { avatarUrl },
    });

    return NextResponse.json({ avatarUrl });
  } catch (error) {
    console.error("Erreur upload avatar:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
// Retire la photo : l'avatar par défaut (méduse SOREA) s'affiche à nouveau
export async function DELETE() {
  try {
    const user = await getUserFromRequest();
    if (!user) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    const actuel = await prisma.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
    await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: null } });

    // Le fichier envoyé est supprimé du disque (seulement s'il s'agit bien d'une photo de cette utilisatrice)
    const nom = actuel?.avatarUrl?.startsWith("/uploads/avatars/") ? basename(actuel.avatarUrl) : null;
    if (nom?.startsWith(`avatar_${user.id}_`)) {
      await unlink(join(cheminEnvoi("avatars"), nom)).catch(() => {});
    }
    return NextResponse.json({ avatarUrl: null });
  } catch (error) {
    console.error("Erreur suppression avatar:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
