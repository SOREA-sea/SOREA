"use client";

import React from "react";

// Ajustement d'une image de pellicule (galerie de Visualisation et création admin) : la croix ou Échap après un
// changement de zoom ou de position non validé demande d'abord confirmation. « Continuer l'ajustement » (choix mis
// en avant, aussi par Échap) garde la fenêtre ouverte ; « Quitter sans enregistrer » abandonne les changements.

// Le réglage a-t-il changé depuis l'ouverture ? (petite tolérance : le curseur et le glisser donnent des décimales ;
// x et y sont en part du cadre, 0,002 ≈ 1 pixel)
export const reglageModifie = (
  avant: { scale: number; x: number; y: number },
  apres: { scale: number; x: number; y: number }
) => Math.abs(avant.scale - apres.scale) > 0.001 || Math.abs(avant.x - apres.x) > 0.002 || Math.abs(avant.y - apres.y) > 0.002;

export default function ConfirmerSortieAjustement({ onRester, onQuitter }: { onRester: () => void; onQuitter: () => void }) {
  return (
    <div
      className="absolute inset-0 z-[100001] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sortie-ajustement-titre"
      aria-describedby="sortie-ajustement-texte"
      onMouseDown={(e) => e.target === e.currentTarget && onRester()}
    >
      <div className="bg-white w-full max-w-sm rounded-3xl border border-purple-100 shadow-2xl p-6 text-center animate-scale-up">
        <h2 id="sortie-ajustement-titre" className="text-xl font-bold text-[var(--color-SOREA-V1)]">
          Quitter sans enregistrer ?
        </h2>
        <p id="sortie-ajustement-texte" className="text-sm text-gray-600 mt-3 leading-relaxed">
          Tu as modifié le zoom ou la position de ton image. Si tu quittes maintenant, ces changements seront perdus.
          Pour les garder, clique sur « Valider ».
        </p>
        <div className="flex flex-col gap-2 mt-6">
          <button
            type="button"
            autoFocus
            onClick={onRester}
            className="w-full rounded-2xl bg-SOREA-V1 text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
          >
            Continuer l&apos;ajustement
          </button>
          <button
            type="button"
            onClick={onQuitter}
            className="w-full rounded-2xl text-[var(--color-SOREA-Red)] font-bold py-3 hover:bg-red-50 transition-colors cursor-pointer"
          >
            Quitter sans enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
