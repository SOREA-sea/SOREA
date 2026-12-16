"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { affirmationsDisponibles, pelliculesDisponibles, type CarteReglable } from "@/lib/reglagesFilRouge";
import type { ReglageJeu } from "@/lib/reglagesJeux";

// Éditeur d'un Fil Rouge : point de départ d'un jeu de la routine (voir src/lib/reglagesJeux.ts).
// Le bouton affiche le réglage choisi ; un clic ouvre la fenêtre des choix.

const VIOLET = "var(--color-SOREA-V1)";

function cartesDuJeu(cle: string): CarteReglable[] {
  return cle === "miroire" ? affirmationsDisponibles() : cle === "appareil" ? pelliculesDisponibles() : [];
}

// Texte du bouton : le réglage choisi, en clair
export function libelleReglage(cle: string, reglage: ReglageJeu | undefined, cartes = cartesDuJeu(cle)): string {
  if (cle === "roue") return reglage?.mode === "rythme" ? "Mon rythme" : "Par défaut";
  if (!reglage) return "Favoris";
  if (reglage.mode === "rythme") return "Mon rythme / Par défaut";
  if (reglage.mode === "aleatoire") return "Aléatoire";
  if (reglage.mode === "carte") {
    const carte = cartes.find((c) => c.id === reglage.id);
    return carte ? `« ${carte.title || "Sans titre"} »` : "Favoris (carte supprimée)";
  }
  return "Par défaut";
}

type Option = { cle: string; titre: string; detail?: string; reglage: ReglageJeu | undefined };

export default function ReglageJeuFilRouge({
  cle,
  nom,
  reglage,
  onChange,
}: {
  cle: string; // « miroire », « appareil » ou « roue »
  nom: string; // nom du jeu affiché (Miroir, Photo, Roue)
  reglage: ReglageJeu | undefined;
  onChange: (reglage: ReglageJeu | undefined) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  // Galerie / album relus à chaque ouverture (l'éditeur ne s'affiche qu'après un clic : toujours dans le navigateur)
  const cartes = useMemo<CarteReglable[]>(
    () => (typeof window === "undefined" ? [] : cartesDuJeu(cle)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relues à chaque ouverture de la fenêtre
    [cle, ouvert]
  );

  useEffect(() => {
    if (!ouvert) return;
    const echap = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [ouvert]);

  const { modes, titreCartes } = useMemo(() => {
    if (cle === "roue") {
      return {
        modes: [
          { cle: "rythme", titre: "Mon rythme", detail: "Défis selon la phase de ton cycle (si ton suivi est activé)", reglage: { mode: "rythme" } },
          { cle: "defaut", titre: "Par défaut", detail: "Tous les défis", reglage: { mode: "defaut" } },
        ] as Option[],
        titreCartes: "",
      };
    }
    const favoris: Option = { cle: "favoris", titre: "Favoris", detail: "Ce que tu as mis en favori au moment de jouer", reglage: undefined };
    if (cle === "miroire") {
      return {
        modes: [
          favoris,
          { cle: "rythme", titre: "Mon rythme / Par défaut", detail: "Affirmations selon ta phase (Par défaut sans suivi du cycle)", reglage: { mode: "rythme" } },
        ] as Option[],
        titreCartes: "Une affirmation de ta galerie",
      };
    }
    return {
      modes: [favoris, { cle: "aleatoire", titre: "Aléatoire", detail: "Les images de tout ton album, mélangées", reglage: { mode: "aleatoire" } }] as Option[],
      titreCartes: "Une pellicule de ton album",
    };
  }, [cle]);

  const options: Option[] = [
    ...modes,
    ...cartes.map((c) => ({ cle: `carte-${c.id}`, titre: c.title || "Sans titre", reglage: { mode: "carte", id: c.id } as ReglageJeu })),
  ];
  const estChoisie = (o: Option) => {
    if (cle === "roue") return (reglage?.mode === "rythme" ? "rythme" : "defaut") === o.cle;
    if (!reglage) return o.cle === "favoris";
    if (reglage.mode === "carte") return o.reglage?.mode === "carte" && o.reglage.id === reglage.id;
    return o.reglage?.mode === reglage.mode;
  };

  const choisir = (o: Option) => {
    onChange(o.reglage);
    setOuvert(false);
  };

  const bouton = (o: Option) => (
    <button
      key={o.cle}
      type="button"
      role="radio"
      aria-checked={estChoisie(o)}
      onClick={() => choisir(o)}
      className={`w-full text-left flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-colors cursor-pointer ${
        estChoisie(o) ? "border-[var(--color-SOREA-V1)] bg-purple-50" : "border-[var(--color-SOREA-V1)]/20 bg-white hover:bg-purple-50/60"
      }`}
    >
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-[#592592] truncate">{o.titre}</span>
        {o.detail && <span className="block text-xs text-[var(--color-Gris1-SOREA)]">{o.detail}</span>}
      </span>
      {estChoisie(o) && <Check size={16} className="shrink-0" style={{ color: "var(--color-SOREA-V1)" }} aria-hidden="true" />}
    </button>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        title={`Choisir comment s'ouvre « ${nom} »`}
        aria-label={`Point de départ de ${nom} : ${libelleReglage(cle, reglage, cartes)}. Modifier`}
        className="max-w-full px-2 py-0.5 rounded-full border border-[var(--color-SOREA-V1)]/30 bg-white/80 text-[13px] leading-tight text-[var(--color-SOREA-V1)] hover:border-[var(--color-SOREA-V1)] hover:bg-white transition-colors cursor-pointer truncate"
      >
        {libelleReglage(cle, reglage, cartes)}
      </button>

      {ouvert &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/30"
            onClick={() => setOuvert(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reglage-jeu-titre"
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-2xl"
              style={{ backgroundColor: "var(--color-Blanc-Violet)", borderRadius: 20, border: `1px solid ${VIOLET}`, padding: 24 }}
            >
              <button
                type="button"
                onClick={() => setOuvert(false)}
                aria-label="Fermer"
                className="absolute top-3 right-3 text-[var(--color-SOREA-V1)] hover:text-[#592592] cursor-pointer"
              >
                <X size={20} />
              </button>
              <h3 id="reglage-jeu-titre" className="text-xl font-bold text-[#592592] pr-6" style={{ fontFamily: "Boska, serif" }}>
                {nom} : point de départ
              </h3>
              <p className="text-xs text-[var(--color-Gris1-SOREA)] mt-1 mb-4">
                Quand ta routine lance ce jeu, il s&apos;ouvre directement ici. Tu pourras toujours changer en mettant sur pause.
              </p>
              <div role="radiogroup" aria-label="Mode" className="flex flex-col gap-2">
                {modes.map(bouton)}
              </div>
              {titreCartes && (
                <>
                  <p className="text-sm font-semibold text-[#592592] mt-5 mb-2">{titreCartes}</p>
                  <div role="radiogroup" aria-label={titreCartes} className="flex flex-col gap-2">
                    {options.slice(modes.length).map(bouton)}
                    {cartes.length === 0 && <p className="text-xs italic text-[var(--color-Gris1-SOREA)]">Rien pour l&apos;instant.</p>}
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
