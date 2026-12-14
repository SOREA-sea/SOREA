"use client";

import type { CSSProperties } from "react";
import { SONS, useAmbiance } from "@/components/AmbianceProvider";

// Marges sur les côtés et écart entre les deux colonnes : identiques (16 px sur téléphone, jusqu'à 48 px)
const MARGE = "clamp(16px, 4vw, 48px)";

// Jauge de volume verticale dessinée à la main (le style natif du navigateur impose un support noir avec contour) :
// - partie remplie et bouton : lavande #C0ACFF, violet var(--color-SOREA-V1) au survol ;
// - support : gris foncé #6B6B6B, sans contour, identique au survol.
// --jauge-pct (posée sur chaque jauge) = volume en %, pour la hauteur de la partie remplie.
const STYLE_JAUGE = `
.jauge-volume { -webkit-appearance: none; appearance: none; background: transparent; --jauge-couleur: #C0ACFF; }
.jauge-volume:hover { --jauge-couleur: var(--color-SOREA-V1); }
.jauge-volume:focus { outline: none; }
.jauge-volume::-webkit-slider-runnable-track {
  block-size: 10px; border: none; border-radius: 9999px;
  background: linear-gradient(to top, var(--jauge-couleur) var(--jauge-pct), #6B6B6B var(--jauge-pct));
}
.jauge-volume::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none; inline-size: 22px; block-size: 22px;
  margin-block-start: -6px; border: none; border-radius: 9999px; background: var(--jauge-couleur);
}
.jauge-volume::-moz-range-track { block-size: 10px; border: none; border-radius: 9999px; background: #6B6B6B; }
.jauge-volume::-moz-range-progress { block-size: 10px; border-radius: 9999px; background: var(--jauge-couleur); }
.jauge-volume::-moz-range-thumb { inline-size: 22px; block-size: 22px; border: none; border-radius: 9999px; background: var(--jauge-couleur); }
`;

export default function AmbiancePage() {
  const { sonsActifs, erreur, basculer, arreter, changerVolume } = useAmbiance();
  const nombreActifs = Object.keys(sonsActifs).length;

  return (
    <div className="space-y-6 pt-20 pb-12" style={{ paddingLeft: MARGE, paddingRight: MARGE }}>
      <style>{STYLE_JAUGE}</style>
      <header>
        <h1 className="text-3xl font-black section-title">Ambiance</h1>
        <p className="text-foreground/60 mt-2">
          Choisissez un son pour vous accompagner pendant votre moment de détente.
        </p>
      </header>

      {/* Sons en cours + arrêt général */}
      <div className="glass-panel rounded-3xl p-5 flex items-center justify-between gap-4">
        <span className="text-sm font-semibold text-foreground/70">
          {nombreActifs === 0
            ? "Aucun son en cours"
            : nombreActifs === 1
              ? "1 son en cours"
              : `${nombreActifs} sons en cours`}
        </span>
        <button
          type="button"
          onClick={arreter}
          disabled={nombreActifs === 0}
          className="px-4 py-2 rounded-full text-sm font-semibold border border-SOREA-V1 text-SOREA-V1 hover:bg-[#F4EBFF] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-default shrink-0"
        >
          Tout arrêter
        </button>
      </div>

      {erreur && (
        <p className="text-sm text-[var(--color-SOREA-Red)] bg-red-50 rounded-2xl px-4 py-3">{erreur}</p>
      )}

      {/* Liste des sons : un tore par son, dans l'ordre de SONS (2 colonnes, 1 sur mobile) */}
      {/* Écart du milieu = marges sur les côtés (MARGE) */}
      <div className="grid grid-cols-1 sm:grid-cols-2" style={{ columnGap: MARGE, rowGap: 24 }}>
        {SONS.map((son) => {
          const volumeSon = sonsActifs[son.id];
          const actif = volumeSon !== undefined;
          // Contours et fond du tore : lavande au repos, violet quand le son est en cours
          const contour = actif ? "var(--color-SOREA-V1)" : "#C0ACFF";
          const fond = actif ? "#C0ACFF" : "var(--color-Blanc-Violet)";
          const transition = "fill 0.3s ease, stroke 0.3s ease";
          return (
            // Une carte par son (même style vitré que le panneau « sons en cours ») : le titre et son tore
            // sont regroupés, sans confusion avec le son du dessous.
            <div
              key={son.id}
              className="glass-panel rounded-3xl flex flex-col items-center gap-4 px-5 pt-4 pb-6"
            >
              {/* Titre, en tête de carte au-dessus du tore */}
              <span className="font-semibold text-foreground text-center">{son.titre}</span>

              <div className="relative aspect-square" style={{ width: "min(150px, 45vw)" }}>
                {/* Volume à gauche du tore, hors du flux pour que le tore et son titre restent centrés (visible seulement quand le son est en cours) :
                    « Volume » écrit à la verticale (de bas en haut) à gauche du curseur, pourcentage au-dessus du curseur */}
                {/* Affiché seulement pendant la lecture : disparaît d'un coup à la mise en pause (pas de fondu) */}
                {actif && (
                <div
                  style={{ position: "absolute", right: "100%", marginRight: 20, top: "50%", transform: "translateY(calc(-50% - 15px))" }}
                  className="flex items-center gap-2"
                >
                  <span
                    className="text-sm font-semibold text-foreground/70 whitespace-nowrap"
                    style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", marginTop: 28 }}
                  >
                    Volume
                  </span>
                  <div className="flex flex-col items-center gap-2">
                  {/* Largeur fixe (place de « 100% ») : le groupe ne bouge pas quand le pourcentage gagne un chiffre */}
                  <span className="text-sm font-bold text-SOREA-V1 text-center" style={{ width: 44 }}>
                    {Math.round(volumeSon * 100)}%
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={volumeSon}
                    onChange={(e) => changerVolume(son.id, parseFloat(e.target.value))}
                    className="jauge-volume cursor-pointer"
                    style={{
                      writingMode: "vertical-lr",
                      direction: "rtl",
                      height: 130,
                      width: 22,
                      "--jauge-pct": `${volumeSon * 100}%`,
                    } as CSSProperties}
                    aria-label={`Volume : ${son.titre}`}
                  />
                  </div>
                </div>
                )}
                {/* Le tore : anneau plein percé au centre, contour extérieur + contour du trou */}
                <svg viewBox="0 0 500 500" className="absolute inset-0 w-full h-full drop-shadow-sm" aria-hidden="true">
                  <path
                    d="M250 12.5a237.5 237.5 0 1 0 0.001 0ZM250 190a60 60 0 1 1 -0.001 0Z"
                    fillRule="evenodd"
                    style={{ fill: fond, transition }}
                  />
                  <circle cx="250" cy="250" r="237.5" fill="none" strokeWidth="25" style={{ stroke: contour, transition }} />
                  <circle cx="250" cy="250" r="60" fill="none" strokeWidth="20" style={{ stroke: contour, transition }} />
                </svg>

                {/* Tout le tore se clique pour lancer / mettre en pause le son */}
                <button
                  type="button"
                  onClick={() => basculer(son.id)}
                  className="absolute inset-0 rounded-full cursor-pointer"
                  aria-pressed={actif}
                  aria-label={`${actif ? "Mettre en pause" : "Écouter"} : ${son.titre}`}
                />

                {/* Lecture / pause, dans le trou du tore */}
                <span
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                  style={{ color: "var(--color-SOREA-V1)" }}
                >
                  {actif ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}