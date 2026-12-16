"use client";

import React from "react";
import { Star } from "lucide-react";
import { FilRougeItem, getFeature } from "../lib/favorites-store";
import { NOM_JEU } from "./FilRougeVedette";
import { TitreFilRouge } from "./MenuFilRouge";

export const VIOLET = "var(--color-SOREA-V1)";

// Couleurs : carte claire (Fils Rouges non favoris) ou couleurs du favori (comme sa carte de /challenge)
const THEMES = {
  clair: {
    fond: "var(--color-Blanc-Violet)",
    bordure: `1px solid ${VIOLET}`,
    verre: "linear-gradient(135deg, rgba(127,77,197,0.26) 0%, rgba(127,77,197,0.2) 45%, rgba(127,77,197,0.16) 100%)",
    bordVerre: "1px solid rgba(127,77,197,0.25)",
    ombreVerre: "inset 1px 1px 0 rgba(255,255,255,0.7), inset -1px -1px 0 rgba(127,77,197,0.08), inset 0 0 40px rgba(255,255,255,0.25)",
    reflet1: "rgba(226,86,179,0.16)",
    reflet2: "rgba(127,77,197,0.22)",
    titre: VIOLET,
    texte: VIOLET,
    etoile: VIOLET,
    pour: "/image_Design-SOREA/PourFilRouge.svg",
    numeros: "/image_Design-SOREA/FilRougeRed",
  },
  favori: {
    fond: VIOLET,
    bordure: "none",
    verre: "linear-gradient(135deg, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.10) 45%, rgba(255,255,255,0.06) 100%)",
    bordVerre: "1px solid rgba(255,255,255,0.28)",
    ombreVerre: "inset 1px 1px 0 rgba(255,255,255,0.45), inset -1px -1px 0 rgba(255,255,255,0.08), inset 0 0 40px rgba(255,255,255,0.08)",
    reflet1: "rgba(226,86,179,0.22)",
    reflet2: "rgba(192,172,255,0.55)",
    titre: "var(--color-Blanc-Violet)",
    texte: "var(--color-Rose-feature)",
    etoile: "var(--color-Blanc-Violet)",
    pour: "/image_Design-SOREA/PourFilRougeFavoris.svg",
    numeros: "/image_Design-SOREA/FilRougePink",
  },
};

