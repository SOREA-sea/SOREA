"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// Destinataires des documents téléchargeables de /dashboard/suivi
export type DestinataireDocument = "toi" | "generaliste" | "gynecologue";

// Un destinataire : titre cliquable (mène au document à télécharger) + conseils
const DESTINATAIRES: { id: DestinataireDocument; titre: string; points: { gras?: string; texte: string }[] }[] = [
  {
    id: "toi",
    titre: "Pour toi-même",
    points: [
      {
        gras: "La synthèse du cycle.",
        texte:
          " C'est la plus personnelle, avec ton humeur et tes ressentis jour par jour, et elle permet de comparer un cycle à l'autre pour mieux te connaître.",
      },
    ],
  },
  {
    id: "generaliste",
    titre: "Médecin généraliste",
    points: [
      { gras: "Le rapport", texte: " s'il s'agit du cycle en général." },
      {
        gras: "La période",
        texte:
          " si tu consultes pour un souci précis (fatigue, migraines, douleurs depuis quelques semaines). Choisis les dates autour du problème, pour qu'il voie au jour le jour ce qui s'est passé.",
      },
    ],
  },
  {
    id: "gynecologue",
    titre: "Gynécologue",
    points: [
      {
        gras: "Le rapport.",
        texte:
          " C'est ce qu'il demande d'habitude : régularité, durée des cycles et des règles, retards, symptômes qui reviennent. Six ou douze cycles donnent une vraie tendance ; trois suffisent pour un premier rendez-vous.",
      },
      {
        gras: "En complément : une synthèse de cycle",
        texte:
          " si un cycle a été inhabituel (très long, règles douloureuses, retard). Le rapport donne la vue d'ensemble, la synthèse le détail de ce cycle-là.",
      },
    ],
  },
];

// Fenêtre d'aide « Le montrer à qui ? » : quel document téléchargé montrer à qui.
// Un clic sur un destinataire ferme la fenêtre et mène au document correspondant (onChoisir).
export default function AideDocumentsSuivi({
  onChoisir,
  onFermer,
}: {
  onChoisir: (destinataire: DestinataireDocument) => void;
  onFermer: () => void;
}) {
  // Échap ferme la fenêtre ; la page derrière ne défile pas tant qu'elle est ouverte
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", touche);
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", touche);
      document.body.style.overflow = avant;
    };
  }, [onFermer]);

  // Rendue dans <body> : au-dessus de la barre de navigation et de la barre latérale
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 1000, backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      onClick={onFermer}
      role="dialog"
      aria-modal="true"
      aria-labelledby="aide-documents-titre"
    >
      <div
        className="bg-white rounded-xl p-8 shadow-2xl w-full max-w-2xl relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onFermer}
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-[var(--text-Ecriture)] transition-colors cursor-pointer"
          aria-label="Fermer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 id="aide-documents-titre" className="text-2xl font-bold text-SOREA-V1 text-center">
          Le montrer à qui ?
        </h2>
        <p className="text-sm font-semibold text-center mt-1" style={{ color: "#E53935" }}>
          Clique sur un destinataire pour retrouver le document à télécharger.
        </p>

        <div className="space-y-4 mt-6">
          {DESTINATAIRES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onChoisir(d.id)}
              className="w-full text-left bg-[#FAF8FC] border border-SOREA-V1 rounded-xl p-5 hover:bg-[#F4EBFF] transition-colors cursor-pointer"
            >
              <span className="flex items-center justify-between gap-3">
                <span className="text-lg font-bold text-SOREA-V1">{d.titre}</span>
                <span className="text-xs font-semibold text-[var(--color-SOREA-R1)] shrink-0">
                  Voir le document →
                </span>
              </span>
              <ul className="mt-2 space-y-2 list-disc text-sm text-gray-700 leading-relaxed" style={{ paddingLeft: 20 }}>
                {d.points.map((p, i) => (
                  <li key={i}>
                    {p.gras && <strong className="text-gray-900">{p.gras}</strong>}
                    {p.texte}
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>

        <div className="mt-6 rounded-xl p-4 text-sm text-gray-800 leading-relaxed" style={{ backgroundColor: "#FCEFF7" }}>
          <strong className="text-[var(--color-SOREA-R1)]">💗 À garder en tête :</strong> la synthèse du cycle et la période contiennent
          tes ressentis écrits. Relis-les avant de les montrer, pour être sûre de vouloir partager ces notes. Le rapport,
          lui, ne donne que des chiffres et les symptômes les plus fréquents.
        </div>

        <p className="mt-5 text-xs text-gray-500 italic text-center">
          ⚠️ Les documents servent à appuyer la discussion avec le médecin et non à poser un diagnostic.
        </p>
      </div>
    </div>,
    document.body
  );
}
