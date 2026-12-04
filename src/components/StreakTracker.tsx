"use client";

import React from "react";

interface StreakTrackerProps {
  // Au lieu d'index de 0 à 6 saisis à la main, on passe les vraies dates de validation 
  // sous forme de chaînes de caractères (ex: ["2026-07-18", "2026-07-19"])
  datesValides?: string[];
  floating?: boolean;
  vertical?: boolean; // semaine présentée de haut en bas (streak global de /fil_rouge)
  // Premier jour de la série (AAAA-MM-JJ) : la « semaine de série » part de ce jour (1er cercle en bas),
  // pas du lundi. Absent : la série en cours (ou aujourd'hui si aucune)
  debutSerie?: string;
}

// Date du jour en AAAA-MM-JJ, à l'heure locale (toISOString donnait la date UTC : décalage d'un jour vers minuit)
const dateLocale = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function StreakTracker({ datesValides = [], floating = false, vertical = false, debutSerie }: StreakTrackerProps) {
  const NOMS_JOURS = ['Di', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sa']; // index de getDay()

  // 1. Obtenir la date du jour actuel
  const aujourdhui = new Date();
  aujourdhui.setHours(0, 0, 0, 0);

  // 2. « Semaine de série » : 7 jours à partir du premier jour de la série (un mercredi si elle a commencé un
  // mercredi). Sans début connu : début de la série en cours, ou aujourd'hui. Passé 7 jours, nouvelle semaine.
  const valides0 = new Set(datesValides);
  const debutSemaine = (() => {
    if (debutSerie && /^\d{4}-\d{2}-\d{2}$/.test(debutSerie)) {
      const [a, m, j] = debutSerie.split("-").map(Number);
      return new Date(a, m - 1, j);
    }
    const d = new Date(aujourdhui);
    if (!valides0.has(dateLocale(d))) d.setDate(d.getDate() - 1);
    if (!valides0.has(dateLocale(d))) return new Date(aujourdhui);
    while (valides0.has(dateLocale(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)))) d.setDate(d.getDate() - 1);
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

  // Version verticale (streak global de /fil_rouge) : design « Série actuel ».
  // Mêmes données : les 7 jours de la semaine en cours, une fleur ouverte pour un jour validé.
  if (vertical) {
    const valides = new Set(datesValides);
    const versTexte = dateLocale;

    // Série actuelle : jours validés d'affilée jusqu'à aujourd'hui (ou hier si aujourd'hui n'est pas encore validé)
    const curseur = new Date(aujourdhui);
    if (!valides.has(versTexte(curseur))) curseur.setDate(curseur.getDate() - 1);
    let serie = 0;
    while (valides.has(versTexte(curseur))) {
      serie++;
      curseur.setDate(curseur.getDate() - 1);
    }

    const CERCLE = "#FEF0F9"; // même fond pour tous les cercles, fleur ouverte comprise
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
        <p className="font-bold" style={{ color: "#1E1E1E", fontSize: 15, margin: 0 }}>Série actuel</p>
        <div className="flex items-center gap-2" style={{ marginTop: 12 }}>
          <span className="flex items-center justify-center shrink-0 rounded-full" style={{ width: 34, height: 34, backgroundColor: CERCLE }}>
            <img src="/image_Design-SOREA/Sakura.svg" alt="" style={{ width: 22, height: 22 }} className="object-contain" />
          </span>
          <span style={{ color: "#1E1E1E", fontSize: 13 }}>
            {serie} {serie > 1 ? "Jours consécutifs" : "Jour consécutif"}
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
              background: "linear-gradient(180deg, #7F4DC5 50%, #E87EC0 100%)",
            }}
          />
          {joursSemaineBase.map((jour, index) => {
            const dateJour = new Date(debutSemaine);
            dateJour.setDate(debutSemaine.getDate() + index);
            const estComplete = valides.has(versTexte(dateJour));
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
          <p className="font-bold" style={{ color: "#7F4DC5", fontSize: 15, margin: 0 }}>Magnifique !</p>
          <p style={{ color: "#1E1E1E", fontSize: 12, margin: "10px 0 0", lineHeight: 1.5 }}>
            Continue tes efforts,
            <br />
            <span style={{ color: "#8B5CF6" }}>tu rayonne de plus en plus</span>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${floating ? "w-full rounded-2xl border-2 border-[#8B47FF] bg-white/95 p-4 shadow-xl backdrop-blur" : "w-full max-w-3xl my-6 mx-auto"} flex flex-col items-center z-10`}>

      <div className={`${floating ? "mb-4 gap-3" : "max-w-[592px] mx-auto mb-6 gap-3"} flex flex-col w-full`}>
        
        {/* SECTION : LETTRES DES JOURS */}
        <div className="flex justify-between px-2">
          {joursSemaineBase.map((jour, index) => {
            // On calcule la vraie date correspondant à ce jour de la semaine
            const dateJour = new Date(debutSemaine);
            dateJour.setDate(debutSemaine.getDate() + index);
            const dateString = dateLocale(dateJour); // Format YYYY-MM-DD

            // Automatique : Le jour est complété si sa date est présente dans le tableau du Fil Rouge
            const estComplete = datesValides.includes(dateString);
            
            return (
              <div 
                key={`text-${index}`} 
                className={`w-12 text-center font-bold text-xl ${estComplete ? 'text-[#FF4F6E]' : 'text-[#5A37AC]'}`}
              >
                {jour}
              </div>
            );
          })}
        </div>
        
        {/* SECTION : LIGNE CONTINUE ET NŒUDS */}
        <div className="relative flex justify-between px-2 items-center h-12">
          <div className="absolute left-[24px] right-[24px] h-[10px] bg-[#5A37AC] rounded-full z-0"></div>
          
          {joursSemaineBase.map((_, index) => {
            const dateJour = new Date(debutSemaine);
            dateJour.setDate(debutSemaine.getDate() + index);
            const dateString = dateLocale(dateJour);

            const estComplete = datesValides.includes(dateString);

            return (
              <div key={`node-${index}`} className="w-12 h-12 flex items-center justify-center z-10">
                {estComplete ? (
                  <img 
                    src="/image_icone/Sakura.svg" 
                    alt="Fleur de Sakura" 
                    className="w-9 h-9 object-contain drop-shadow-sm select-none"
                  />
                ) : (
                  <div className="w-6 h-6 bg-[#B9ADB4] rounded-full border-2 border-white"></div>
                )}
              </div>
            );
          })}
        </div>
        
      </div>

      <div className={`${floating ? "gap-1" : "gap-2"} flex flex-col items-center`}>
        <h3 className="flex items-center justify-center gap-2 text-[#212121] font-semibold text-sm">
          <img src="/image_icone/Sakura.svg" alt="Fleur" className="w-5 h-5 object-contain" />
          {datesValides.length} {datesValides.length > 1 ? "jours validés" : "jour validé"} au total !
        </h3>
      </div>
      
    </div>
  );
}