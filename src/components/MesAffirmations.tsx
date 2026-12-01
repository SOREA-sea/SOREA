"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, ListChecks, Repeat, Check } from "lucide-react";
import { AFFIRMATIONS_PAR_DEFAUT, type AffirmationCard } from "@/components/AffirmationGallery";

// Fenêtre « Mes affirmations » (onglet Bien-être de la to-do du calendrier, clic sur le miroir).
// Mêmes affirmations et même favori que la galerie du Miroir (AffirmationGallery) : mêmes clés du navigateur.
// Un clic sur une carte propose « Todo-List » ou « Quotidien » (liens à brancher plus tard).
export default function MesAffirmations({
  onFermer,
  couleurQuotidien,
  onAjouter,
  rubriqueDe,
}: {
  onFermer: () => void;
  // Couleur du mot « Quotidien » : celle des numéros du calendrier pour la couleur choisie avec la palette
  couleurQuotidien: string;
  // Ajoute une tâche « … » + titre de la affirmation dans la Todo-List du jour ou dans le Quotidien
  onAjouter: (cible: "todo" | "quotidien", titre: string) => void;
  // Rubrique où se trouve déjà la tâche de cette affirmation (null : ajoutée nulle part, ou supprimée)
  rubriqueDe: (titre: string) => "todo" | "quotidien" | null;
}) {
  const [affirmations] = useState<AffirmationCard[]>(() => {
    const saved = localStorage.getItem("sorea_affirmations");
    return saved ? JSON.parse(saved) : AFFIRMATIONS_PAR_DEFAUT;
  });

  // Favori unique, partagé avec la galerie (par défaut : la première carte)
  const [favoriteId, setFavoriteId] = useState<string | null>(() => {
    const saved = localStorage.getItem("sorea_affirmations_favorites");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed[0]) return parsed[0];
      if (parsed) return parsed;
    }
    return affirmationsInitiales()[0]?.id ?? null;
  });

  const choisirFavori = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    // Un favori reste toujours actif : recliquer dessus ne l'enlève pas
    if (favoriteId === id) return;
    setFavoriteId(id);
    localStorage.setItem("sorea_affirmations_favorites", JSON.stringify([id]));
  };

  const [menuOuvert, setMenuOuvert] = useState<string | null>(null);

  // Un clic ailleurs ferme le menu de la carte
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
      aria-labelledby="mes-affirmations-titre"
    >
      <div
        className="bg-white w-full max-w-4xl shadow-2xl border border-purple-100 flex flex-col gap-6 relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white z-20 flex items-center justify-between border-b border-purple-100 pt-8 px-8 pb-4">
          <h2 id="mes-affirmations-titre" className="text-2xl font-bold text-gray-900">Mes affirmations</h2>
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
          {affirmations.length === 0 ? (
            <p className="text-gray-400 text-sm py-8 italic w-full text-center">Aucune affirmation dans ta galerie.</p>
          ) : (
            affirmations.map((card) => (
              <div key={card.id} className="relative">
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOuvert(menuOuvert === card.id ? null : card.id);
                  }}
                  className="w-48 h-48 rounded-2xl bg-purple-50 border border-purple-200 p-4 flex flex-col items-center justify-center text-center shadow-sm cursor-pointer hover:bg-purple-100 transition-all relative gap-2 group"
                >
                  {/* Rubrique où se trouve la tâche (en haut à droite), comme dans « Mes défis » */}
                  {rubriqueDe(card.title) && (
                    <span
                      className="absolute rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-sm"
                      style={{ top: 8, right: 8, zIndex: 30, color: rubriqueDe(card.title) === "quotidien" ? couleurQuotidien : "#7F4DC5" }}
                    >
                      {rubriqueDe(card.title) === "quotidien" ? "Quotidien" : "Todo-List"}
                    </span>
                  )}
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-sm font-bold text-purple-950">{card.title}</span>
                    <button
                      type="button"
                      onClick={(e) => choisirFavori(card.id, e)}
                      aria-label={favoriteId === card.id ? "Affirmation favorite" : "Mettre en favori"}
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
                  <span className="text-xs font-medium text-purple-800 italic line-clamp-3 whitespace-pre-line text-left w-full px-2">
                    &quot;{card.text}&quot;
                  </span>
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
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

// Affirmations de la galerie au moment de l'ouverture (pour choisir le favori par défaut)
function affirmationsInitiales(): AffirmationCard[] {
  const saved = localStorage.getItem("sorea_affirmations");
  return saved ? JSON.parse(saved) : AFFIRMATIONS_PAR_DEFAUT;
}
