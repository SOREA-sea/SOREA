"use client";

import type { Ref } from "react";

export type CategorieCarteDefi = "bien-etre" | "sport" | "nutrition";

// Ce qui change d'une roue à l'autre dans la card du défi : halo de l'icône, couleur du titre, séparateur
const COULEURS_CARTE: Record<CategorieCarteDefi, { halo: string; titre: string; separateur: string }> = {
  "bien-etre": {
    halo: "radial-gradient(circle, var(--color-SOREA-V1) 0%, rgba(127,77,197,0.5) 50%, rgba(127,77,197,0) 100%)",
    titre: "var(--color-SOREA-V1)",
    separateur: "/image_Design-SOREA/DividingLinePurple.svg",
  },
  nutrition: {
    halo: "radial-gradient(circle, var(--color-SOREA-R1) 25%, rgba(226,86,179,0) 100%)",
    titre: "var(--color-SOREA-R1)",
    separateur: "/image_Design-SOREA/DividingLinePink.svg",
  },
  sport: {
    halo: "radial-gradient(circle, var(--color-SOREA-B1) 0%, rgba(0,206,201,0) 100%)",
    titre: "var(--color-SOREA-B1)",
    separateur: "/image_Design-SOREA/DividingLineBlue.svg",
  },
};

// Fond et bulle d'aide de la card, comme dans le thème de chaque roue (THEMES[...].bgCarte / borderCarte)
export const FOND_CARTE: Record<CategorieCarteDefi, { fond: string; bulle: string }> = {
  "bien-etre": { fond: "var(--color-FondApaisant)", bulle: "var(--color-SOREA-V1)" },
  nutrition: { fond: "var(--color-FondApaisant)", bulle: "var(--color-SOREA-R1)" },
  sport: { fond: "var(--color-Blanc-Violet)", bulle: "var(--color-SOREA-B1)" },
};

// LA CARTE DE DÉFI des roues (Bien-être, Nutrition, Sport), en un seul endroit :
// affichée après avoir tourné la roue, et telle quelle depuis la Todo-List du calendrier.
export default function CarteDefi({
  categorie,
  iconPath,
  nom,
  description,
  defiDuJour,
  objectifs,
  fond,
  bulle,
  masquee = false,
  carteRef,
}: {
  categorie: CategorieCarteDefi;
  iconPath?: string;
  nom?: string;
  description?: string;
  defiDuJour?: string;
  objectifs: string[];
  fond: string; // theme.bgCarte
  bulle: string; // theme.borderCarte (fond de la bulle d'aide)
  masquee?: boolean; // la roue la masque quand le formulaire « Je ne peux pas réaliser ce défi » s'affiche
  carteRef?: Ref<HTMLDivElement>;
}) {
  const couleurs = COULEURS_CARTE[categorie];
  return (
    <div
      ref={carteRef}
      className={`w-full rounded-[24px] p-[30px_24px] shadow-[0px_10px_30px_rgba(0,0,0,0.05)] flex-col ${masquee ? 'hidden' : 'flex'}`}
      style={{
        backgroundColor: fond,
        backgroundImage: `url("data:image/svg+xml,%3csvg width='100%25' height='100%25' xmlns='http://www.w3.org/2000/svg'%3e%3crect width='100%25' height='100%25' fill='none' rx='24' ry='24' stroke='%237F4DC5' stroke-width='2' stroke-dasharray='10%2c 20'/%3e%3c/svg%3e")`
      }}
    >
      <div
        className="w-[72px] h-[72px] rounded-full border-[1.5px] flex items-center justify-center mx-auto mb-[15px] shadow-[0px_4px_12px_rgba(127,77,197,0.08)] transition-colors duration-500"
        style={{ background: couleurs.halo, borderColor: couleurs.titre, borderWidth: "2px" }}
      >
        {iconPath && <img src={iconPath} alt={nom} className="w-[40px] h-[40px] object-contain" />}
      </div>

      <div className="flex items-center justify-center gap-[6px] mb-[20px] relative">
        {/*Titre du défi*/}
        <strong
          className="text-[22px] font-[800] text-center transition-colors duration-500"
          style={{ color: couleurs.titre }}
        >
          {nom}
        </strong>

        <div className="relative flex items-center cursor-pointer group">
          <img
            src="/image_icone/Help.svg"
            alt="Aide"
            className="w-[18px] h-[18px] transition-transform duration-200 group-hover:scale-110"
          />
          <div
            className="invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-300 absolute bottom-[125%] left-1/2 -translate-x-1/2 w-[220px] rounded-[8px] px-[12px] py-[10px] text-[12px] leading-[1.4] text-white font-normal text-center shadow-lg z-20"
            style={{ backgroundColor: bulle }}
          >
            {description}
            <div
              className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-r-[5px] border-t-[5px] border-l-transparent border-r-transparent"
              style={{ borderTopColor: bulle }}
            />
          </div>
        </div>
      </div>

      <div className="text-[20px] font-semibold text-[var(--text-Ecriture)] text-center mb-[20px] leading-[1.4] px-[10px]">
        <span>Défi du jour :</span> <br />
        <span className="text-[20px] text-left font-medium mt-1 inline-block">{defiDuJour}</span>
      </div>

      <img src={couleurs.separateur} alt="Séparateur" className="w-full my-[15px] object-contain" />

      <div className="text-[15px] font-[600] text-[#1A1A1A] text-center mb-[15px]">Objectif</div>
      <ul className="text-[15px] leading-[1.6] text-[#333333] pl-[20px] m-0 list-disc">
        {objectifs.map((obj, i) => (
          <li key={i} className="font-medium mb-[12px]">{obj}</li>
        ))}
      </ul>
    </div>
  );
}
