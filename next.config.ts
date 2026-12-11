import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fichiers envoyés par les utilisatrices : servis depuis public/uploads s'ils y sont (en local), sinon depuis le
  // disque permanent de l'hébergeur par /api/fichiers (voir src/lib/dossierEnvois.ts)
  async rewrites() {
    return { beforeFiles: [], afterFiles: [], fallback: [{ source: "/uploads/:chemin*", destination: "/api/fichiers/:chemin*" }] };
  },
};

export default nextConfig;
