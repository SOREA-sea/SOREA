"use client";

import React from "react";
import { MoreHorizontal, Pencil, Play, Trash2 } from "lucide-react";
import ZoneReservee from "./ZoneReservee";

// Titre d'un Fil Rouge sur les cartes (/challenge, /fil_rouge, /suivi) : le nom en gros titre (police Boska,
// en majuscules), l'image « pour » centrée par rapport à lui, puis l'objectif dans la même police et la même
// taille, sans majuscules.
export function TitreFilRouge({
  titre,
  objectif,
  imagePour,
  couleurTitre,
  couleurObjectif,
}: {
  titre: string;
  objectif?: string;
  imagePour: string; // PourFilRougeFavoris.svg (carte violette du favori) ou PourFilRouge.svg (cartes claires)
  couleurTitre: string;
  couleurObjectif: string;
}) {
  // Échelle SOREA « Équilibré » : le Fil Rouge n'utilise pas le grand Boska.
  // Titre = 2e Boska (28px) ; objectif = Satoshi 19px.
  const styleTitre: React.CSSProperties = {
    fontFamily: "var(--font-boska), serif",
    fontWeight: 700,
    fontSize: 28,
    lineHeight: 1.2,
    letterSpacing: "0.02em",
    margin: 0,
    overflowWrap: "anywhere",
  };
  const styleObjectif: React.CSSProperties = {
    fontFamily: "var(--font-satoshi), sans-serif",
    fontWeight: 400,
    fontSize: 19,
    lineHeight: 1.5,
    letterSpacing: "0.01em",
    margin: 0,
    overflowWrap: "anywhere",
  };
  return (
    <div className="flex flex-col items-center text-center self-stretch max-w-full">
      {/* Titre, image « pour » et objectif centrés les uns sous les autres, avec un peu d'air entre eux */}
      <h2 className="uppercase" style={{ ...styleTitre, color: couleurTitre }}>
        {titre || "Sans titre"}
      </h2>
      <img src={imagePour} alt="pour" className="object-contain" style={{ width: 88, height: 31, marginTop: 16 }} />
      <p style={{ ...styleObjectif, color: couleurObjectif, marginTop: 16 }}>{objectif || "—"}</p>
    </div>
  );
}

// Choix du menu « … » (même style que les menus Todo-List / Quotidien)
export const CLASSE_CHOIX =
  "flex items-center gap-3 text-base font-bold text-[#2D2A3E] p-3 rounded-xl transition-colors text-left cursor-pointer hover:text-SOREA-V1 hover:bg-purple-50";

// Bouton « … » des cartes de /fil_rouge et son menu : lancer (« Je m'engage », « Continuer mon Fil Rouge » ou
// « Je me lance ! »), « Modifier », « Supprimer ». Fermé par un clic ailleurs ou par Échap.
export function MenuFilRouge({
  libelleLancer,
  onLancer,
  onEdit,
  onDelete,
  fondBouton,
  couleurBouton,
  style,
}: {
  libelleLancer?: string; // absent : pas de lancement (Fil Rouge sans étape)
  onLancer?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  fondBouton: string;
  couleurBouton: string;
  style?: React.CSSProperties; // position du bouton
}) {
  const [ouvert, setOuvert] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOuvert(false);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche);
    };
  }, [ouvert]);

  const choisir = (action?: () => void) => {
    setOuvert(false);
    action?.();
  };

  return (
    <div ref={ref} className="absolute z-30" style={style}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOuvert((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        title="Actions"
        className="flex items-center justify-center rounded-full cursor-pointer transition-opacity hover:opacity-80"
        style={{ width: 36, height: 36, backgroundColor: fondBouton, color: couleurBouton }}
      >
        <MoreHorizontal size={20} />
      </button>
      {ouvert && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 mt-2 bg-white rounded-2xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 w-60 animate-scale-up"
        >
          {libelleLancer && onLancer && (
            // Réservé aux comptes (sinon « Connecte-toi pour continuer »)
            <ZoneReservee>
              <button type="button" role="menuitem" onClick={() => choisir(onLancer)} className={CLASSE_CHOIX}>
                <Play size={18} /> {libelleLancer}
              </button>
            </ZoneReservee>
          )}
          {onEdit && (
            <button type="button" role="menuitem" onClick={() => choisir(onEdit)} className={CLASSE_CHOIX}>
              <Pencil size={18} /> Modifier
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              onClick={() => choisir(onDelete)}
              className={`${CLASSE_CHOIX} !text-[var(--color-SOREA-Red)] hover:!bg-red-50`}
            >
              <Trash2 size={18} /> Supprimer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
