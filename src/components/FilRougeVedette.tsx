"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Compass, Play, Star } from "lucide-react";
import { FilRougeItem, getFeature } from "../lib/favorites-store";
import { EVENEMENT_PARCOURS, estEngage, sEngager } from "../lib/parcoursFilRouge";
import { CLASSE_CHOIX, MenuFilRouge, TitreFilRouge } from "./MenuFilRouge";
import ZoneReservee from "./ZoneReservee";

// Nom affiché sous chaque jeu du Fil Rouge (aussi utilisé par les cartes de « Mon fil rouge » dans /suivi)
export const NOM_JEU: Record<string, string> = {
  /*fleure: "Wim Hof",*/
  miroire: "Affirmation",
  appareil: "Visualisation",
  /*enveloppe: "Mot à moi",*/
  roue: "Défis",
};

// Numéros manuscrits affichés au-dessus des jeux, selon le nombre de jeux du Fil Rouge
const IMAGE_NUMEROS: Record<number, string> = {
  1: "/image_Design-SOREA/FilRougePink1.svg",
  2: "/image_Design-SOREA/FilRougePink2.svg",
  3: "/image_Design-SOREA/FilRougePink3.svg",
  4: "/image_Design-SOREA/FilRougePink4.svg",
  5: "/image_Design-SOREA/FilRougePink5.svg",
};

// Couleurs du design : gros titre et reste des textes
const BLANC_TITRE = "var(--color-Blanc-Violet)";
const BLANC_TEXTE = "var(--color-Rose-feature)";

// Fil Rouge mis en favori, mis en avant sur /challenge et en tête de /fil_rouge (même carte, mêmes règles) :
// partie gauche en verre (nom du Fil Rouge en gros titre, image « pour » centrée sous lui, objectif dans la
// même police), partie droite violette (numéros manuscrits au-dessus des jeux, dans l'ordre du parcours) et
// « SOREA » à la verticale.
// - Sans menu (/challenge) : un clic sur la carte ouvre un volet, à l'endroit cliqué, avec deux choix :
//   « Je m'engage » (ou « Continuer mon Fil Rouge », réservé aux comptes) et « Explorer les Fils Rouges »
//   (/fil_rouge, ouvert à toutes).
// - Avec menu (/fil_rouge : onEdit / onDelete donnés) : la carte ne se lance plus d'un clic ; « Je m'engage »
//   (ou « Continuer mon Fil Rouge »), « Modifier » et « Supprimer » s'ouvrent depuis le bouton « … ».
type Props = {
  item: FilRougeItem;
  onEdit?: () => void;
  onDelete?: () => void;
};

