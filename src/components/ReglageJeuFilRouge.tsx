"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { affirmationsDisponibles, pelliculesDisponibles, type CarteReglable } from "@/lib/reglagesFilRouge";
import { AFFIRMATIONS_DE_DEPART, PELLICULES_DE_DEPART } from "@/lib/cartesDeDepart";
import { EVENEMENT_SYNC_GALERIES, synchroniserGaleries } from "@/lib/galeriesServeur";
import type { ReglageJeu } from "@/lib/reglagesJeux";

// Éditeur d'un Fil Rouge : point de départ d'un jeu de la routine (voir src/lib/reglagesJeux.ts).
// Le bouton affiche le réglage choisi ; un clic ouvre la fenêtre des choix : les modes en haut (Favoris, Mon
// rythme / Aléatoire), puis la galerie (ou l'album) du compte présentée comme une vraie galerie ouverte, où un
// clic sur une carte la choisit comme point de départ. Connectée : la galerie est relue depuis le compte.

const VIOLET = "var(--color-SOREA-V1)";

function cartesDuJeu(cle: string): CarteReglable[] {
  return cle === "miroire" ? affirmationsDisponibles() : cle === "appareil" ? pelliculesDisponibles() : [];
}

// Les jeux qui ont une galerie à présenter en grille (le Miroir et la Photo ; la roue n'a que deux modes)
const aUneGalerie = (cle: string) => cle === "miroire" || cle === "appareil";

