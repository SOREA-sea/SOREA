import path from "path";

// Dossier des fichiers envoyés par les utilisatrices (avatars, Mot à moi). En local : public/uploads (servis
// directement). En ligne : UPLOADS_DIR pointe vers le disque permanent de l'hébergeur (ex. /data/uploads), hors
// de public ; ils sont alors servis par /api/fichiers (voir la réécriture /uploads/... dans next.config.ts).
export const DOSSIER_ENVOIS = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(process.cwd(), "public", "uploads");

export const cheminEnvoi = (...parties: string[]) => path.join(DOSSIER_ENVOIS, ...parties);
