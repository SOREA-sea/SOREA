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
  // Abonnement confirmé au retour du paiement : on revérifie l'accès (la fenêtre d'abonnement disparaît)
  const [verification, setVerification] = useState(0);

  // Retour du paiement Stripe (?abonnement=ok&session_id=...) : on confirme l'abonnement directement auprès
  // de Stripe (sans attendre le webhook), puis on nettoie l'adresse
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idPaiement = params.get("session_id");
    if (params.get("abonnement") !== "ok" || !idPaiement) return;
    fetch("/api/billing/confirmer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ sessionId: idPaiement }),
    })
      .catch(() => {})
      .finally(() => {
        params.delete("abonnement");
        params.delete("session_id");
        const reste = params.toString();
        window.history.replaceState({}, "", window.location.pathname + (reste ? `?${reste}` : ""));
        setVerification((v) => v + 1);
      });
  }, []);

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
  }, [protegee, pathname, verification]);

  if (!protegee || !essaiTermine) return null;
  return <FrameAbonnement />;
}