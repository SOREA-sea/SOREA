"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { jeuAFaireDansFilRouge } from "./boucleJeu";

// Roues Sport et Nutrition pendant la routine d'un Fil Rouge (en série ou non) : seule la roue Bien-être compte pour
// l'étape « roue ». Même en tapant l'adresse de la roue, l'utilisatrice revient à la page des roues, où Sport et
// Nutrition sont verrouillées avec leur info-bulle « bientôt disponible ».
export function useGardeRoueFilRouge() {
  const router = useRouter();
  useEffect(() => {
    if (jeuAFaireDansFilRouge("roue")) router.replace("/Wheel-Spinner");
  }, [router]);
}
