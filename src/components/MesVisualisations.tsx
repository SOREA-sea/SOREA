"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, ListChecks, Repeat, Check } from "lucide-react";
import { PELLICULES_PAR_DEFAUT, type VisualisationCard } from "@/components/VisualisationGallery";

// Pellicules de l'album au moment de l'ouverture
const lirePellicules = (): VisualisationCard[] => {
  const saved = localStorage.getItem("sorea_visualisation_pellicules");
  return saved ? JSON.parse(saved) : PELLICULES_PAR_DEFAUT;
};

// Fenêtre « Mes visualisations » (onglet Bien-être de la to-do du calendrier, clic sur l'appareil photo).
// Mêmes pellicules (rubrique Album) et même favori que VisualisationGallery : mêmes clés du navigateur.
// Un clic sur une pellicule propose « Todo-List » ou « Quotidien » (liens à brancher plus tard).
export default function MesVisualisations({
  onFermer,
  couleurQuotidien,
  onAjouter,
  rubriqueDe,
}: {
  onFermer: () => void;
  // Couleur du mot « Quotidien » : celle des numéros du calendrier pour la couleur choisie avec la palette
  couleurQuotidien: string;
  // Ajoute une tâche « … » + titre de la pellicule dans la Todo-List du jour ou dans le Quotidien
  onAjouter: (cible: "todo" | "quotidien", titre: string) => void;
  // Rubrique où se trouve déjà la tâche de cette pellicule (null : ajoutée nulle part, ou supprimée)
  rubriqueDe: (titre: string) => "todo" | "quotidien" | null;
}) {
  const [pellicules] = useState<VisualisationCard[]>(lirePellicules);

  // Favori unique, partagé avec la galerie (par défaut : la première pellicule)
  const [favoriteId, setFavoriteId] = useState<string | null>(() => {
    const saved = localStorage.getItem("sorea_visualisation_favorites");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed[0]) return parsed[0];
      if (parsed) return parsed;
    }
    return lirePellicules()[0]?.id ?? null;
  });

  const choisirFavori = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    // Un favori reste toujours actif : recliquer dessus ne l'enlève pas
    if (favoriteId === id) return;
    setFavoriteId(id);
    localStorage.setItem("sorea_visualisation_favorites", JSON.stringify([id]));
  };

  const [menuOuvert, setMenuOuvert] = useState<string | null>(null);

  // Un clic ailleurs ferme le menu de la pellicule
  useEffect(() => {
    if (menuOuvert === null) return;
    const fermer = () => setMenuOuvert(null);
    document.addEventListener("click", fermer);
    return () => document.removeEventListener("click", fermer);
  }, [menuOuvert]);

  // Échap ferme cette fenêtre seulement (pas la fenêtre des tâches en dessous) : écouté en premier, puis arrêté
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onFermer();
    };
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  }, [onFermer]);

  // Rendue dans <body>, au-dessus de la fenêtre des tâches du calendrier
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      style={{ zIndex: 1000 }}
      onClick={onFermer}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mes-visualisations-titre"
    >
      <div
        className="bg-white w-full max-w-4xl shadow-2xl border border-purple-100 flex flex-col gap-6 relative max-h-[90vh] overflow-y-auto rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white z-30 flex items-center justify-between border-b border-purple-100 pt-8 px-8 pb-4">
          <h2 id="mes-visualisations-titre" className="text-2xl font-bold text-gray-900">Mes visualisations</h2>
          <button
            type="button"
            onClick={onFermer}
            aria-label="Fermer"
            className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-900 cursor-pointer"
          >
            <X size={24} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-8 pt-4 w-full">
          {pellicules.length === 0 ? (
            <p className="text-gray-400 text-sm py-8 italic w-full text-center">Aucune pellicule dans ton album.</p>
          ) : (
            pellicules.map((card) => {
              const premiere = card.images[0];
              return (
                <div key={card.id} className="relative">
                  {/* Pellicule, comme dans l'album */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOuvert(menuOuvert === card.id ? null : card.id);
                    }}
                    className="relative w-48 h-56 flex flex-col items-center justify-start cursor-pointer hover:scale-105 transition-transform group"
                  >
                    {/* Rubrique où se trouve la tâche (en haut à droite), comme dans « Mes défis » */}
                    {rubriqueDe(card.title) && (
                      <span
                        className="absolute rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-sm"
                        style={{ top: 36, right: 6, zIndex: 30, color: rubriqueDe(card.title) === "quotidien" ? couleurQuotidien : "#7F4DC5" }}
                      >
                        {rubriqueDe(card.title) === "quotidien" ? "Quotidien" : "Todo-List"}
                      </span>
                    )}
                    <div className="flex items-center justify-center gap-1.5 mb-2 z-10">
                      <span className="text-sm font-bold text-purple-950 text-center">{card.title}</span>
                      <button
                        type="button"
                        onClick={(e) => choisirFavori(card.id, e)}
                        aria-label={favoriteId === card.id ? "Pellicule favorite" : "Mettre en favori"}
                        className={`transition-opacity cursor-pointer ${
                          favoriteId === card.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        <img
                          src={favoriteId === card.id ? "/image_icone/FavoritesYes.svg" : "/image_icone/FavoritesNo.svg"}
                          alt=""
                          className="w-5 h-5 object-contain"
                        />
                      </button>
                    </div>

                    <div className="relative w-full h-44 flex items-center justify-center">
                      <img
                        src="/image_Design-SOREA/Pellicule.svg"
                        alt=""
                        className="absolute inset-0 w-full h-full object-contain z-10 drop-shadow-md"
                      />
                      <div className="relative z-20 w-[62%] h-[75%] overflow-hidden flex items-center justify-center bg-black/10">
                        {premiere ? (
                          <img
                            src={typeof premiere === "string" ? premiere : premiere.url}
                            alt={card.title}
                            className="w-full h-full object-contain"
                            style={
                              typeof premiere !== "string" && premiere.transform
                                ? {
                                    transform: `translate(${premiere.transform.x * 0.3}px, ${premiere.transform.y * 0.3}px) scale(${premiere.transform.scale})`,
                                  }
                                : undefined
                            }
                          />
                        ) : (
                          <div className="w-full h-full bg-purple-100/60 flex items-center justify-center text-[10px] text-purple-400 font-semibold">
                            Vide
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {menuOuvert === card.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-2 right-2 bg-white rounded-xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 z-20 w-44 animate-scale-up"
                    >
                      {/* La rubrique où se trouve la tâche est sélectionnée ; aucune si elle n'est nulle part */}
                      {([
                        { cible: "todo" as const, libelle: "Todo-List", icone: <ListChecks size={14} /> },
                        { cible: "quotidien" as const, libelle: "Quotidien", icone: <Repeat size={14} /> },
                      ]).map((choix) => {
                        const actif = rubriqueDe(card.title) === choix.cible;
                        return (
                          <button
                            key={choix.cible}
                            type="button"
                            aria-pressed={actif}
                            onClick={() => (actif ? setMenuOuvert(null) : onAjouter(choix.cible, card.title))}
                            className={`flex items-center gap-2 text-xs p-2 rounded-lg transition-colors text-left cursor-pointer ${
                              actif ? "bg-purple-100 text-[#7F4DC5] font-bold" : "font-semibold text-gray-700 hover:text-[#8B47FF] hover:bg-purple-50"
                            }`}
                          >
                            {choix.icone} {choix.libelle}
                            {actif && <Check size={14} className="ml-auto" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
