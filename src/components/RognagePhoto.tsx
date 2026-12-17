"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Rognage de la photo de profil, avant l'envoi : la photo se déplace (souris ou doigt) et se zoome (curseur ou
// molette) dans un cercle. « Valider » envoie seulement la partie visible dans le cercle, en carré de 512 px
// (la photo s'affiche ensuite en rond partout).

const CADRE = 280; // taille du cadre de rognage à l'écran (px)
const SORTIE = 512; // taille de l'image envoyée (px)
const ZOOM_MAX = 4;

type Props = {
  fichier: File;
  onAnnuler: () => void;
  onValider: (image: Blob) => void;
};

export default function RognagePhoto({ fichier, onAnnuler, onValider }: Props) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [erreur, setErreur] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [decalage, setDecalage] = useState({ x: 0, y: 0 }); // centre de la photo par rapport au centre du cadre
  const glisse = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  // Lecture de la photo choisie
  useEffect(() => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    let annule = false;
    img.onload = () => !annule && setImage(img);
    img.onerror = () => !annule && setErreur(true);
    img.src = url;
    return () => {
      annule = true;
      URL.revokeObjectURL(url);
    };
  }, [fichier]);

  // Échelle de base : la photo couvre tout le cadre (zoom 1)
  const base = image ? Math.max(CADRE / image.naturalWidth, CADRE / image.naturalHeight) : 1;
  const largeur = image ? image.naturalWidth * base * zoom : CADRE;
  const hauteur = image ? image.naturalHeight * base * zoom : CADRE;

  // La photo ne laisse jamais de vide dans le cadre
  const borner = (d: { x: number; y: number }, l = largeur, h = hauteur) => {
    const mx = Math.max(0, (l - CADRE) / 2);
    const my = Math.max(0, (h - CADRE) / 2);
    return { x: Math.min(mx, Math.max(-mx, d.x)), y: Math.min(my, Math.max(-my, d.y)) };
  };

  const changerZoom = (z: number) => {
    if (!image) return;
    const nz = Math.min(ZOOM_MAX, Math.max(1, z));
    const l = image.naturalWidth * base * nz;
    const h = image.naturalHeight * base * nz;
    setZoom(nz);
    setDecalage((d) => borner({ x: (d.x * nz) / zoom, y: (d.y * nz) / zoom }, l, h));
  };

  // Molette : zoom (sans faire défiler la page derrière la fenêtre)
  const cadreRef = useRef<HTMLDivElement>(null);
  const zoomMolette = useRef<(delta: number) => void>(() => {});
  useEffect(() => {
    zoomMolette.current = (delta) => changerZoom(zoom - delta * 0.002);
  });
  useEffect(() => {
    const cadre = cadreRef.current;
    if (!cadre) return;
    const surMolette = (e: WheelEvent) => {
      e.preventDefault();
      zoomMolette.current(e.deltaY);
    };
    cadre.addEventListener("wheel", surMolette, { passive: false });
    return () => cadre.removeEventListener("wheel", surMolette);
  }, [erreur]);

  const debut = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    glisse.current = { x: e.clientX, y: e.clientY, dx: decalage.x, dy: decalage.y };
  };
  const deplacer = (e: React.PointerEvent) => {
    const g = glisse.current;
    if (!g) return;
    setDecalage(borner({ x: g.dx + e.clientX - g.x, y: g.dy + e.clientY - g.y }));
  };
  const fin = () => {
    glisse.current = null;
  };

  const valider = () => {
    if (!image) return;
    setEnvoi(true);
    // Partie de la photo d'origine visible dans le cadre
    const echelle = base * zoom;
    const cote = CADRE / echelle;
    const sx = (largeur / 2 - CADRE / 2 - decalage.x) / echelle;
    const sy = (hauteur / 2 - CADRE / 2 - decalage.y) / echelle;
    const toile = document.createElement("canvas");
    toile.width = SORTIE;
    toile.height = SORTIE;
    const ctx = toile.getContext("2d");
    if (!ctx) {
      setEnvoi(false);
      setErreur(true);
      return;
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, sx, sy, cote, cote, 0, 0, SORTIE, SORTIE);
    toile.toBlob(
      (blob) => {
        if (blob) onValider(blob);
        else {
          setEnvoi(false);
          setErreur(true);
        }
      },
      "image/webp",
      0.9
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      style={{ zIndex: 100001 }}
      role="dialog"
      aria-modal="true"
      aria-label="Rogner ta photo"
    >
      <div className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-6 sm:p-8 text-center">
        <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Rogne ta photo</h2>
        <p className="text-sm text-gray-600 mt-2">Déplace ta photo et zoome pour la placer dans le cercle.</p>

        {erreur ? (
          <p className="text-sm text-[var(--color-SOREA-Red)] mt-6">Impossible d&apos;ouvrir cette image. Essaie avec une autre photo.</p>
        ) : (
          <>
            <div
              ref={cadreRef}
              className="relative mx-auto mt-5 overflow-hidden rounded-2xl bg-gray-100 select-none touch-none cursor-grab active:cursor-grabbing"
              style={{ width: CADRE, height: CADRE }}
              onPointerDown={debut}
              onPointerMove={deplacer}
              onPointerUp={fin}
              onPointerCancel={fin}
            >
              {image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image.src}
                  alt=""
                  draggable={false}
                  className="absolute max-w-none pointer-events-none"
                  style={{
                    width: largeur,
                    height: hauteur,
                    left: CADRE / 2 - largeur / 2 + decalage.x,
                    top: CADRE / 2 - hauteur / 2 + decalage.y,
                  }}
                />
              )}
              {/* Cercle : ce qui est en dehors est assombri */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none border-2 border-white"
                style={{ boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)" }}
              />
            </div>

            <label className="flex items-center gap-3 mt-5 text-sm text-gray-600">
              <span aria-hidden>−</span>
              <input
                type="range"
                min={1}
                max={ZOOM_MAX}
                step={0.01}
                value={zoom}
                onChange={(e) => changerZoom(Number(e.target.value))}
                className="flex-1 accent-[var(--color-SOREA-V1)] cursor-pointer"
                aria-label="Zoom"
              />
              <span aria-hidden>+</span>
            </label>
          </>
        )}

        <div className="flex gap-3 mt-6">
          <button
            type="button"
            onClick={onAnnuler}
            disabled={envoi}
            className="flex-1 rounded-2xl border border-[var(--color-SOREA-V1)] text-[var(--color-SOREA-V1)] font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer disabled:opacity-60"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={valider}
            disabled={!image || erreur || envoi}
            className="flex-1 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer disabled:opacity-60"
          >
            {envoi ? "Envoi…" : "Valider"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
