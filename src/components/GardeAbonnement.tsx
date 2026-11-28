"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import FrameAbonnement from "@/components/FrameAbonnement";

// Frame d'abonnement de l'espace personnel (/dashboard) :
// - essaiTermine : l'abonnement est requis dans l'espace (membre dont l'essai est fini) : la frame bloque l'écran ;
// - ?abonnement=requis : arrivée depuis un jeu réservé aux abonnés (cas d'un coach, libre dans son espace) :
//   la frame s'ouvre, et la croix la ferme pour revenir à l'espace.
export default function GardeAbonnement({ essaiTermine }: { essaiTermine: boolean }) {
  const parametres = useSearchParams();
  const [fermee, setFermee] = useState(false);

  if (essaiTermine) return <FrameAbonnement />;

  if (parametres.get("abonnement") === "requis" && !fermee) {
    return (
      <FrameAbonnement
        onClose={() => {
          setFermee(true);
          // Retire ?abonnement=requis de l'adresse, sans recharger la page
          window.history.replaceState(null, "", window.location.pathname);
        }}
      />
    );
  }
  return null;
}
