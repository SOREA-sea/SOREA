"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import CarteDefi, { FOND_CARTE, type CategorieCarteDefi } from "@/components/CarteDefi";
import { themesData as themesBienEtre } from "@/components/WheelSpinnerBienEtre";
import { themesData as themesNutrition } from "@/components/WheelSpinnerNutrition";
import { themesData as themesSport } from "@/components/WheelSpinnerSport";

// Défi d'une roue tel qu'il est enregistré dans la Todo-List (« Thème : défi » ou « Thème : raison »)
export type TacheDefi = {
  text: string;
  category?: CategorieCarteDefi;
  themeName?: string;
  impossible?: boolean; // « Je ne peux pas le faire » : le texte après « : » est la raison, pas le défi
  defi?: string; // défi d'origine d'un « Je ne peux pas le faire »
};

const THEMES_ROUE: Record<CategorieCarteDefi, typeof themesBienEtre> = {
  "bien-etre": themesBienEtre,
  nutrition: themesNutrition,
  sport: themesSport,
};

// Clic sur un défi de roue dans la Todo-List : la card du défi (exactement celle de la roue, composant CarteDefi)
// s'affiche devant la to-do. Un clic à côté ou Échap la referme.
export default function CarteDefiRoue({ tache, onFermer }: { tache: TacheDefi; onFermer: () => void }) {
  // Échap ferme cette card seulement (pas la fenêtre des tâches en dessous) : écouté en premier, puis arrêté
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onFermer();
    };
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  }, [onFermer]);

  const categorie = tache.category ?? "bien-etre";
  const coupure = tache.text.indexOf(" : ");
  const nomTheme = tache.themeName ?? (coupure === -1 ? tache.text : tache.text.slice(0, coupure));
  const theme = THEMES_ROUE[categorie].find((t) => t.name === nomTheme);
  const defiDuJour = tache.impossible ? tache.defi : coupure === -1 ? undefined : tache.text.slice(coupure + 3);

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      style={{ zIndex: 1000 }}
      onClick={onFermer}
      role="dialog"
      aria-modal="true"
      aria-label={`Défi ${nomTheme}`}
    >
      {/* Même largeur que la colonne de la card sur la page de la roue */}
      <div className="w-[320px] max-w-full" onClick={(e) => e.stopPropagation()}>
        <CarteDefi
          categorie={categorie}
          iconPath={theme?.iconPath}
          nom={nomTheme}
          description={theme?.desc}
          defiDuJour={defiDuJour}
          objectifs={theme?.objectifs ?? []}
          fond={FOND_CARTE[categorie].fond}
          bulle={FOND_CARTE[categorie].bulle}
        />
      </div>
    </div>,
    document.body
  );
}
