import { NextResponse, type NextRequest } from "next/server";

// Site en ligne mais privé : tant que SITE_PRIVE_MOT_DE_PASSE est défini (chez l'hébergeur), une page d'accès aux
// couleurs de SOREA demande le mot de passe avant d'afficher le site. Une fois tapé, un cookie le retient 30 jours
// (il change si le mot de passe change). Les moteurs de recherche n'indexent rien.
// Pour ouvrir le site au public : supprimer la variable chez l'hébergeur et redéployer. En local, rien ne change.
//
// Passent sans mot de passe :
// - le webhook Stripe (Stripe ne connaît pas le mot de passe ; ses appels sont signés) ;
// - les fichiers publics (images, polices, sons, scripts de Next) : ce sont des ressources du site, sans données
//   personnelles, et Next les relit lui-même en interne sans cookie (optimisation des images). Les fichiers
//   « Mot à moi », eux, restent réservés à leur propriétaire (voir suite()).
const PASSAGES_LIBRES = ["/api/payments/webhook"];
const CHEMIN_ACCES = "/acces-prive";
const COOKIE = "sorea_acces_prive";
const DUREE = 30 * 24 * 60 * 60; // 30 jours, en secondes

// Fichiers « Mot à moi » : privés. Ils passent toujours par /api/fichiers, qui ne les montre qu'à leur propriétaire
// (jamais servis tels quels depuis public, où d'anciens fichiers et la liste des messages sont encore rangés)
const MOT_A_MOI = "/uploads/mot-a-moi/";

function suite(request: NextRequest, prive = false) {
  const { pathname } = request.nextUrl;
  const reponse = pathname.startsWith(MOT_A_MOI)
    ? NextResponse.rewrite(new URL("/api/fichiers/mot-a-moi/" + pathname.slice(MOT_A_MOI.length), request.url))
    : NextResponse.next();
  if (prive) reponse.headers.set("X-Robots-Tag", "noindex, nofollow");
  return reponse;
}

// Fichier public : chemin avec une extension (/image.png, /_next/static/…), hors fichiers « Mot à moi »
const fichierPublic = (chemin: string) =>
  chemin.startsWith("/_next/") || (/\.[a-z0-9]{2,5}$/i.test(chemin) && !chemin.startsWith(MOT_A_MOI));

// Valeur du cookie : empreinte du mot de passe (le mot de passe lui-même n'est jamais dans le navigateur)
async function empreinte(motDePasse: string) {
  const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("sorea-acces:" + motDePasse));
  return Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, "0")).join("");
}

// Page de retour après l'accès : un chemin du site seulement (jamais une autre adresse)
function retourSur(valeur: unknown) {
  const v = typeof valeur === "string" ? valeur : "/";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/";
}

const echapper = (t: string) =>
  t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function pageAcces(retour: string, erreur: boolean) {
  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>SOREA arrive bientôt</title>
<style>
  *{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:linear-gradient(135deg,#f5ecff,#e8dcff 55%,#fde8f3);color:#2b1a3d;padding:24px}
  main{background:#fff;border-radius:24px;box-shadow:0 20px 60px rgba(106,24,164,.15);padding:40px 32px;width:100%;max-width:400px;text-align:center}
  h1{margin:0 0 8px;font-size:30px;letter-spacing:.25em;color:#6A18A4}p{margin:0 0 24px;color:#5c4a70;line-height:1.5}
  label{display:block;text-align:left;font-size:14px;font-weight:600;margin-bottom:8px;color:#4b2a6b}
  input{width:100%;padding:14px 16px;border:1.5px solid #cdb6ec;border-radius:12px;font-size:16px;outline:none}
  input:focus{border-color:#7F4DC5;box-shadow:0 0 0 3px rgba(127,77,197,.15)}
  button{margin-top:20px;width:100%;padding:14px;border:0;border-radius:999px;background:#6A18A4;color:#fff;font-size:16px;font-weight:700;cursor:pointer}
  button:hover{background:#5a1290}.erreur{margin:12px 0 0;color:#b4235a;font-size:14px}
</style></head>
<body><main>
  <h1>SOREA</h1>
  <p>Ta bulle de sérénité se prépare.<br>Cet espace est encore privé : entre le mot de passe qu'on t'a confié.</p>
  <form method="post" action="${CHEMIN_ACCES}">
    <input type="hidden" name="retour" value="${echapper(retour)}">
    <label for="mdp">Mot de passe</label>
    <input id="mdp" name="mot_de_passe" type="password" autocomplete="current-password" required autofocus>
    ${erreur ? '<p class="erreur" role="alert">Ce mot de passe ne correspond pas. Réessaie 💜</p>' : ""}
    <button type="submit">Entrer</button>
  </form>
</main></body></html>`;
  return new NextResponse(html, {
    status: 401,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" },
  });
}

export async function proxy(request: NextRequest) {
  const motDePasse = process.env.SITE_PRIVE_MOT_DE_PASSE;
  const { pathname, search } = request.nextUrl;
  if (!motDePasse || PASSAGES_LIBRES.includes(pathname)) return suite(request);
  if (fichierPublic(pathname)) return suite(request, true);

  const attendu = await empreinte(motDePasse);

  // Envoi du formulaire d'accès
  if (pathname === CHEMIN_ACCES && request.method === "POST") {
    const donnees = await request.formData().catch(() => null);
    const retour = retourSur(donnees?.get("retour"));
    const tape = donnees?.get("mot_de_passe");
    if (typeof tape !== "string" || (await empreinte(tape)) !== attendu) {
      await new Promise((r) => setTimeout(r, 800)); // freine les essais en série
      return pageAcces(retour, true);
    }
    const reponse = NextResponse.redirect(new URL(retour, request.url), 303);
    reponse.cookies.set(COOKIE, attendu, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: DUREE,
    });
    return reponse;
  }

  if (request.cookies.get(COOKIE)?.value === attendu) {
    if (pathname === CHEMIN_ACCES) return NextResponse.redirect(new URL("/", request.url), 303);
    return suite(request, true);
  }

  // Pas encore d'accès : la page d'accès pour une page du site, un simple refus pour le reste (API…)
  const accepteHtml = (request.headers.get("accept") ?? "").includes("text/html");
  if (request.method === "GET" && accepteHtml) {
    return pageAcces(pathname === CHEMIN_ACCES ? "/" : pathname + search, false);
  }
  return new NextResponse("Accès privé", {
    status: 401,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" },
  });
}
