import { NextResponse, type NextRequest } from "next/server";

// Site en ligne mais privé : tant que SITE_PRIVE_MOT_DE_PASSE est défini (chez l'hébergeur), le navigateur demande
// un identifiant et un mot de passe avant d'afficher SOREA, et les moteurs de recherche ne l'indexent pas.
// Pour ouvrir le site au public : supprimer la variable chez l'hébergeur et redéployer. En local, rien ne change.
// Le webhook Stripe reste joignable (Stripe ne connaît pas le mot de passe ; ses appels sont signés).
const PASSAGES_LIBRES = ["/api/payments/webhook"];

// Fichiers « Mot à moi » : privés. Ils passent toujours par /api/fichiers, qui ne les montre qu'à leur propriétaire
// (jamais servis tels quels depuis public, où d'anciens fichiers et la liste des messages sont encore rangés)
const MOT_A_MOI = "/uploads/mot-a-moi/";

function suite(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith(MOT_A_MOI)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/api/fichiers/mot-a-moi/" + pathname.slice(MOT_A_MOI.length), request.url));
}

export function proxy(request: NextRequest) {
  const motDePasse = process.env.SITE_PRIVE_MOT_DE_PASSE;
  if (!motDePasse || PASSAGES_LIBRES.includes(request.nextUrl.pathname)) return suite(request);

  const identifiant = process.env.SITE_PRIVE_IDENTIFIANT || "sorea";
  const entete = request.headers.get("authorization") ?? "";
  if (entete.startsWith("Basic ")) {
    try {
      const [id, ...reste] = atob(entete.slice(6)).split(":");
      if (id === identifiant && reste.join(":") === motDePasse) {
        const reponse = suite(request);
        reponse.headers.set("X-Robots-Tag", "noindex, nofollow");
        return reponse;
      }
    } catch {
      // en-tête illisible : refusé ci-dessous
    }
  }
  return new NextResponse("SOREA arrive bientôt.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="SOREA (acces prive)", charset="UTF-8"',
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
