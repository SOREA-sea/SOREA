import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../middleware/auth";
import { DOSSIER_ENVOIS } from "@/lib/dossierEnvois";

// Sert les fichiers envoyés (/uploads/... est réécrit vers ici quand ils ne sont pas dans public, c'est-à-dire en
// ligne). Les fichiers « Mot à moi » ne sont montrés qu'à leur propriétaire ; la liste des messages, jamais.
const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4",
  ".webm": "video/webm", ".mp4": "video/mp4", ".mov": "video/quicktime",
};

const introuvable = () => new NextResponse("Introuvable", { status: 404 });

export async function GET(_req: Request, { params }: { params: Promise<{ chemin: string[] }> }) {
  const { chemin } = await params;
  const fichier = path.resolve(DOSSIER_ENVOIS, ...chemin);
  // Pas de sortie du dossier (../), pas de fichier de données
  if (!fichier.startsWith(DOSSIER_ENVOIS + path.sep) || path.extname(fichier).toLowerCase() === ".json") return introuvable();

  if (chemin[0] === "mot-a-moi") {
    const user = await getUserFromRequest();
    if (!user || chemin[1] !== String(user.id)) return introuvable();
  }

  try {
    const contenu = await readFile(fichier);
    return new NextResponse(new Uint8Array(contenu), {
      headers: {
        "Content-Type": TYPES[path.extname(fichier).toLowerCase()] ?? "application/octet-stream",
        "Cache-Control": chemin[0] === "mot-a-moi" ? "private, no-store" : "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return introuvable();
  }
}
