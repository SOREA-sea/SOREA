"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Star, ListChecks, Repeat, Check } from "lucide-react";
import { FilRougeItem, getAllFilRouges, getFeature, toggleFavori } from "@/lib/favorites-store";
import { NOM_JEU } from "@/components/FilRougeVedette";
import { etoileBloquee } from "@/lib/parcoursFilRouge";

const VIOLET = "#7F4DC5";

// Numéros manuscrits rouges au-dessus des jeux, selon le nombre de jeux du Fil Rouge
const IMAGE_NUMEROS_ROUGES: Record<number, string> = {
  1: "/image_Design-SOREA/FilRougeRed1.svg",
  2: "/image_Design-SOREA/FilRougeRed2.svg",
  3: "/image_Design-SOREA/FilRougeRed3.svg",
  4: "/image_Design-SOREA/FilRougeRed4.svg",
  5: "/image_Design-SOREA/FilRougeRed5.svg",
};

type Rubrique = "todo" | "quotidien";

// Carte d'un Fil Rouge, version claire de la carte de /challenge :
// partie gauche en verre violet (#7F4DC5 à 20 %) avec le titre du Fil Rouge et son objectif,
// partie droite #FBFAFF avec les numéros manuscrits rouges au-dessus des jeux, et « SOREA » à la verticale.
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
  const choix: { cible: Rubrique; libelle: string; icone: React.ReactNode }[] = [
    { cible: "todo", libelle: "Todo-List", icone: <ListChecks size={14} /> },
    { cible: "quotidien", libelle: "Quotidien", icone: <Repeat size={14} /> },
  ];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onBasculerMenu();
      }}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onBasculerMenu())}
      title="Ajouter ce Fil Rouge à la Todo-List ou au Quotidien"
      aria-label={`Fil Rouge ${item.title} : choisir Todo-List ou Quotidien`}
      aria-expanded={menuOuvert}
      className="relative w-full flex flex-col md:flex-row cursor-pointer transition-transform hover:-translate-y-0.5 shrink-0"
      style={{ backgroundColor: "#FBFAFF", borderRadius: 20, minHeight: 260, border: `1px solid ${VIOLET}` }}
    >
      {/* Étoile : favori (le favori fait avancer la série) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onFavori();
        }}
        disabled={item.favori}
        title={item.favori ? "Fil Rouge favori" : "Mettre en favori"}
        aria-label={item.favori ? "Fil Rouge favori" : `Mettre « ${item.title} » en favori`}
        className="absolute z-10 flex items-center justify-center rounded-full transition-colors enabled:hover:bg-white/60 enabled:cursor-pointer"
        style={{ top: 12, left: 12, width: 36, height: 36 }}
      >
        <Star size={20} style={{ color: VIOLET, fill: item.favori ? VIOLET : "transparent" }} />
      </button>

      {/* Reflets doux derrière le verre, pour que l'effet de verre se voie (rognés aux coins de la carte) */}
      <span aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none" style={{ borderRadius: 20 }}>
      <span
        aria-hidden="true"
        className="absolute pointer-events-none"
        style={{ left: -70, top: -80, width: 280, height: 280, borderRadius: "50%", background: "radial-gradient(circle, rgba(226,86,179,0.16) 0%, rgba(226,86,179,0) 70%)" }}
      />
      <span
        aria-hidden="true"
        className="absolute pointer-events-none"
        style={{ left: 200, bottom: -110, width: 260, height: 260, borderRadius: "50%", background: "radial-gradient(circle, rgba(127,77,197,0.22) 0%, rgba(127,77,197,0) 70%)" }}
      />
      </span>

      {/* PARTIE GAUCHE : verre violet (#7F4DC5 à 20 %, lumière -45°, givre, réfraction) */}
      <div
        className="relative flex flex-col justify-center md:shrink-0"
        style={{
          padding: "44px 28px 28px",
          background: "linear-gradient(135deg, rgba(127,77,197,0.26) 0%, rgba(127,77,197,0.2) 45%, rgba(127,77,197,0.16) 100%)",
          backdropFilter: "blur(14px) saturate(140%)",
          WebkitBackdropFilter: "blur(14px) saturate(140%)",
          borderRight: "1px solid rgba(127,77,197,0.25)",
          boxShadow:
            "inset 1px 1px 0 rgba(255,255,255,0.7), inset -1px -1px 0 rgba(127,77,197,0.08), inset 0 0 40px rgba(255,255,255,0.25)",
          flexBasis: "min(390px, 42%)",
          borderRadius: "20px 0 0 20px",
        }}
      >
        {/* Rubrique où se trouve déjà la tâche de ce Fil Rouge (en haut à droite de la zone violette) */}
        {rubrique && (
          <span
            className="absolute rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-sm"
            style={{ top: 14, right: 14, color: rubrique === "quotidien" ? couleurQuotidien : VIOLET }}
          >
            {rubrique === "quotidien" ? "Quotidien" : "Todo-List"}
          </span>
        )}
        <h3
          className="uppercase"
          style={{
            fontFamily: "var(--font-boska), serif",
            fontWeight: 700,
            fontSize: 38,
            lineHeight: 1.12,
            letterSpacing: "0.02em",
            color: VIOLET,
            margin: 0,
            overflowWrap: "anywhere",
          }}
        >
          {item.title || "Sans titre"}
        </h3>
        <p className="mt-4 text-base" style={{ color: VIOLET, margin: "16px 0 0" }}>
          {item.objectif || "—"}
        </p>
      </div>

      {/* PARTIE DROITE : numéros manuscrits rouges, puis les jeux dans l'ordre du Fil Rouge */}
      <div className="relative flex-1 flex flex-col items-center justify-center" style={{ padding: "24px 52px 24px 20px" }}>
        <span
          aria-hidden="true"
          className="absolute uppercase"
          style={{
            top: 20,
            right: 16,
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            letterSpacing: "0.35em",
            fontSize: 16,
            color: VIOLET,
            opacity: 0.85,
          }}
        >
          SOREA
        </span>

        <div className="w-full flex flex-col items-center" style={{ maxWidth: 500 }}>
          {IMAGE_NUMEROS_ROUGES[item.steps.length] && (
            <img src={IMAGE_NUMEROS_ROUGES[item.steps.length]} alt="" className="object-contain" style={{ width: "82%", maxHeight: 64 }} />
          )}

          <div
            className="w-full grid items-end gap-x-2 mt-2"
            style={{ gridTemplateColumns: `repeat(${Math.max(item.steps.length, 1)}, minmax(0, 1fr))` }}
          >
            {item.steps.map((cle) => {
              const jeu = getFeature(cle);
              return (
                <div key={cle} className="flex flex-col items-center gap-2">
                  <div className="flex items-end justify-center" style={{ height: 76 }}>
                    <img
                      src={jeu.src}
                      alt=""
                      className="object-contain drop-shadow-md"
                      style={{ maxWidth: "min(80px, 100%)", maxHeight: 76, width: "auto", height: "auto" }}
                      draggable={false}
                    />
                  </div>
                  <span className="text-sm text-center leading-tight" style={{ color: VIOLET }}>
                    {NOM_JEU[cle] ?? jeu.alt}
                  </span>
                </div>
              );
            })}
            {item.steps.length === 0 && (
              <span className="text-sm italic text-center" style={{ color: VIOLET }}>Aucune étape définie</span>
            )}
          </div>
        </div>
      </div>

      {/* Choix Todo-List / Quotidien : la rubrique où se trouve déjà la tâche est sélectionnée */}
      {menuOuvert && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bg-white rounded-xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 w-44 animate-scale-up"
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
                  actif ? "bg-purple-100 text-[#7F4DC5] font-bold" : "font-semibold text-gray-700 hover:text-[#8B47FF] hover:bg-purple-50"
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
              <h3 id="engagement-suivi-titre" className="text-2xl font-bold text-[#592592]">
                {`Faire de « ${engagement.title || "Sans titre"} » ton favori ?`}
              </h3>
              <p className="text-sm text-gray-700 mt-4 leading-relaxed">
                Ton favori est mis en avant sur la page Challenges et en tête de « Mon programme ».
              </p>
              <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                Ton engagement de 7 jours commencera quand tu cliqueras sur « Je m&apos;engage » sur sa carte : sa tâche
                s&apos;ajoutera à ton Quotidien, le témoin apparaîtra et ta série démarrera.
              </p>
              <div className="flex gap-3 mt-7">
                <button
                  type="button"
                  onClick={() => setEngagement(null)}
                  className="flex-1 rounded-2xl border border-[#8B47FF] text-[#8B47FF] font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmerEngagement}
                  className="flex-1 rounded-2xl bg-[#8B47FF] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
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
