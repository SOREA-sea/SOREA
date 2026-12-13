"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, ListChecks, Repeat, Check } from "lucide-react";

export type CategorieRoue = "bien-etre" | "sport" | "nutrition";
export type RubriqueTache = "todo" | "quotidien";
// filRougeDefi : défi tiré pendant la routine d'un Fil Rouge, qui se fait le jour même (jamais au Quotidien)
export type DefiRoue = { id: string; text: string; completed: boolean; filRougeDefi?: { titre: string } };

// Même fond que les défis de chaque roue dans la Todo-List du calendrier
const FOND_CATEGORIE: Record<CategorieRoue, string> = {
  "bien-etre": "rgba(139, 71, 255, 0.15)",
  sport: "#CEFFFD",
  nutrition: "#FFE8F7",
};

// Fenêtre « Mes défis … » (onglet Bien-être de la to-do, clic sur une tête de roue) : les défis « C'est parti ! »
// de cette roue pour le jour ouvert, et ceux placés dans le Quotidien. Un clic sur un défi ouvre le menu
// « Todo-List / Quotidien » : la rubrique où il se trouve est sélectionnée, l'autre le déplace.
export default function MesDefisRoue({
  nom,
  image,
  categorie,
  dateAffichee,
  defis,
  onDeplacer,
  onFermer,
  couleurQuotidien,
}: {
  nom: string;
  image: string;
  categorie: CategorieRoue;
  dateAffichee: string; // « JJ/MM/AAAA »
  defis: { defi: DefiRoue; rubrique: RubriqueTache }[];
  onDeplacer: (defi: DefiRoue, depuis: RubriqueTache, vers: RubriqueTache) => void;
  onFermer: () => void;
  // Couleur du mot « Quotidien » : celle des numéros du calendrier pour la couleur choisie avec la palette
  couleurQuotidien: string;
}) {
  const [menuOuvert, setMenuOuvert] = useState<string | null>(null);

  // Un clic ailleurs ferme le menu du défi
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

  // Titre du défi (avant « : ») en gras, comme dans la Todo-List
  const texteDefi = (texte: string) => {
    const coupure = texte.indexOf(" : ");
    if (coupure === -1) return texte;
    return (
      <>
        <strong>{texte.slice(0, coupure + 2)}</strong>
        {texte.slice(coupure + 2)}
      </>
    );
  };

  const choix: { rubrique: RubriqueTache; libelle: string; icone: React.ReactNode }[] = [
    { rubrique: "todo", libelle: "Todo-List", icone: <ListChecks size={14} /> },
    { rubrique: "quotidien", libelle: "Quotidien", icone: <Repeat size={14} /> },
  ];

  // Rendue dans <body>, au-dessus de la fenêtre des tâches du calendrier
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      style={{ zIndex: 1000 }}
      onClick={onFermer}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mes-defis-titre"
    >
      <div
        className="bg-white w-full max-w-2xl shadow-2xl border border-purple-100 flex flex-col relative max-h-[90vh] overflow-y-auto rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white z-30 flex items-center justify-between gap-4 border-b border-purple-100 pt-8 px-8 pb-4">
          <div className="flex items-center gap-3">
            <img src={image} alt="" className="w-12 h-12 object-contain shrink-0" />
            <div>
              <p className="text-xs font-semibold text-SOREA-V1">Défis du {dateAffichee}</p>
              <h2 id="mes-defis-titre" className="text-2xl font-bold text-gray-900">Mes défis {nom}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onFermer}
            aria-label="Fermer"
            className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-900 cursor-pointer"
          >
            <X size={24} />
          </button>
        </div>

        <div className="flex flex-col gap-3 p-8 pt-6">
          {defis.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-gray-300 bg-white px-4 py-6 text-center text-sm text-gray-500">
              Aucun défi {nom}{" "}ce jour-là. Tourne la roue puis clique sur « C&apos;est parti ! » pour en ajouter un.
            </p>
          ) : (
            defis.map(({ defi, rubrique }) => (
              <div key={defi.id} className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOuvert(menuOuvert === defi.id ? null : defi.id);
                  }}
                  className="w-full flex items-center justify-between gap-4 rounded-3xl border border-[#E5E7EB] px-5 py-3 text-left transition hover:brightness-95 cursor-pointer"
                  style={{ backgroundColor: FOND_CATEGORIE[categorie], minHeight: 70 }}
                >
                  <span className={`text-sm ${defi.completed ? "text-gray-400 line-through" : "text-[#111827]"}`}>
                    {texteDefi(defi.text)}
                  </span>
                  {/* Rubrique où se trouve le défi */}
                  <span
                    className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold"
                    style={{ color: rubrique === "quotidien" ? couleurQuotidien : "var(--color-SOREA-V1)" }}
                  >
                    {rubrique === "quotidien" ? "Quotidien" : "Todo-List"}
                  </span>
                </button>

                {menuOuvert === defi.id && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-2 right-2 bg-white rounded-xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 z-20 w-44 animate-scale-up"
                  >
                    {choix.map((c) => {
                      const actif = c.rubrique === rubrique;
                      // Défi d'un Fil Rouge : il se fait le jour même, pas de Quotidien
                      const bloque = !actif && c.rubrique === "quotidien" && !!defi.filRougeDefi;
                      return (
                        <button
                          key={c.rubrique}
                          type="button"
                          aria-pressed={actif}
                          aria-disabled={bloque || undefined}
                          title={
                            bloque
                              ? `Défi de ton Fil Rouge « ${defi.filRougeDefi!.titre} » : il se fait le jour même, il ne peut pas aller au Quotidien`
                              : undefined
                          }
                          onClick={() => {
                            if (bloque) return;
                            if (!actif) onDeplacer(defi, rubrique, c.rubrique);
                            setMenuOuvert(null);
                          }}
                          className={`flex items-center gap-2 text-xs p-2 rounded-lg transition-colors text-left ${
                            actif
                              ? "bg-purple-100 text-SOREA-V1 font-bold cursor-pointer"
                              : bloque
                                ? "font-semibold text-gray-300 cursor-default"
                                : "font-semibold text-gray-700 hover:text-SOREA-V1 hover:bg-purple-50 cursor-pointer"
                          }`}
                        >
                          {c.icone} {c.libelle}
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
