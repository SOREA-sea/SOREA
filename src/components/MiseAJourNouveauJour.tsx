"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { aujourdhuiTexte } from "@/lib/parcoursFilRouge";

// Frame « nouveau jour » : si l'utilisatrice laisse la page ouverte et que minuit passe (dans le fuseau de son
// compte, comme le reste de SOREA via aujourdhuiTexte()), un petit bandeau non bloquant l'invite à mettre à jour
// sa journée (streak, tâches du jour, calendrier). On ne recharge jamais de force : elle choisit le moment.
// Détection : relecture régulière + à chaque retour sur l'onglet (les minuteurs sont ralentis en arrière-plan).
export default function MiseAJourNouveauJour() {
  const [nouveauJour, setNouveauJour] = useState(false);
  // Jour de référence : le jour affiché actuellement. Mis à aujourd'hui à « Plus tard » pour ne pas revenir
  // tout de suite (le bandeau ne réapparaît qu'au prochain changement de jour).
  const jourRef = useRef<string>("");

  useEffect(() => {
    jourRef.current = aujourdhuiTexte();
    const verifier = () => {
      if (aujourdhuiTexte() !== jourRef.current) setNouveauJour(true);
    };
    const surVisibilite = () => {
      if (document.visibilityState === "visible") verifier();
    };
    const id = window.setInterval(verifier, 30000);
    document.addEventListener("visibilitychange", surVisibilite);
    window.addEventListener("focus", verifier);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", surVisibilite);
      window.removeEventListener("focus", verifier);
    };
  }, []);

  if (!nouveauJour) return null;

  const plusTard = () => {
    jourRef.current = aujourdhuiTexte(); // ne pas reproposer avant le prochain changement de jour
    setNouveauJour(false);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-4 z-[120] flex justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto flex items-center gap-3 bg-white rounded-2xl shadow-2xl border border-purple-100 px-4 py-3 w-full max-w-md animate-scale-up">
        <span className="text-2xl shrink-0" aria-hidden="true">🌙</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[var(--color-SOREA-V1)]">Un nouveau jour a commencé</p>
          <p className="text-xs text-[var(--color-Gris1-SOREA)]">
            Mets à jour pour voir ta nouvelle journée (série, tâches du jour, calendrier).
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="shrink-0 rounded-full bg-[var(--color-SOREA-V1)] text-white text-sm font-bold px-4 py-2 hover:opacity-90 transition-opacity cursor-pointer"
        >
          Mettre à jour
        </button>
        <button
          type="button"
          onClick={plusTard}
          aria-label="Plus tard"
          title="Plus tard"
          className="shrink-0 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
