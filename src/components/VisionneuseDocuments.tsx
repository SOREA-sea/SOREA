"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Loader2, Printer, X } from "lucide-react";

// Document A4 prêt à afficher : html complet (page autonome, styles compris)
export type DocumentA4 = {
  id: string;
  nomFichier: string; // sans extension, ex. « SOREA_Rapport_medecin_2026-11-28 »
  theme: string; // ex. « Rapport pour le médecin »
  html: string;
};

// Largeur et hauteur d'une feuille A4 à l'écran (96 points par pouce)
const LARGEUR_A4 = 794;
const HAUTEUR_A4 = 1123;

// Visionneuse des documents téléchargeables de /dashboard/suivi :
// feuille A4 sur fond sombre, logo et nom du fichier en haut à gauche, téléchargement / impression / fermeture
// en haut à droite, flèches (et touches ← →) pour passer d'un document à l'autre, Échap pour fermer.
export default function VisionneuseDocuments({
  documents,
  index,
  onChangerIndex,
  onFermer,
}: {
  documents: DocumentA4[];
  index: number;
  onChangerIndex: (index: number) => void;
  onFermer: () => void;
}) {
  const doc = documents[index];
  const cadreRef = useRef<HTMLIFrameElement>(null);
  const [hauteur, setHauteur] = useState(HAUTEUR_A4);
  const [echelle, setEchelle] = useState(1);

  const precedent = index > 0 ? index - 1 : null;
  const suivant = index < documents.length - 1 ? index + 1 : null;

  // Clavier : Échap ferme, flèches changent de document
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
      else if (e.key === "ArrowLeft" && precedent !== null) onChangerIndex(precedent);
      else if (e.key === "ArrowRight" && suivant !== null) onChangerIndex(suivant);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [precedent, suivant, onChangerIndex, onFermer]);

  // La page derrière ne défile pas tant que la visionneuse est ouverte
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);

  // Petits écrans : la feuille est réduite pour tenir en largeur
  useEffect(() => {
    const ajuster = () => setEchelle(Math.min(1, (window.innerWidth - 32) / LARGEUR_A4));
    ajuster();
    window.addEventListener("resize", ajuster);
    return () => window.removeEventListener("resize", ajuster);
  }, []);

  // Hauteur de la feuille : au moins une page A4, plus si le contenu est plus long
  const ajusterHauteur = () => {
    const corps = cadreRef.current?.contentDocument?.documentElement;
    if (corps) setHauteur(Math.max(HAUTEUR_A4, corps.scrollHeight));
  };

  // « Imprimer » : fenêtre d'impression du navigateur.
  // Le titre de la page est changé le temps de l'impression : c'est lui qui donne le nom du fichier.
  const imprimer = () => {
    const fenetre = cadreRef.current?.contentWindow;
    if (!fenetre) return;
    const titreAvant = document.title;
    document.title = doc.nomFichier;
    const retablir = () => {
      document.title = titreAvant;
      window.removeEventListener("afterprint", retablir);
    };
    window.addEventListener("afterprint", retablir);
    fenetre.focus();
    fenetre.print();
    // Navigateurs sans « afterprint » sur la page parente
    setTimeout(retablir, 60000);
  };

  // « Télécharger » : le PDF A4 est fabriqué dans le navigateur (html2pdf.js) et enregistré directement
  // dans le dossier de téléchargements, sous le nom du document. En cas d'échec : fenêtre d'impression.
  const [telechargement, setTelechargement] = useState(false);
  const telecharger = async () => {
    const feuille = cadreRef.current?.contentDocument?.querySelector<HTMLElement>(".feuille");
    if (!feuille || telechargement) {
      if (!feuille) imprimer();
      return;
    }
    setTelechargement(true);
    try {
      const html2pdf = (await import("html2pdf.js")).default;
      const options = {
        margin: [8, 0, 10, 0] as [number, number, number, number],
        filename: `${doc.nomFichier}.pdf`,
        image: { type: "jpeg" as const, quality: 0.96 },
        html2canvas: { scale: 2, backgroundColor: "#ffffff", useCORS: true, windowWidth: LARGEUR_A4 },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" as const },
        // Pas de coupure au milieu d'une ligne de tableau, d'un chiffre clé ou d'un bloc
        pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".tuile", ".etape", ".colonne", ".section", ".cadre-frise"] },
      };
      await html2pdf().set(options).from(feuille).save();
    } catch (e) {
      console.error(e);
      imprimer();
    } finally {
      setTelechargement(false);
    }
  };

  if (!doc) return null;

  const boutonFleche = (cible: number | null, sens: "gauche" | "droite") =>
    cible !== null && (
      <button
        type="button"
        onClick={() => onChangerIndex(cible)}
        title={sens === "gauche" ? "Document précédent" : "Document suivant"}
        aria-label={sens === "gauche" ? "Document précédent" : "Document suivant"}
        style={{ zIndex: 1002, backgroundColor: "rgba(0, 0, 0, 0.5)" }}
        className={`fixed top-1/2 -translate-y-1/2 w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-white/40 text-white flex items-center justify-center hover:bg-black/70 hover:border-white transition-all cursor-pointer ${
          sens === "gauche" ? "left-2 sm:left-6" : "right-2 sm:right-6"
        }`}
      >
        {sens === "gauche" ? <ChevronLeft className="w-7 h-7" /> : <ChevronRight className="w-7 h-7" />}
      </button>
    );

  const boutonBarre = (onClick: () => void, titre: string, icone: React.ReactNode) => (
    <button
      type="button"
      onClick={onClick}
      title={titre}
      aria-label={titre}
      className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/15 transition-colors cursor-pointer"
    >
      {icone}
    </button>
  );

  // Rendue directement dans <body> : aucun parent de la page (transformations, z-index) ne la recouvre
  return createPortal(
    <div className="fixed inset-0 flex flex-col" style={{ zIndex: 1000 }} role="dialog" aria-modal="true" aria-label={`${doc.nomFichier}.pdf`}>
      {/* Fond sombre : un clic dessus ferme la visionneuse */}
      <div className="absolute inset-0" style={{ backgroundColor: "rgba(0, 0, 0, 0.75)" }} onClick={onFermer} />

      {/* Barre du haut */}
      <div className="relative flex items-center justify-between gap-3 px-3 sm:px-6 h-16 text-white shrink-0" style={{ zIndex: 1001, backgroundColor: "rgba(0, 0, 0, 0.6)" }}>
        <div className="flex items-center gap-3 min-w-0">
          <img src="/image_Design-SOREA/Logo-SOREA1.svg" alt="SOREA" className="w-10 h-10 shrink-0 object-contain" />
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-semibold truncate">{doc.nomFichier}.pdf</p>
            <p className="text-xs text-white/60 truncate">
              {doc.theme}
              {documents.length > 1 && ` · ${index + 1} / ${documents.length}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {boutonBarre(
            telecharger,
            telechargement ? "Téléchargement en cours…" : "Télécharger en PDF",
            telechargement ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />
          )}
          {boutonBarre(imprimer, "Imprimer", <Printer className="w-5 h-5" />)}
          <span className="w-px h-6 bg-white/25 mx-1" />
          {boutonBarre(onFermer, "Fermer", <X className="w-6 h-6" />)}
        </div>
      </div>

      {/* Feuille A4 */}
      <div className="relative flex-1 overflow-y-auto" onClick={(e) => e.target === e.currentTarget && onFermer()}>
        <div
          className="mx-auto my-6"
          style={{ width: LARGEUR_A4 * echelle, height: hauteur * echelle }}
          onClick={(e) => e.stopPropagation()}
        >
          <iframe
            key={doc.id}
            ref={cadreRef}
            title={doc.theme}
            srcDoc={doc.html}
            onLoad={ajusterHauteur}
            className="bg-white shadow-2xl rounded-sm border-0"
            style={{ width: LARGEUR_A4, height: hauteur, transform: `scale(${echelle})`, transformOrigin: "top left" }}
          />
        </div>
      </div>

      {boutonFleche(precedent, "gauche")}
      {boutonFleche(suivant, "droite")}
    </div>,
    document.body
  );
}
