"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";

// Message à l'utilisatrice dans le style de SOREA (retour d'un paiement réussi ou non…), à la place des fenêtres
// grises du navigateur (alert) : même allure que « Pellicule complétée ». Se ferme par le bouton, Échap ou un clic
// à côté.

// lien (facultatif) : ces mots du texte deviennent un lien cliquable (ex. vers l'espace personnel)
export type Message = { titre: string; texte: string; lien?: { texte: string; href: string } };

export default function MessageSorea({ message, onFermer }: { message: Message | null; onFermer: () => void }) {
  useEffect(() => {
    if (!message) return;
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [message, onFermer]);

  if (!message || typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      style={{ zIndex: 100002 }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="message-sorea-titre"
      aria-describedby="message-sorea-texte"
      onMouseDown={(e) => e.target === e.currentTarget && onFermer()}
    >
      <div className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-6 sm:p-8 text-center animate-scale-up">
        <h2 id="message-sorea-titre" className="text-2xl font-bold text-[var(--color-SOREA-V1)]">
          {message.titre}
        </h2>
        <p id="message-sorea-texte" className="text-gray-700 mt-3 leading-relaxed">
          {(() => {
            // Mots du lien : soulignés en violet SOREA, cliquables ; le reste du texte est inchangé
            const lien = message.lien;
            const position = lien ? message.texte.indexOf(lien.texte) : -1;
            if (!lien || position === -1) return message.texte;
            return (
              <>
                {message.texte.slice(0, position)}
                <Link
                  href={lien.href}
                  onClick={onFermer}
                  className="font-semibold text-[var(--color-SOREA-V1)] underline underline-offset-2 hover:text-[#7535e6]"
                >
                  {lien.texte}
                </Link>
                {message.texte.slice(position + lien.texte.length)}
              </>
            );
          })()}
        </p>
        <button
          type="button"
          autoFocus
          onClick={onFermer}
          className="w-full mt-6 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
        >
          D&apos;accord
        </button>
      </div>
    </div>,
    document.body
  );
}

// Messages du retour de paiement (Visualisation et Miroir)
export const MESSAGE_PAIEMENT_NON_CONFIRME: Message = {
  titre: "Paiement non confirmé",
  texte: "Ton paiement n'a pas pu être confirmé : rien n'a été ajouté. Si tu as été débitée, contacte-nous.",
};
