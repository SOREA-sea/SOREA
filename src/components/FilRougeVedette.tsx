"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { FilRougeItem, getFeature } from "../lib/favorites-store";
import { estEngage, sEngager } from "../lib/parcoursFilRouge";

// Nom affiché sous chaque jeu du Fil Rouge (aussi utilisé par les cartes de « Mon fil rouge » dans /suivi)
export const NOM_JEU: Record<string, string> = {
  /*fleure: "Wim Hof",*/
  miroire: "Miroir",
  appareil: "Visualise toi",
  /*enveloppe: "Mot à moi",*/
  roue: "Spinner",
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
const BLANC_TITRE = "#FBFAFF";
const BLANC_TEXTE = "#FEF0F9";

// Fil Rouge mis en favori, mis en avant sur /challenge (design « VOTRE FIL ROUGE SOREA ») :
// partie gauche en verre (titre, nom du Fil Rouge, « pour », objectif), partie droite violette
// (numéros manuscrits au-dessus des jeux, dans l'ordre du parcours) et « SOREA » à la verticale.
// Toute la carte lance le parcours (première étape), comme « Jouer directement ».
export default function FilRougeVedette({ item }: { item: FilRougeItem }) {
  const router = useRouter();

  // Le favori : « Je m'engage » (engagement de 7 jours), puis « Continuer mon Fil Rouge »
  const lancer = () => {
    // Reprend au jeu où on s'était arrêté aujourd'hui ; ?play=true : directement l'activité
    const lien = sEngager(item);
    if (lien) router.push(lien);
  };
  const [engage, setEngage] = React.useState(false);
  React.useEffect(() => {
    const lire = () => setEngage(estEngage(item.id));
    lire();
    window.addEventListener("focus", lire);
    return () => window.removeEventListener("focus", lire);
  }, [item.id]);
  const libelle = engage ? "Continuer mon Fil Rouge" : "Je m'engage";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={lancer}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), lancer())}
      title={libelle}
      aria-label={`${libelle} : ${item.title}`}
      className="relative w-full flex flex-col md:flex-row overflow-hidden cursor-pointer transition-transform hover:-translate-y-0.5"
      style={{ backgroundColor: "#7F4DC5", borderRadius: 20, minHeight: 300 }}
    >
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
          padding: "36px 32px",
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
        <h2
          className="uppercase"
          style={{
            fontFamily: "var(--font-boska), serif",
            fontWeight: 700,
            fontSize: 44,
            lineHeight: 1.12,
            letterSpacing: "0.02em",
            color: BLANC_TITRE,
            margin: 0,
          }}
        >
          Votre fil rouge SOREA
        </h2>

        {/* Bloc à la largeur de la phrase la plus longue : « pour » centré par rapport aux deux phrases */}
        <div className="mt-5 flex flex-col gap-1 self-start" style={{ color: BLANC_TEXTE }}>
          <p className="text-lg font-semibold" style={{ margin: 0 }}>{item.title || "Sans titre"}</p>
          <p className="text-sm italic self-center" style={{ margin: 0, color: "#CEFFFD" }}>pour</p>
          <p className="text-base" style={{ margin: 0 }}>{item.objectif || "—"}</p>
        </div>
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
            fontSize: 18,
            color: BLANC_TEXTE,
            opacity: 0.75,
          }}
        >
          SOREA
        </span>

        <div className="w-full flex flex-col items-center" style={{ maxWidth: 520 }}>
          {IMAGE_NUMEROS[item.steps.length] && (
            <img src={IMAGE_NUMEROS[item.steps.length]} alt="" className="object-contain" style={{ width: "82%", maxHeight: 70 }} />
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
