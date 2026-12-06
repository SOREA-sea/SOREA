"use client";

// Consigne d'un jeu (fenêtre « OK » / « Ne plus afficher ») : message de bienvenue à l'arrivée sur la page, une seule
// fois par jour (elle revient le lendemain, à partir de minuit). « OK » la ferme ; « Ne plus afficher » la masque pour
// toujours. Les deux sont retenus sur le compte (/api/consignes), donc sur tous les appareils.
import { useEffect, useState } from "react";

export type JeuConsigne = "miroir" | "ws" | "ws_bienetre" | "ws_nutrition" | "ws_sport"; // ws : accueil de la roue

// Date du jour à l'heure de l'utilisatrice (AAAA-MM-JJ) : le jour change à minuit chez elle, pas à minuit UTC
function aujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function enregistrer(corps: { jeu: JeuConsigne; vue?: string }) {
  void fetch("/api/consignes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(corps),
  }).catch(() => {});
}

export function useConsigne(jeu: JeuConsigne) {
  // Rien n'est affiché tant que le compte n'a pas répondu : une consigne masquée ou déjà vue aujourd'hui n'apparaît
  // jamais, même un instant
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let annule = false;
    fetch("/api/consignes", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((d: { masquees?: string[]; vues?: Record<string, string> }) => {
        if (annule) return;
        const jour = aujourdhui();
        const afficher = !d.masquees?.includes(jeu) && d.vues?.[jeu] !== jour;
        setVisible(afficher);
        // Affichée : notée tout de suite, elle ne reviendra pas aujourd'hui (rechargement, « M'affirmer », autre appareil)
        if (afficher) enregistrer({ jeu, vue: jour });
      });
    return () => {
      annule = true;
    };
  }, [jeu]);

  const fermer = () => setVisible(false);
  const nePlusAfficher = () => {
    setVisible(false);
    enregistrer({ jeu });
  };
  return { visible, fermer, nePlusAfficher };
}