// Carte claire d'un Fil Rouge, version claire de la carte du favori de /challenge. La même carte sert dans
// « Mon fil rouge » (/suivi, tous les Fils Rouges, favori compris) et dans /fil_rouge (Fils Rouges non favoris) :
// partie gauche en verre violet (var(--color-SOREA-V1) à 20 %) avec le titre, l'image « pour » et l'objectif,
// partie droite var(--color-Blanc-Violet) avec les numéros manuscrits rouges au-dessus des jeux, et « SOREA » à la verticale.
// - Le favori (dans /suivi) prend les couleurs du favori : fond violet, textes blancs, « pour » turquoise,
//   numéros roses, comme sa carte de /challenge et de /fil_rouge.
// - L'étoile (en haut à gauche) met en favori.
// - coinHautDroit : ce qui s'affiche en haut à droite de la zone violette (étiquette de rubrique, menu « … »).
// - cliquable : la carte entière réagit au clic (choix Todo-List / Quotidien dans /suivi).
// - children : ce qui s'affiche par-dessus la carte (menu de /suivi).
export default function FilRougeClaire({
  item,
  onFavori,
  coinHautDroit,
  cliquable,
  children,
}: {
  item: FilRougeItem;
  onFavori?: () => void;
  coinHautDroit?: React.ReactNode;
  cliquable?: { onClick: () => void; title: string; ariaLabel: string; ariaExpanded?: boolean };
  children?: React.ReactNode;
}) {
  const t = item.favori ? THEMES.favori : THEMES.clair;
  const numeros = item.steps.length >= 1 && item.steps.length <= 5 ? `${t.numeros}${item.steps.length}.svg` : null;
  return (
    <div
      role={cliquable ? "button" : undefined}
      tabIndex={cliquable ? 0 : undefined}
      onClick={
        cliquable
          ? (e) => {
              e.stopPropagation();
              cliquable.onClick();
            }
          : undefined
      }
      onKeyDown={cliquable ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), cliquable.onClick()) : undefined}
      title={cliquable?.title}
      aria-label={cliquable?.ariaLabel ?? `Fil Rouge ${item.title}`}
      aria-expanded={cliquable?.ariaExpanded}
      className={`relative w-full flex flex-col md:flex-row shrink-0 ${cliquable ? "cursor-pointer transition-transform hover:-translate-y-0.5" : ""}`}
      style={{ backgroundColor: t.fond, borderRadius: 20, height: 300, border: t.bordure, maxWidth: 960, marginInline: "auto" }}
    >
      {/* Étoile : favori (le favori fait avancer la série) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onFavori?.();
        }}
        disabled={item.favori || !onFavori}
        title={item.favori ? "Fil Rouge favori" : "Mettre en favori"}
        aria-label={item.favori ? "Fil Rouge favori" : `Mettre « ${item.title} » en favori`}
        className="absolute z-10 flex items-center justify-center rounded-full transition-colors enabled:hover:bg-white/60 enabled:cursor-pointer"
        style={{ top: 12, left: 12, width: 36, height: 36 }}
      >
        <Star size={20} style={{ color: t.etoile, fill: item.favori ? t.etoile : "transparent" }} />
      </button>

      {/* Reflets doux derrière le verre, pour que l'effet de verre se voie (rognés aux coins de la carte) */}
      <span aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none" style={{ borderRadius: 20 }}>
        <span
          aria-hidden="true"
          className="absolute pointer-events-none"
          style={{ left: -70, top: -80, width: 280, height: 280, borderRadius: "50%", background: `radial-gradient(circle, ${t.reflet1} 0%, rgba(226,86,179,0) 70%)` }}
        />
        <span
          aria-hidden="true"
          className="absolute pointer-events-none"
          style={{ left: 200, bottom: -110, width: 260, height: 260, borderRadius: "50%", background: `radial-gradient(circle, ${t.reflet2} 0%, rgba(127,77,197,0) 70%)` }}
        />
      </span>

      {/* PARTIE GAUCHE : verre violet (var(--color-SOREA-V1) à 20 %, lumière -45°, givre, réfraction) */}
      <div
        className="relative flex flex-col justify-center md:shrink-0"
        style={{
          padding: "56px 28px 28px",
          background: t.verre,
          backdropFilter: "blur(14px) saturate(140%)",
          WebkitBackdropFilter: "blur(14px) saturate(140%)",
          borderRight: t.bordVerre,
          boxShadow: t.ombreVerre,
          flexBasis: "min(390px, 42%)",
          borderRadius: "20px 0 0 20px",
        }}
      >
        {coinHautDroit}
        <TitreFilRouge
          titre={item.title}
          objectif={item.objectif}
          imagePour={t.pour}
          couleurTitre={t.titre}
          couleurObjectif={t.texte}
        />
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
            color: t.texte,
            opacity: 0.85,
          }}
        >
          SOREA
        </span>

        <div className="w-full flex flex-col items-center" style={{ maxWidth: 500 }}>
          {numeros && <img src={numeros} alt="" className="object-contain" style={{ width: "82%", maxHeight: 64 }} />}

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
                  <span className="text-sm text-center leading-tight" style={{ color: t.texte }}>
                    {NOM_JEU[cle] ?? jeu.alt}
                  </span>
                </div>
              );
            })}
            {item.steps.length === 0 && (
              <span className="text-sm italic text-center" style={{ color: t.texte }}>Aucune étape définie</span>
            )}
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
