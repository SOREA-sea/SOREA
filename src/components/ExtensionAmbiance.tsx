"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useAmbianceOptionnelle } from "@/components/AmbianceProvider";

// Place de l'extension sous la navbar, à droite ; le témoin du Fil Rouge se met à sa gauche quand elle est là
export const EXTENSION_HAUT = 92;
export const EXTENSION_DROITE = 46; /* aligné sur la marge droite de la navbar (padding 46px) : ne dépasse pas à droite */
export const EXTENSION_TAILLE = 42;
export const EXTENSION_ECART = 12;

// Vrai quand l'extension du fond sonore est affichée (membre connectée qui l'a installée)
export function useExtensionAmbianceVisible() {
  const ambiance = useAmbianceOptionnelle();
  return !!ambiance && ambiance.connecte && ambiance.fond.extension;
}

// Extension du fond sonore : un bouton rond qui l'active ou le coupe, sans passer par « Mon compte »
export default function ExtensionAmbiance() {
  const ambiance = useAmbianceOptionnelle();
  const visible = useExtensionAmbianceVisible();
  if (!ambiance || !visible) return null;
  const { fond, changerFond } = ambiance;
  const libelle = fond.actif ? "Couper le fond sonore" : "Activer le fond sonore";

  return (
    <button
      type="button"
      onClick={() => changerFond({ actif: !fond.actif })}
      title={libelle}
      aria-label={libelle}
      aria-pressed={fond.actif}
      className="fixed flex items-center justify-center rounded-full bg-white/90 backdrop-blur shadow-lg border border-purple-100 cursor-pointer hover:scale-105 transition-transform"
      style={{
        top: EXTENSION_HAUT,
        right: EXTENSION_DROITE,
        width: EXTENSION_TAILLE,
        height: EXTENSION_TAILLE,
        zIndex: 45,
        color: fond.actif ? "var(--color-SOREA-V1)" : "#9CA3AF",
      }}
    >
      {fond.actif ? <Volume2 size={22} /> : <VolumeX size={22} />}
    </button>
  );
}
