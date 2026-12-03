"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import AuthRequiredModal from "./AuthRequiredModal";

// Zone réservée aux comptes. Sans connexion, la page se découvre (on la voit, on peut la parcourir), mais un clic
// sur un élément qui fait quelque chose (bouton, lien, champ, image ou carte cliquable…) est arrêté et la fenêtre
// « Connecte-toi pour continuer » s'affiche.
// Exceptions : les éléments marqués data-sans-compte (et tout ce qu'ils contiennent) restent utilisables.
// La zone n'ajoute aucune boîte à la mise en page (display: contents).

// Connexion vérifiée une seule fois par page, partagée par toutes les zones
let verification: Promise<boolean> | null = null;
function verifierConnexion(): Promise<boolean> {
  if (!verification) {
    verification = fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => !!data?.user)
      .catch(() => false);
  }
  return verification;
}

export function useEstConnectee(): boolean | null {
  const [estConnectee, setEstConnectee] = useState<boolean | null>(null);
  useEffect(() => {
    let annule = false;
    verifierConnexion().then((oui) => {
      if (!annule) setEstConnectee(oui);
    });
    return () => {
      annule = true;
    };
  }, []);
  return estConnectee;
}

const INTERACTIFS =
  'button, a[href], input, select, textarea, label, summary, video[controls], [role="button"], [role="tab"], [role="link"], [role="checkbox"], [role="switch"], [contenteditable="true"], [draggable="true"]';

// L'élément cliqué (ou un de ses parents dans la zone) fait-il quelque chose ?
// Un élément « cliquable » sans être un bouton se reconnaît à sa main (cursor: pointer).
function estInteractif(cible: Element, zone: Element): boolean {
  for (let el: Element | null = cible; el && el !== zone; el = el.parentElement) {
    if (el.matches(INTERACTIFS)) return true;
    if (getComputedStyle(el).cursor === "pointer") return true;
  }
  return false;
}

export default function ZoneReservee({ children }: { children: React.ReactNode }) {
  const estConnectee = useEstConnectee();
  const [fenetre, setFenetre] = useState(false);

  const arreter = (e: React.SyntheticEvent) => {
    if (estConnectee === true) return;
    const cible = e.target as Element;
    if (!(cible instanceof Element) || cible.closest("[data-sans-compte]")) return;
    if (!estInteractif(cible, e.currentTarget)) return;
    e.preventDefault();
    e.stopPropagation();
    // Vérification encore en cours : le clic est seulement ignoré (pas de fenêtre pour une utilisatrice connectée)
    if (estConnectee === false) setFenetre(true);
  };

  return (
    <>
      <div
        style={{ display: "contents" }}
        onClickCapture={arreter}
        onDragStartCapture={arreter}
        onSubmitCapture={arreter}
        // Entrée / Espace lancent aussi certains éléments (cartes cliquables) : même règle qu'au clic
        onKeyDownCapture={(e) => (e.key === "Enter" || e.key === " ") && arreter(e)}
      >
        {children}
      </div>
      {/* Hors de la zone : ses boutons « Se connecter » / « S'inscrire » ne doivent pas être arrêtés */}
      {fenetre && createPortal(<AuthRequiredModal isOpen onClose={() => setFenetre(false)} />, document.body)}
    </>
  );
}
