"use client";

import React from "react";
import { aujourdhuiTexte } from "@/lib/parcoursFilRouge";
import { EVENEMENT_FUSEAU } from "@/lib/fuseauCompte";

interface StreakTrackerProps {
  // Au lieu d'index de 0 à 6 saisis à la main, on passe les vraies dates de validation 
  // sous forme de chaînes de caractères (ex: ["2026-07-18", "2026-07-19"])
  datesValides?: string[];
  // Premier jour de la série (AAAA-MM-JJ) : la « semaine de série » part de ce jour (1er cercle en bas),
  // pas du lundi. Absent : la série en cours (ou aujourd'hui si aucune)
  debutSerie?: string;
}

// Date du jour en AAAA-MM-JJ, à l'heure locale (toISOString donnait la date UTC : décalage d'un jour vers minuit)
const dateLocale = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Streak global de /fil_rouge (colonne flottante à gauche) : la semaine de série présentée de haut en bas.
// (L'ancienne version horizontale, celle de /suivi, a été retirée.)
export default function StreakTracker({ datesValides = [], debutSerie }: StreakTrackerProps) {
  const NOMS_JOURS = ['Di', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sa']; // index de getDay()

  // Quand le fuseau du compte arrive (ParcoursFilRouge le met en cache), on recalcule « aujourd'hui »
  const [, setTickFuseau] = React.useState(0);
  React.useEffect(() => {
    const maj = () => setTickFuseau((t) => t + 1);
    window.addEventListener(EVENEMENT_FUSEAU, maj);
    return () => window.removeEventListener(EVENEMENT_FUSEAU, maj);
  }, []);

  // 1. Date du jour, au fuseau enregistré du compte (comme le serveur), pas à celui de l'appareil
  const [ya, mo, da] = aujourdhuiTexte().split("-").map(Number);
  const aujourdhui = new Date(ya, mo - 1, da);

  // 2. « Semaine de série » : 7 jours à partir du premier jour de la série (un mercredi si elle a commencé un
  // mercredi). Sans début connu : début de la série en cours, ou aujourd'hui. Passé 7 jours, nouvelle semaine.
  const valides = new Set(datesValides); // jours validés de la série
  const debutSemaine = (() => {
    if (debutSerie && /^\d{4}-\d{2}-\d{2}$/.test(debutSerie)) {
      const [a, m, j] = debutSerie.split("-").map(Number);
      return new Date(a, m - 1, j);
    }
    const d = new Date(aujourdhui);
    if (!valides.has(dateLocale(d))) d.setDate(d.getDate() - 1);
    if (!valides.has(dateLocale(d))) return new Date(aujourdhui);
    while (valides.has(dateLocale(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)))) d.setDate(d.getDate() - 1);
    return d;
  })();
  // Série plus longue que 7 jours : on montre la semaine (de 7 jours) en cours
  const ecart = Math.round((aujourdhui.getTime() - debutSemaine.getTime()) / 86400000);
  if (ecart >= 7) debutSemaine.setDate(debutSemaine.getDate() + Math.floor(ecart / 7) * 7);
  const joursSemaineBase = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(debutSemaine);
    d.setDate(debutSemaine.getDate() + i);
    return NOMS_JOURS[d.getDay()];
  });

  // Design « Série actuelle » : les 7 jours de la semaine en cours, une fleur ouverte pour un jour validé.

    // Série actuelle : jours validés d'affilée jusqu'à aujourd'hui (ou hier si aujourd'hui n'est pas encore validé)
    const curseur = new Date(aujourdhui);
    if (!valides.has(dateLocale(curseur))) curseur.setDate(curseur.getDate() - 1);
    let serie = 0;
    while (valides.has(dateLocale(curseur))) {
      serie++;
      curseur.setDate(curseur.getDate() - 1);
    }

    const CERCLE = "var(--color-Rose-feature)"; // même fond pour tous les cercles, fleur ouverte comprise
    // Tailles qui s'adaptent à la hauteur de l'écran (vh) : le streak entier reste visible sous la navbar
    const TAILLE_CERCLE = "clamp(26px, 4.4vh, 40px)";
    const ESPACE = "clamp(6px, 1.7vh, 18px)";
    return (
      <div
        className="flex flex-col"
        style={{
          width: 210,
          borderRadius: 24,
          padding: "clamp(12px, 2.2vh, 20px) 18px",
          maxHeight: "calc(100vh - 110px)",
          // Dégradé de deux violets, à 25 % d'opacité
          background: "linear-gradient(180deg, rgba(192,187,252,0.25) 0%, rgba(154,141,248,0.25) 50%)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
        }}
      >
        <p className="font-bold" style={{ color: "#1E1E1E", fontSize: 15, margin: 0 }}>Série actuelle</p>
        <div className="flex items-center gap-2" style={{ marginTop: 12 }}>
          <span className="flex items-center justify-center shrink-0 rounded-full" style={{ width: 34, height: 34, backgroundColor: CERCLE }}>
            <img src="/image_Design-SOREA/Sakura.svg" alt="" style={{ width: 22, height: 22 }} className="object-contain" />
          </span>
          <span style={{ color: "#1E1E1E", fontSize: 13 }}>
            {serie} {serie > 1 ? "jours consécutifs" : "jour consécutif"}
          </span>
        </div>

        {/* Les 7 jours de la semaine de série (1er jour en bas, 7e en haut : on monte au fil de la progression), reliés par la ligne en dégradé */}
        <div className="relative flex flex-col-reverse items-center" style={{ margin: "clamp(10px, 2.6vh, 28px) 0", gap: ESPACE }}>
          <span
            aria-hidden="true"
            className="absolute"
            style={{
              top: 20,
              bottom: 20,
              left: "50%",
              width: 3,
              transform: "translateX(-50%)",
              borderRadius: 3,
              background: "linear-gradient(180deg, var(--color-SOREA-V1) 50%, #E87EC0 100%)",
            }}
          />
          {joursSemaineBase.map((jour, index) => {
            const dateJour = new Date(debutSemaine);
            dateJour.setDate(debutSemaine.getDate() + index);
            const estComplete = valides.has(dateLocale(dateJour));
            return (
              <span
                key={index}
                title={`${jour} : ${estComplete ? "jour validé" : "pas encore validé"}`}
                aria-label={`${jour} : ${estComplete ? "jour validé" : "pas encore validé"}`}
                className="relative z-10 flex items-center justify-center rounded-full"
                style={{ width: TAILLE_CERCLE, height: TAILLE_CERCLE, backgroundColor: CERCLE }}
              >
                <img
                  src={estComplete ? "/image_Design-SOREA/Sakura.svg" : "/image_Design-SOREA/BoutonRose.svg"}
                  alt=""
                  className="object-contain select-none"
                  style={{ width: estComplete ? "70%" : "55%", height: estComplete ? "70%" : "55%" }}
                />
              </span>
            );
          })}
        </div>

        <div className="text-right">
          <p className="font-bold" style={{ color: "var(--color-SOREA-V1)", fontSize: 15, margin: 0 }}>Magnifique !</p>
          <p style={{ color: "#1E1E1E", fontSize: 12, margin: "10px 0 0", lineHeight: 1.5 }}>
            Continue tes efforts,
            <br />
            <span style={{ color: "#8B5CF6" }}>tu rayonnes de plus en plus</span>
          </p>
        </div>
      </div>
    );
}
