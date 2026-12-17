"use client";

import { useEffect, useRef } from "react";

// Petite fenêtre affichée quand la Boucle est activée (Miroir, Visualisation) : comment l'arrêter, et, pendant un
// Fil Rouge, que le jeu ne sera terminé qu'une fois la boucle désactivée. Elle se ferme seule après quelques
// secondes, ou avec « Compris ».

const DUREE_AFFICHAGE = 9000; // ms

type Props = {
  quoi: string; // ce qui continue sans fin : « tes affirmations », « tes images »
  filRouge: boolean; // le jeu est l'étape à faire d'un Fil Rouge
  onFermer: () => void;
  className?: string; // position
};

export default function BulleBoucle({ quoi, filRouge, onFermer, className = "" }: Props) {
  // Fermeture automatique (le minuteur ne repart pas à chaque nouvel affichage de la page)
  const fermerRef = useRef(onFermer);
  useEffect(() => {
    fermerRef.current = onFermer;
  });
  useEffect(() => {
    const t = setTimeout(() => fermerRef.current(), DUREE_AFFICHAGE);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      role="status"
      className={`bg-white rounded-2xl border border-purple-200 shadow-xl p-4 text-left ${className}`}
    >
      <p className="text-sm font-bold text-[var(--color-SOREA-V1)]">Boucle activée</p>
      <p className="text-xs text-gray-700 mt-1 leading-relaxed">
        {`${quoi.charAt(0).toUpperCase() + quoi.slice(1)} continuent sans fin. Reclique sur l'icône de la boucle pour l'arrêter.`}
      </p>
      {filRouge && (
        <p className="text-xs text-gray-700 mt-2 leading-relaxed">
          <span className="font-semibold text-SOREA-V1">Fil Rouge :</span> ce jeu se terminera quand tu
          désactiveras la boucle.
        </p>
      )}
      <button
        type="button"
        onClick={onFermer}
        className="mt-3 w-full rounded-xl bg-SOREA-V1 text-white text-xs font-bold py-2 hover:bg-[#7535e6] transition-colors cursor-pointer"
      >
        Compris
      </button>
    </div>
  );
}
