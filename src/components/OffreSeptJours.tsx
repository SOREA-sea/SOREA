"use client";

import { useEffect, useState } from "react";
import FrameAbonnement from "@/components/FrameAbonnement";

// Taille de la maquette « Offre 7 jours abonnement.svg » : tout est positionné en pixels dans ce cadre,
// puis le cadre entier est réduit (jamais agrandi) pour tenir dans la fenêtre.
const LARGEUR = 1016;
const HAUTEUR = 1621;

// Taille maximale d'affichage (1 = taille de la maquette). Monte pour agrandir, baisse pour réduire.
const ECHELLE_MAX = 0.5;

const VIOLET = "var(--color-SOREA-V1)";

export default function OffreSeptJours({ onClose }: { onClose: () => void }) {
  const [echelle, setEchelle] = useState(1);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [montrerFrame, setMontrerFrame] = useState(false);

  // « C'est parti ! » : on ouvre la page Stripe (0 € aujourd'hui, carte enregistrée)
  const demarrerEssai = async () => {
    setErreur(null);
    setChargement(true);
    try {
      const res = await fetch("/api/checkout/essai", { method: "POST", credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Impossible d'enregistrer la carte pour le moment.");
      window.location.href = data.url;
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Une erreur est survenue.");
      setChargement(false);
    }
  };

  useEffect(() => {
    const ajuster = () =>
      setEchelle(Math.min(ECHELLE_MAX, (window.innerWidth - 32) / LARGEUR));
    ajuster();
    window.addEventListener("resize", ajuster);
    return () => window.removeEventListener("resize", ajuster);
  }, []);

  // Empêche de faire défiler la page derrière la fenêtre
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[99999] overflow-y-auto bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Offre 5 jours"
    >
      <div className="mx-auto my-4" style={{ width: LARGEUR * echelle, height: HAUTEUR * echelle }}>
        <div
          className="relative"
          style={{
            width: LARGEUR,
            height: HAUTEUR,
            transform: `scale(${echelle})`,
            transformOrigin: "top left",
            background: "var(--color-FondApaisant)",
            borderRadius: 64,
            boxShadow: "inset -8px -10px 12px rgba(60, 60, 60, 0.35)",
            fontFamily: "var(--font-inria-sans), sans-serif",
          }}
        >
          {/* Croix : ferme la fenêtre (l'essai de 5 jours est déjà actif) */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="absolute cursor-pointer flex items-center justify-center"
            style={{ left: 884, top: 63, width: 46, height: 45 }}
          >
            <img src="/image_icone/Cross.svg" alt="" className="w-full h-full object-contain" />
          </button>

          {/* Logo SOREA (texte + petite lueur) */}
          <div
            className="absolute"
            style={{
              left: 140,
              top: 115,
              width: 110,
              height: 100,
              background: "radial-gradient(circle, rgba(190,170,255,0.45) 0%, rgba(250,245,255,0) 70%)",
            }}
          />
          <div
            className="absolute whitespace-nowrap"
            style={{ left: 105, top: 140, fontSize: 38, fontWeight: 300, letterSpacing: "0.5em", color: "#280267", lineHeight: "50px" }}
          >
            SOREA
          </div>

          {/* Titre */}
          <h2
            className="absolute text-center font-bold whitespace-nowrap"
            style={{ left: 0, width: 1032, top: 349, fontSize: 52, lineHeight: "61px", letterSpacing: "0.06em", color: VIOLET }}
          >
            Nous vous offrons
            <br />
            5 jours !
          </h2>

          {/* Bandeau */}
          <div
            className="absolute flex items-center justify-center text-center text-white whitespace-nowrap"
            style={{ left: 185, top: 518, width: 646, height: 110, background: "#BFA9FF", fontSize: 25, lineHeight: "30px", letterSpacing: "0.1em" }}
          >
            <p>
              Accédez à toutes les expériences et
              <br />
              découvrez comment SOREA peut prendre
              <br />
              soin de vous chaque jour.
            </p>
          </div>

          {/* Encadré en pointillés */}
          <div
            className="absolute"
            style={{ left: 121, top: 723, width: 462, height: 195, border: "2px dashed #A98BE8", background: "#FAF7FF" }}
          >
            {[
              { texte: "Accessibilité à tous les jeux", top: 41 },
              { texte: "Sans engagement", top: 83 },
              { texte: "Annulation à tout moment", top: 125 },
            ].map((ligne) => (
              <div key={ligne.texte} className="absolute flex items-center whitespace-nowrap" style={{ left: 35, top: ligne.top, height: 28 }}>
                <img src="/image_icone/LotusPuce.svg" alt="" style={{ width: 28, height: 28 }} />
                <span style={{ marginLeft: 21, fontSize: 20, letterSpacing: "0.1em", color: "var(--text-Ecriture)" }}>{ligne.texte}</span>
              </div>
            ))}
          </div>

          {/* Méduse */}
          <img
            src="/image_Design-SOREA/Jellyfish.svg"
            alt=""
            className="absolute"
            style={{ left: 622, top: 678, width: 240, height: 290, objectFit: "contain" }}
          />

          {/* Bouton rose : enregistre la carte (0 € aujourd'hui) */}
          <button
            type="button"
            onClick={demarrerEssai}
            disabled={chargement}
            className="absolute text-white font-bold"
            style={{
              left: 325,
              top: 987,
              width: 366,
              height: 88,
              borderRadius: 24,
              background: "#E055B0",
              boxShadow: "inset 0 -7px 4px rgba(120, 30, 90, 0.35), 0 3px 4px rgba(0,0,0,0.2)",
              fontSize: 30,
              letterSpacing: "0.06em",
              cursor: chargement ? "wait" : "pointer",
              opacity: chargement ? 0.7 : 1,
            }}
          >
            {chargement ? "Redirection…" : "C’est parti !"}
          </button>

          {/* Paiement sécurisé */}
          <img
            src="/image_icone/ClosedPadlockG1.svg"
            alt=""
            className="absolute"
            style={{ left: 146, top: 1112, width: 22, height: 30, objectFit: "contain" }}
          />
          <div
            className="absolute whitespace-nowrap"
            style={{ left: 192, top: 1112, fontSize: 20, lineHeight: "30px", letterSpacing: "0.08em", color: "var(--color-Gris1-SOREA)" }}
          >
            Paiement sécurisé • Résiliation selon les conditions de l’offre
          </div>

          {/* Séparateur avec étoile */}
          <div className="absolute" style={{ left: 45, top: 1209, width: 405, borderTop: "2px dotted var(--color-SOREA-V1)" }} />
          <div className="absolute" style={{ left: 568, top: 1209, width: 400, borderTop: "2px dotted var(--color-SOREA-V1)" }} />
          <svg className="absolute" style={{ left: 477, top: 1179, width: 62, height: 62 }} viewBox="0 0 24 24" fill={VIOLET}>
            <path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z" />
          </svg>

          {/* Bouton violet (pas encore actif) */}
          <button
            type="button"
            onClick={() => setMontrerFrame(true)}
            className="absolute text-white font-bold"
            style={{
              left: 214,
              top: 1291,
              width: 588,
              height: 88,
              borderRadius: 24,
              background: VIOLET,
              boxShadow: "inset 0 -7px 4px rgba(40, 2, 103, 0.35), 0 3px 4px rgba(0,0,0,0.2)",
              fontSize: 30,
              letterSpacing: "0.06em",
              cursor: "pointer",
            }}
          >
            Choisir mon abonnement
          </button>

          {/* Information sur la croix (ou erreur si le paiement ne démarre pas) */}
          <div
            className="absolute text-center"
            style={{ left: 0, top: 1392, width: 1016, fontSize: 18, lineHeight: "24px", letterSpacing: "0.05em", color: erreur ? "var(--color-SOREA-Red)" : "var(--color-Gris1-SOREA)" }}
          >
            {erreur ?? "Tu peux aussi fermer cette fenêtre : tes 5 jours offerts démarrent dans tous les cas."}
          </div>

          {/* Tampon en bas */}
          <img
            src="/image_Design-SOREA/SubscriptionBuffer.svg"
            alt=""
            className="absolute"
            style={{ left: 378, top: 1445, width: 260, height: 90, objectFit: "contain" }}
          />
        </div>
      </div>
      {montrerFrame && <FrameAbonnement onClose={() => setMontrerFrame(false)} />}
    </div>
  );
}