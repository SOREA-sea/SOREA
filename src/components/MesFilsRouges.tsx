"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { X, ListChecks, Repeat, Check, Play } from "lucide-react";
import { FilRougeItem, getAllFilRouges, toggleFavori } from "@/lib/favorites-store";
import FilRougeClaire, { VIOLET } from "@/components/FilRougeClaire";
import { estEngage, etoileBloquee, sEngager } from "@/lib/parcoursFilRouge";

type Rubrique = "todo" | "quotidien";

// Carte d'un Fil Rouge : la carte claire, la même que dans /fil_rouge (favori compris, même couleur).
// Un clic sur la carte ouvre le choix Todo-List / Quotidien (comme les affirmations et les pellicules) ;
// l'étiquette en haut à droite de la zone violette indique où se trouve déjà sa tâche. L'étoile le met en favori.
function CarteFilRouge({
  item,
  onFavori,
  rubrique,
  couleurQuotidien,
  menuOuvert,
  onBasculerMenu,
  onChoisir,
}: {
  item: FilRougeItem;
  onFavori: () => void;
  rubrique: Rubrique | null;
  couleurQuotidien: string;
  menuOuvert: boolean;
  onBasculerMenu: () => void;
  onChoisir: (cible: Rubrique) => void;
}) {
  const router = useRouter();
  // Le favori ne se range pas à la main : sa tâche arrive dans le Quotidien avec « Je m'engage » (engagement de
  // 7 jours), son menu ne propose donc que ce choix
  const choix: { cible: Rubrique; libelle: string; icone: React.ReactNode }[] = item.favori
    ? []
    : [
        { cible: "todo", libelle: "Todo-List", icone: <ListChecks size={14} /> },
        { cible: "quotidien", libelle: "Quotidien", icone: <Repeat size={14} /> },
      ];

  // Favori seulement : « Je m'engage » (engagement de 7 jours), puis « Continuer mon Fil Rouge », comme dans /fil_rouge
  const [engage, setEngage] = useState(false);
  useEffect(() => {
    if (!item.favori) return;
    const lire = () => setEngage(estEngage(item.id));
    lire();
    window.addEventListener("focus", lire);
    return () => window.removeEventListener("focus", lire);
  }, [item.id, item.favori, menuOuvert]);
  const sEngagerIci = () => {
    onBasculerMenu();
    // Reprend au jeu où on s'était arrêté aujourd'hui
    const lien = sEngager(item);
    if (lien) router.push(lien);
  };

  return (
    <FilRougeClaire
      item={item}
      onFavori={onFavori}
      cliquable={{
        onClick: onBasculerMenu,
        title: item.favori ? "M'engager dans mon Fil Rouge favori" : "Ajouter ce Fil Rouge à la Todo-List ou au Quotidien",
        ariaLabel: item.favori
          ? `Fil Rouge favori ${item.title} : m'engager`
          : `Fil Rouge ${item.title} : choisir Todo-List ou Quotidien`,
        ariaExpanded: menuOuvert,
      }}
      coinHautDroit={
        // Rubrique où se trouve déjà la tâche de ce Fil Rouge (en haut à droite de la zone violette)
        rubrique && (
          <span
            className="absolute rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-sm"
            style={{ top: 14, right: 14, color: rubrique === "quotidien" ? couleurQuotidien : VIOLET }}
          >
            {rubrique === "quotidien" ? "Quotidien" : "Todo-List"}
          </span>
        )
      }
    >
      {/* Choix Todo-List / Quotidien : la rubrique où se trouve déjà la tâche est sélectionnée */}
      {menuOuvert && (choix.length > 0 || item.steps.length > 0) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bg-white rounded-xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 w-52 animate-scale-up"
          style={{ top: 52, right: "calc(100% - min(390px, 42%) + 14px)", zIndex: 20 }}
        >
          {choix.map((c) => {
            const actif = rubrique === c.cible;
            return (
              <button
                key={c.cible}
                type="button"
                aria-pressed={actif}
                onClick={() => (actif ? onBasculerMenu() : onChoisir(c.cible))}
                className={`flex items-center gap-2 text-xs p-2 rounded-lg transition-colors text-left cursor-pointer ${
                  actif ? "bg-purple-100 text-[var(--color-SOREA-V1)] font-bold" : "font-semibold text-gray-700 hover:text-[var(--color-SOREA-V1)] hover:bg-purple-50"
                }`}
              >
                {c.icone} {c.libelle}
                {actif && <Check size={14} className="ml-auto" />}
              </button>
            );
          })}
          {item.favori && item.steps.length > 0 && (
            <button
              type="button"
              onClick={sEngagerIci}
              className="flex items-center gap-2 text-xs p-2 rounded-lg transition-colors text-left cursor-pointer font-semibold text-gray-700 hover:text-[var(--color-SOREA-V1)] hover:bg-purple-50"
            >
              <Play size={14} /> {engage ? "Continuer mon Fil Rouge" : "Je m'engage"}
            </button>
          )}
        </div>
      )}
    </FilRougeClaire>
  );
}

