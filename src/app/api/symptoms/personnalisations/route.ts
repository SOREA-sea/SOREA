import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { utilisateurConnecte } from "@/lib/utilisateurConnecte";
import { aConsentiSante, refusSansConsentement } from "@/lib/consentementSante";

// Humeurs et symptômes physiques personnalisés (champ « Autre... » des onglets Humeur et Symptôme physique
// du calendrier). Propres au compte : ils restent après un rafraîchissement, une déconnexion ou sur un autre appareil.
// Données de santé : lues et enregistrées seulement avec le consentement en cours.

const MAX_ELEMENTS = 50;
const MAX_LONGUEUR = 60;

function lireListe(json: string | null): string[] {
  if (!json) return [];
  try {
    const valeur = JSON.parse(json);
    return Array.isArray(valeur) ? valeur.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

// Nettoyage : textes non vides, sans doublon, longueur et nombre limités
function nettoyer(valeur: unknown): string[] | null {
  if (!Array.isArray(valeur)) return null;
  const propres: string[] = [];
  for (const v of valeur) {
    if (typeof v !== "string") continue;
    const t = v.trim().slice(0, MAX_LONGUEUR);
    if (t && !propres.includes(t)) propres.push(t);
  }
  return propres.slice(0, MAX_ELEMENTS);
}

export async function GET() {
  const user = await utilisateurConnecte();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!(await aConsentiSante(user.id))) {
    return NextResponse.json({ humeurs: [], symptomes: [], consentementRequis: true });
  }
  return NextResponse.json({
    humeurs: lireListe(user.customMoods),
    symptomes: lireListe(user.customPhysicalSymptoms),
  });
}

// Corps : { humeurs?: string[], symptomes?: string[] } (une liste absente reste inchangée)
export async function PUT(req: Request) {
  const user = await utilisateurConnecte();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!(await aConsentiSante(user.id))) return refusSansConsentement();

  const body = await req.json().catch(() => null);
  const humeurs = body && "humeurs" in body ? nettoyer(body.humeurs) : undefined;
  const symptomes = body && "symptomes" in body ? nettoyer(body.symptomes) : undefined;
  if (humeurs === null || symptomes === null || (humeurs === undefined && symptomes === undefined)) {
    return NextResponse.json({ error: "Listes invalides." }, { status: 400 });
  }

  const maj = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(humeurs !== undefined && { customMoods: JSON.stringify(humeurs) }),
      ...(symptomes !== undefined && { customPhysicalSymptoms: JSON.stringify(symptomes) }),
    },
    select: { customMoods: true, customPhysicalSymptoms: true },
  });
  return NextResponse.json({
    humeurs: lireListe(maj.customMoods),
    symptomes: lireListe(maj.customPhysicalSymptoms),
  });
}
