import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";

// « Mon parcours » (barre latérale de l'espace personnel) : le chemin parcouru avec le Fil Rouge.
// Médailles : une par série de 7 jours réussie (MedalYes), comptées en base, donc les mêmes sur tous les appareils.

// Marges sur les côtés : identiques aux autres pages de l'espace (16 px sur téléphone, jusqu'à 48 px)
const MARGE = "clamp(16px, 4vw, 48px)";

export default async function MonParcoursPage() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sorea_session")?.value;
  const session = sessionId ? await prisma.userSession.findUnique({ where: { id: sessionId } }) : null;
  if (!session) redirect("/login");

  const medailles = await prisma.filRougeMedaille.count({ where: { userId: session.userId } });
  // Son plus grand rêve (donné à l'inscription) : titre centré de la page (lu en SQL : colonne récente)
  const [ligne] = await prisma.$queryRaw<{ plusGrandReve: string | null }[]>`
    SELECT "plusGrandReve" FROM "User" WHERE id = ${session.userId}`;
  const reve = ligne?.plusGrandReve?.trim() || null;
  // Texte lu au survol et par les lecteurs d'écran
  const libelle =
    medailles === 0
      ? "Aucune médaille pour l'instant : réussis une série de 7 jours pour gagner ta première"
      : `${medailles} ${medailles > 1 ? "médailles gagnées (séries" : "médaille gagnée (série"} de 7 jours réussie${medailles > 1 ? "s" : ""})`;

  return (
    <div className="space-y-6 pt-20 pb-12" style={{ paddingLeft: MARGE, paddingRight: MARGE }}>
      <header>
        <h1 className="text-3xl font-black section-title">Mon parcours</h1>
        <p className="text-foreground/60 mt-2">Retrouve ici le chemin parcouru avec ton Fil Rouge.</p>
      </header>

      {/* Son plus grand rêve, en titre centré */}
      {reve && (
        <h2
          className="text-center text-3xl sm:text-4xl font-bold text-[#7F4DC5] py-4 break-words"
          style={{ fontFamily: "Boska, serif" }}
        >
          {reve}
        </h2>
      )}

      {/* Médailles du Fil Rouge : l'image à gauche, le nombre à droite */}
      <div
        className="glass-panel rounded-3xl px-6 py-4 inline-flex items-center gap-4"
        title={libelle}
        aria-label={libelle}
        role="img"
      >
        <img src="/image_icone/MedalYes.svg" alt="" className="w-14 h-14 object-contain shrink-0" />
        <span className="text-4xl font-black text-[#7F4DC5] leading-none">{medailles}</span>
      </div>
    </div>
  );
}