export default function FilRougeVedette({ item, onEdit, onDelete }: Props) {
  const router = useRouter();
  const avecMenu = !!(onEdit || onDelete);

  // Le favori : « Je m'engage » (engagement de 7 jours), puis « Continuer mon Fil Rouge »
  const lancer = () => {
    // Reprend au jeu où on s'était arrêté aujourd'hui ; ?play=true : directement l'activité
    const lien = sEngager(item);
    if (lien) router.push(lien);
  };
  const [engage, setEngage] = React.useState(false);
  React.useEffect(() => {
    // Relu aussi dès que l'engagement change sur la page (abandon, « Je m'engage », synchronisation),
    // pas seulement au retour sur l'onglet
    const lire = () => setEngage(estEngage(item.id));
    lire();
    window.addEventListener("focus", lire);
    window.addEventListener(EVENEMENT_PARCOURS, lire);
    window.addEventListener("storage", lire);
    return () => {
      window.removeEventListener("focus", lire);
      window.removeEventListener(EVENEMENT_PARCOURS, lire);
      window.removeEventListener("storage", lire);
    };
  }, [item.id]);
  const libelle = engage ? "Continuer mon Fil Rouge" : "Je m'engage";

  // /challenge : volet des deux choix, placé là où on a cliqué (sans dépasser de la carte). Fermé par un clic
  // ailleurs ou par Échap.
  const carteRef = React.useRef<HTMLDivElement>(null);
  const voletRef = React.useRef<HTMLDivElement>(null);
  const [volet, setVolet] = React.useState<{ x: number; y: number } | null>(null);
  const ouvrirVolet = (clientX?: number, clientY?: number) => {
    const carte = carteRef.current?.getBoundingClientRect();
    if (!carte) return;
    const x = clientX === undefined ? carte.width / 2 - 120 : clientX - carte.left;
    const y = clientY === undefined ? carte.height / 2 - 60 : clientY - carte.top;
    setVolet({
      x: Math.max(12, Math.min(x, carte.width - 252)), // volet de 240 px de large
      y: Math.max(12, Math.min(y, carte.height - 140)),
    });
  };
  React.useEffect(() => {
    if (!volet) return;
    const clic = (e: MouseEvent) => {
      if (!voletRef.current?.contains(e.target as Node)) setVolet(null);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setVolet(null);
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche);
    };
  }, [volet]);

  return (
    <div
      ref={carteRef}
      role={avecMenu ? undefined : "button"}
      tabIndex={avecMenu ? undefined : 0}
      onClick={avecMenu ? undefined : (e) => (volet ? setVolet(null) : ouvrirVolet(e.clientX, e.clientY))}
      onKeyDown={
        avecMenu ? undefined : (e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), ouvrirVolet())
      }
      aria-haspopup={avecMenu ? undefined : "menu"}
      aria-expanded={avecMenu ? undefined : !!volet}
      aria-label={`Fil Rouge favori : ${item.title}`}
      className={`relative w-full flex flex-col md:flex-row overflow-hidden ${avecMenu ? "" : "cursor-pointer transition-transform hover:-translate-y-0.5"}`}
      style={{ backgroundColor: "var(--color-SOREA-V1)", borderRadius: 20, height: 300, maxWidth: 960, marginInline: "auto" }}
    >
      {/* /challenge : volet des deux choix */}
      {volet && (
        <div
          ref={voletRef}
          role="menu"
          onClick={(e) => e.stopPropagation()}
          className="absolute z-30 bg-white rounded-2xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 w-60 animate-scale-up cursor-default"
          style={{ left: volet.x, top: volet.y }}
        >
          {item.steps.length > 0 && (
            // Réservé aux comptes (sinon « Connecte-toi pour continuer »)
            <ZoneReservee>
              <button
                type="button"
                role="menuitem"
                autoFocus
                onClick={() => {
                  setVolet(null);
                  lancer();
                }}
                className={CLASSE_CHOIX}
              >
                <Play size={18} /> {libelle}
              </button>
            </ZoneReservee>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setVolet(null);
              router.push("/fil_rouge");
            }}
            className={CLASSE_CHOIX}
          >
            <Compass size={18} /> Explorer les Fils Rouges
          </button>
        </div>
      )}
      {/* Reflets doux derrière le verre, pour que l'effet de verre se voie */}
      <span
        aria-hidden="true"
        className="absolute pointer-events-none"
        style={{ left: -80, top: -90, width: 320, height: 320, borderRadius: "50%", background: "radial-gradient(circle, rgba(226,86,179,0.22) 0%, rgba(226,86,179,0) 70%)" }}
      />
      <span
        aria-hidden="true"
        className="absolute pointer-events-none"
        style={{ left: 220, bottom: -120, width: 300, height: 300, borderRadius: "50%", background: "radial-gradient(circle, rgba(192,172,255,0.55) 0%, rgba(192,172,255,0) 70%)" }}
      />

      {/* PARTIE GAUCHE : effet de verre (lumière -45°, givre, réfraction) */}
      <div
        className="relative flex flex-col justify-center md:shrink-0"
        style={{
          padding: avecMenu ? "56px 32px 36px" : "36px 32px", // /fil_rouge : place pour l'étoile et le « … »
          background: "linear-gradient(135deg, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.10) 45%, rgba(255,255,255,0.06) 100%)",
          backdropFilter: "blur(14px) saturate(140%)",
          WebkitBackdropFilter: "blur(14px) saturate(140%)",
          borderRight: "1px solid rgba(255,255,255,0.28)",
          boxShadow:
            "inset 1px 1px 0 rgba(255,255,255,0.45), inset -1px -1px 0 rgba(255,255,255,0.08), inset 0 0 40px rgba(255,255,255,0.08)",
          borderRadius: "20px 0 0 20px",
          flexBasis: "min(424px, 42%)", // 424 px comme le design, moins sur les écrans étroits
        }}
      >
        {/* /fil_rouge : étoile du favori en haut à gauche (même couleur que dans /suivi) */}
        {avecMenu && (
          <span
            title="Fil Rouge favori"
            aria-label="Fil Rouge favori"
            className="absolute flex items-center justify-center"
            style={{ top: 12, left: 12, width: 36, height: 36 }}
          >
            <Star size={20} style={{ color: BLANC_TITRE, fill: BLANC_TITRE }} />
          </span>
        )}
        <TitreFilRouge
          titre={item.title}
          objectif={item.objectif}
          imagePour="/image_Design-SOREA/PourFilRougeFavoris.svg"
          couleurTitre={BLANC_TITRE}
          couleurObjectif={BLANC_TEXTE}
        />

        {/* /fil_rouge : bouton « … » en haut à droite du verre, menu des actions */}
        {avecMenu && (
          <MenuFilRouge
            libelleLancer={item.steps.length > 0 ? libelle : undefined}
            onLancer={lancer}
            onEdit={onEdit}
            onDelete={onDelete}
            fondBouton="rgba(255,255,255,0.18)"
            couleurBouton={BLANC_TITRE}
            style={{ top: 14, right: 14 }}
          />
        )}
      </div>

      {/* PARTIE DROITE : numéros manuscrits, puis les jeux dans l'ordre du Fil Rouge */}
      <div className="relative flex-1 flex flex-col items-center justify-center" style={{ padding: "28px 56px 28px 24px" }}>
        {/* SOREA à la verticale, en haut à droite */}
        <span
          aria-hidden="true"
          className="absolute uppercase"
          style={{
            top: 22,
            right: 18,
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            letterSpacing: "0.35em",
            fontSize: 19,
            color: BLANC_TEXTE,
            opacity: 0.75,
          }}
        >
          SOREA
        </span>

        <div className="w-full flex flex-col items-center" style={{ maxWidth: 520 }}>
          {IMAGE_NUMEROS[item.steps.length] && (
            <img src={IMAGE_NUMEROS[item.steps.length]} alt="" className="object-contain" style={{ width: "82%", maxHeight: 44 }} />
          )} {/* largeur des numéros manuscrits */}

          <div
            className="w-full grid items-end gap-x-2 mt-2"
            style={{ gridTemplateColumns: `repeat(${Math.max(item.steps.length, 1)}, minmax(0, 1fr))` }}
          >
            {item.steps.map((cle) => {
              const jeu = getFeature(cle);
              return (
                <div key={cle} className="flex flex-col items-center gap-2">
                  <div className="flex items-end justify-center" style={{ height: 84 }}>
                    <img
                      src={jeu.src}
                      alt=""
                      className="object-contain drop-shadow-md"
                      style={{ maxWidth: "min(88px, 100%)", maxHeight: 84, width: "auto", height: "auto" }}
                      draggable={false}
                    />
                  </div>
                  <span className="text-sm text-center leading-tight" style={{ color: BLANC_TEXTE }}>
                    {NOM_JEU[cle] ?? jeu.alt}
                  </span>
                </div>
              );
            })}
            {item.steps.length === 0 && (
              <span className="text-sm italic text-center" style={{ color: BLANC_TEXTE }}>Aucune étape définie</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