// Fenêtre « Mon fil rouge » (onglet Bien-être de la to-do, outil Fil Rouge) : tous les Fils Rouges, dans l'ordre
// de /fil_rouge (le favori en tête), à faire défiler verticalement. Changer de favori demande de s'engager.
export default function MesFilsRouges({
  onFermer,
  onAjouter,
  rubriqueDe,
  couleurQuotidien,
}: {
  onFermer: () => void;
  // Ajoute la tâche « Titre pour Objectif » dans la Todo-List du jour ou dans le Quotidien
  onAjouter: (cible: Rubrique, titre: string, objectif?: string) => void;
  // Rubrique où se trouve déjà la tâche de ce Fil Rouge (null : nulle part)
  rubriqueDe: (titre: string, objectif?: string) => Rubrique | null;
  couleurQuotidien: string; // couleur du mot « Quotidien » (couleur choisie avec la palette)
}) {
  const [filsRouges, setFilsRouges] = useState<FilRougeItem[]>(() => getAllFilRouges());
  const [engagement, setEngagement] = useState<FilRougeItem | null>(null);
  const [menuOuvert, setMenuOuvert] = useState<string | null>(null);

  // Un clic ailleurs ferme le menu de choix
  useEffect(() => {
    if (menuOuvert === null) return;
    const fermer = () => setMenuOuvert(null);
    document.addEventListener("click", fermer);
    return () => document.removeEventListener("click", fermer);
  }, [menuOuvert]);

  // Échap ferme d'abord la confirmation, sinon cette fenêtre (pas la fenêtre des tâches en dessous)
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      if (engagement) setEngagement(null);
      else onFermer();
    };
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  }, [onFermer, engagement]);

  const ordonnes = [...filsRouges].sort((a, b) => Number(b.favori) - Number(a.favori));

  const confirmerEngagement = () => {
    if (!engagement) return;
    toggleFavori(engagement.id);
    setFilsRouges(getAllFilRouges());
    setEngagement(null);
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      style={{ zIndex: 1000 }}
      onClick={onFermer}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mes-fils-rouges-titre"
    >
      <div
        className="bg-white w-full max-w-5xl shadow-2xl border border-purple-100 flex flex-col relative rounded-3xl overflow-hidden"
        style={{ maxHeight: "90vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-purple-100 pt-8 px-8 pb-4 shrink-0">
          <h2 id="mes-fils-rouges-titre" className="text-2xl font-bold text-gray-900">Mon fil rouge</h2>
          <button
            type="button"
            onClick={onFermer}
            aria-label="Fermer"
            className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-900 cursor-pointer"
          >
            <X size={24} />
          </button>
        </div>

        {/* Défilement vertical jusqu'au Fil Rouge voulu */}
        <div className="flex flex-col gap-5 overflow-y-auto p-8 pt-6">
          {ordonnes.length === 0 ? (
            <p className="text-gray-400 text-sm py-8 italic text-center">Aucun Fil Rouge pour le moment.</p>
          ) : (
            ordonnes.map((item) => (
              <CarteFilRouge
                key={item.id}
                item={item}
                onFavori={() => !item.favori && !etoileBloquee() && setEngagement(item)} /* bloquée pendant un engagement */
                rubrique={rubriqueDe(item.title || "Sans titre", item.objectif)}
                couleurQuotidien={couleurQuotidien}
                menuOuvert={menuOuvert === item.id}
                onBasculerMenu={() => setMenuOuvert((id) => (id === item.id ? null : item.id))}
                onChoisir={(cible) => {
                  setMenuOuvert(null);
                  onAjouter(cible, item.title || "Sans titre", item.objectif);
                }}
              />
            ))
          )}
        </div>

        {/* Changer de Fil Rouge favori (mis en avant) ; l'engagement, lui, commence au lancement */}
        {engagement && (
          <div
            className="absolute inset-0 flex items-center justify-center bg-black/40 p-4"
            style={{ zIndex: 5 }}
            onClick={() => setEngagement(null)}
            role="alertdialog"
            aria-labelledby="engagement-suivi-titre"
          >
            <div
              className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-8 text-center relative"
              onClick={(e) => e.stopPropagation()}
            >
              <img src="/image_Design-SOREA/Sakura.svg" alt="" className="w-14 h-14 mx-auto mb-4 object-contain" />
              <h3 id="engagement-suivi-titre" className="text-2xl font-bold text-[var(--color-SOREA-V1)]">
                {`Faire de « ${engagement.title || "Sans titre"} » ton favori ?`}
              </h3>
              <p className="text-sm text-gray-700 mt-4 leading-relaxed">
                Ton favori est mis en avant sur la page Challenges et en tête de « Ma Routine ».
              </p>
              <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                Ton engagement de 7 jours commencera quand tu cliqueras sur « Je m&apos;engage » sur sa carte : sa tâche
                s&apos;ajoutera à ton Quotidien, le témoin apparaîtra et ta série démarrera.
              </p>
              <div className="flex gap-3 mt-7">
                <button
                  type="button"
                  onClick={() => setEngagement(null)}
                  className="flex-1 rounded-2xl border border-[var(--color-SOREA-V1)] text-[var(--color-SOREA-V1)] font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmerEngagement}
                  className="flex-1 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
                >
                  Mettre en favori
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
