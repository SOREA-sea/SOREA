import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fichiers envoyés par les utilisatrices : servis depuis public/uploads s'ils y sont (en local), sinon depuis le
  // disque permanent de l'hébergeur par /api/fichiers (voir src/lib/dossierEnvois.ts)
  async rewrites() {
    return { beforeFiles: [], afterFiles: [], fallback: [{ source: "/uploads/:chemin*", destination: "/api/fichiers/:chemin*" }] };
  },

  // En-têtes de sécurité appliqués à toutes les pages (durcissement du navigateur).
  // HSTS n'a d'effet qu'en HTTPS : ignoré en local, actif sur Railway.
  async headers() {
    return [
      {
        source: "/:chemin*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
