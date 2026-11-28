"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import FrameAbonnement from "@/components/FrameAbonnement";
import { abonnementBloque } from "@/lib/regleAbonnement";

// Pages réservées aux abonnés (hors /dashboard, déjà protégé par son propre layout).
// Une adresse protège aussi tout ce qui est en dessous : "/wheel" protège "/wheel/bien-etre".
const PAGES_PROTEGEES = [
  "/Wheel-Spinner", 
  "/Wheel-Spinner/BienEtre",
  "/Wheel-Spinner/Nutrition",
  "/Wheel-Spinner/Sport",
  "/mirror/miroir",
  "/mirror/welcomemirror",
  "/visualization/visualisation",
  "/visualization/welcomevisualization",
  "/suivi",
];

export default function GardeAbonnementGlobal() {
  const pathname = usePathname();
  const [essaiTermine, setEssaiTermine] = useState(false);

  const protegee = PAGES_PROTEGEES.some((p) => pathname === p || pathname.startsWith(p + "/"));

  useEffect(() => {
    if (!protegee) {
      setEssaiTermine(false);
      return;
    }
    let annule = false;
    fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (annule) return;
        // Le calendrier (/suivi) et les jeux n'ont pas la même règle pour les coachs (regleAbonnement.ts)
        const zone = pathname === "/suivi" || pathname.startsWith("/suivi/") ? "suivi" : "jeux";
        setEssaiTermine(abonnementBloque(data?.user, zone));
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [protegee, pathname]);

  if (!protegee || !essaiTermine) return null;
  return <FrameAbonnement />;
}