// Carte complète de la galerie (ou de l'album), pour l'aperçu en grille : affirmation (titre + texte) ou
// pellicule (titre + images). Seules les cartes du compte (pas la Boutique, pas la Corbeille).
type CarteGalerie = { id: string; title?: string; text?: string; images?: ({ url: string } | string)[] };
function cartesGalerie(cle: string): CarteGalerie[] {
  if (typeof window === "undefined") return [];
  const lire = (cleStock: string): CarteGalerie[] | null => {
    try {
      const v = JSON.parse(localStorage.getItem(cleStock) || "null");
      return Array.isArray(v) ? (v as CarteGalerie[]) : null;
    } catch {
      return null;
    }
  };
  if (cle === "miroire") return lire("sorea_affirmations") ?? AFFIRMATIONS_DE_DEPART;
  if (cle === "appareil") return lire("sorea_visualisation_pellicules") ?? PELLICULES_DE_DEPART;
  return [];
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
  // Cartes de la galerie relues à chaque ouverture (pour le libellé du bouton, Boutique comprise)
  const cartes = useMemo<CarteReglable[]>(
    () => (typeof window === "undefined" ? [] : cartesDuJeu(cle)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relues à chaque ouverture de la fenêtre
    [cle, ouvert]
  );

  // Grille de la galerie (ou de l'album) du compte : connectée, relue à l'ouverture et après synchronisation
  const [cartesGrille, setCartesGrille] = useState<CarteGalerie[]>([]);
  useEffect(() => {
    if (!ouvert || !aUneGalerie(cle)) return;
    const relire = () => setCartesGrille(cartesGalerie(cle));
    relire();
    void synchroniserGaleries(); // connecté : la galerie du compte est relue en base
    window.addEventListener(EVENEMENT_SYNC_GALERIES, relire);
    return () => window.removeEventListener(EVENEMENT_SYNC_GALERIES, relire);
  }, [ouvert, cle]);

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
          { cle: "rythme", titre: "Mon rythme", reglage: { mode: "rythme" } },
          { cle: "defaut", titre: "Par défaut", reglage: { mode: "defaut" } },
        ] as Option[],
        titreCartes: "",
      };
    }
    const favoris: Option = { cle: "favoris", titre: "Favoris", reglage: undefined };
    if (cle === "miroire") {
      return {
        modes: [
          favoris,
          { cle: "rythme", titre: "Mon rythme / Par défaut", reglage: { mode: "rythme" } },
        ] as Option[],
        titreCartes: "Galerie",
      };
    }
    return {
      modes: [favoris, { cle: "aleatoire", titre: "Aléatoire", reglage: { mode: "aleatoire" } }] as Option[],
      titreCartes: "Album",
    };
  }, [cle]);

  const estChoisie = (o: Option) => {
    if (cle === "roue") return (reglage?.mode === "rythme" ? "rythme" : "defaut") === o.cle;
    if (!reglage) return o.cle === "favoris";
    if (reglage.mode === "carte") return false; // une carte de la grille est choisie, aucun mode
    return o.reglage?.mode === reglage.mode;
  };

  const choisir = (o: Option) => {
    onChange(o.reglage);
    setOuvert(false);
  };

  const choisirCarte = (id: string) => {
    onChange({ mode: "carte", id });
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
        <span className="block text-sm font-semibold text-[var(--color-SOREA-V1)] truncate">{o.titre}</span>
        {o.detail && <span className="block text-xs text-[var(--color-Gris1-SOREA)]">{o.detail}</span>}
      </span>
      {estChoisie(o) && <Check size={16} className="shrink-0" style={{ color: "var(--color-SOREA-V1)" }} aria-hidden="true" />}
    </button>
  );

  // Une carte de la grille, dans le style de la galerie (ou de l'album) ouverte
  const carteGrille = (c: CarteGalerie) => {
    const choisie = reglage?.mode === "carte" && reglage.id === c.id;
    const image = c.images && c.images.length > 0 ? (typeof c.images[0] === "string" ? c.images[0] : c.images[0].url) : null;
    return (
      <button
        key={c.id}
        type="button"
        aria-pressed={choisie}
        onClick={() => choisirCarte(c.id)}
        title={c.title || "Sans titre"}
        className={`relative aspect-square rounded-2xl overflow-hidden border text-left transition-all cursor-pointer hover:scale-[1.03] ${
          choisie ? "border-[var(--color-SOREA-V1)] ring-2 ring-purple-200" : "border-[var(--color-SOREA-V1)]/20 hover:border-[var(--color-SOREA-V1)]/60"
        }`}
      >
        {cle === "appareil" ? (
          <>
            {image ? (
              <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
            ) : (
              <span className="absolute inset-0 bg-purple-50" />
            )}
            <span className="absolute inset-x-0 bottom-0 bg-black/45 text-white text-[11px] font-semibold px-2 py-1 truncate">
              {c.title || "Sans titre"}
            </span>
          </>
        ) : (
          <span className="absolute inset-0 bg-purple-50 p-2.5 flex flex-col items-center justify-center text-center gap-1">
            <span className="text-[13px] font-bold text-purple-950 truncate max-w-full">{c.title || "Sans titre"}</span>
            {c.text && <span className="text-[11px] italic text-purple-800 line-clamp-3 whitespace-pre-line">&quot;{c.text}&quot;</span>}
          </span>
        )}
        {choisie && (
          <span className="absolute top-1.5 right-1.5 flex items-center justify-center w-5 h-5 rounded-full shadow" style={{ backgroundColor: VIOLET }}>
            <Check size={13} className="text-white" aria-hidden="true" />
          </span>
        )}
      </button>
    );
  };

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
              className="relative w-full max-w-md max-h-[85vh] overflow-y-auto shadow-2xl"
              style={{ backgroundColor: "var(--color-Blanc-Violet)", borderRadius: 20, border: `1px solid ${VIOLET}`, padding: 24 }}
            >
              <button
                type="button"
                onClick={() => setOuvert(false)}
                aria-label="Fermer"
                className="absolute top-3 right-3 text-[var(--color-SOREA-V1)] hover:text-[var(--color-SOREA-V1)] cursor-pointer"
              >
                <X size={20} />
              </button>
              <h3 id="reglage-jeu-titre" className="text-xl font-bold text-[var(--color-SOREA-V1)] pr-6" style={{ fontFamily: "Boska, serif" }}>
                {nom} : point de départ
              </h3>
              <p className="text-xs text-[var(--color-Gris1-SOREA)] mt-1 mb-4">
                Quand ta routine lance ce jeu, il s&apos;ouvre directement ici. Tu pourras toujours changer en mettant sur pause.
              </p>
              <div role="radiogroup" aria-label="Mode" className="flex flex-col gap-2">
                {modes.map(bouton)}
              </div>
              {aUneGalerie(cle) && (
                <>
                  <p className="text-sm font-semibold text-[var(--color-SOREA-V1)] mt-5 mb-2">{titreCartes}</p>
                  {cartesGrille.length === 0 ? (
                    <p className="text-xs italic text-[var(--color-Gris1-SOREA)]">Rien pour l&apos;instant.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" role="group" aria-label={titreCartes}>
                      {cartesGrille.map(carteGrille)}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
