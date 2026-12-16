"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from '@/components/Navbar';
import Footer from "@/components/Footer";
import DailyEncouragement from "@/components/DailyEncouragement";
import { getFavoriWheel, WheelCategory } from "@/lib/favorites-store";
import AuthRequiredModal from "@/components/AuthRequiredModal";
import { useConsigne } from "@/lib/consignes";
import { jeuAFaireDansFilRouge } from "@/lib/boucleJeu";
import { EVENEMENT_PARCOURS } from "@/lib/parcoursFilRouge";
import InfoBulleBientot from "@/components/InfoBulleBientot";


// ── Décor de la carte Bien-être ─────────────────────────────────────────────
// Decor_WS_BienEtre.svg (663 × 558, paysage) recomposé autour de la roue :
// - ses deux grands cercles (rose pâle et lavande) sont redessinés ici avec leurs couleurs d'origine,
//   le lavande centré derrière la roue ;
// - le pot de lavande + bougie et la serviette + bougie sont pris dans Decor_WS_BienEtre_objets.svg
//   (même fichier sans les deux cercles), découpés à leurs contours et posés de part et d'autre du pied de la roue.
// Tout est placé en proportion de l'image de la roue (WS_Bien-être_Pastel.svg, 358 × 482 : roue centrée en (179, 179),
// pied de la roue posé sur y = 430) : le décor suit la roue quelle que soit la largeur de la carte.
const DECOR_OBJETS = "/image_Design-SOREA/image_Wheel-Spinner/Decor_WS_BienEtre_objets.svg";
const DECOR_LARGEUR = 663;
const DECOR_HAUTEUR = 558;
const ROUE_LARGEUR = 358;
const ROUE_HAUTEUR = 482;
const ROUE_SOL = 430; // bas du pied de la roue
const ECHELLE_OBJETS = 0.835; // taille des objets du décor, en unités de l'image de la roue

// Position (x, y, largeur, hauteur) en unités de l'image de la roue → pourcentages
const placer = (x: number, y: number, l: number, h: number): React.CSSProperties => ({
  position: "absolute",
  left: `${(x / ROUE_LARGEUR) * 100}%`,
  top: `${(y / ROUE_HAUTEUR) * 100}%`,
  width: `${(l / ROUE_LARGEUR) * 100}%`,
  height: `${(h / ROUE_HAUTEUR) * 100}%`,
});

// Un objet du décor : zone (sx, sy, sw, sh) du SVG d'origine, posée en x (unités de la roue), le bas sur le sol de la roue
function MorceauDecor({ sx, sy, sw, sh, x }: { sx: number; sy: number; sw: number; sh: number; x: number }) {
  const l = sw * ECHELLE_OBJETS;
  const h = sh * ECHELLE_OBJETS;
  return (
    <div style={{ ...placer(x, ROUE_SOL - h, l, h), overflow: "hidden" }}>
      <img
        src={DECOR_OBJETS}
        alt=""
        style={{
          position: "absolute",
          left: `${(-sx / sw) * 100}%`,
          top: `${(-sy / sh) * 100}%`,
          width: `${(DECOR_LARGEUR / sw) * 100}%`,
          height: `${(DECOR_HAUTEUR / sh) * 100}%`,
          maxWidth: "none",
        }}
      />
    </div>
  );
}

// Posé dans le cadre de l'image de la roue, derrière elle
function DecorBienEtre() {
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {/* Cercle rose pâle (en haut à gauche) puis cercle lavande derrière la roue (ronds : hauteur = largeur) */}
      {/* Placés d'après la maquette : rose pâle en haut à gauche de la roue, lavande décalé à droite (derrière la serviette) */}
      <div style={{ ...placer(-118, -111, 334, 334), aspectRatio: "1", height: "auto", borderRadius: "50%", backgroundColor: "#FBE1F1", opacity: 0.6 }} />
      <div style={{ ...placer(105, -59, 447, 447), aspectRatio: "1", height: "auto", borderRadius: "50%", backgroundColor: "#EEE8FB" }} />
      {/* Pot de lavande + bougie, à gauche du pied de la roue */}
      <MorceauDecor sx={82} sy={392} sw={117} sh={145} x={-12} />
      {/* Serviette roulée + bougie + feuilles, à droite du pied de la roue */}
      <MorceauDecor sx={386} sy={433} sw={133} sh={99} x={272} />
    </div>
  );
}

// ── Décor de la carte Nutrition ─────────────────────────────────────────────
// Même principe que Bien-être (placé en proportion de l'image de la roue, objets posés sur le sol du pied) :
// - deux cercles doux aux tons de la roue Nutrition, aux mêmes places que ceux de Bien-être ;
// - à gauche : pomme, myrtilles et feuilles (Decor_WS_Nutrition_gauche.svg, 65 × 46) ;
// - à droite : jus en bocal, paille, orange et feuillage (Decor_WS_Nutrition_droite.svg, 120 × 120).
// l × h = taille réelle du SVG (si on le réexporte à une autre taille, mettre à jour ces deux nombres),
// echelle = grossissement dans la carte, en unités de l'image de la roue.

// Un objet entier du décor (image l × h), posé en x (unités de la roue), le bas sur le sol de la roue
function ObjetDecor({ src, l, h, x, echelle }: { src: string; l: number; h: number; x: number; echelle: number }) {
  const largeur = l * echelle;
  const hauteur = h * echelle;
  return <img src={src} alt="" style={{ ...placer(x, ROUE_SOL - hauteur, largeur, hauteur), maxWidth: "none" }} />;
}

function DecorNutrition() {
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {/* Cercle pêche très pâle (en haut à gauche) puis cercle rose pâle décalé à droite (ronds : hauteur = largeur) */}
      <div style={{ ...placer(-118, -111, 334, 334), aspectRatio: "1", height: "auto", borderRadius: "50%", backgroundColor: "#FFF1E8", opacity: 0.7 }} />
      <div style={{ ...placer(105, -59, 447, 447), aspectRatio: "1", height: "auto", borderRadius: "50%", backgroundColor: "#FBE6F2" }} />
      {/* Pomme et myrtilles, à gauche du pied de la roue */}
      <ObjetDecor src="/image_Design-SOREA/image_Wheel-Spinner/Decor_WS_Nutrition_gauche.svg" l={65} h={46} x={-5} echelle={1.5} />
      {/* Jus en bocal, orange et feuillage, à droite du pied de la roue */}
      <ObjetDecor src="/image_Design-SOREA/image_Wheel-Spinner/Decor_WS_Nutrition_droite.svg" l={120} h={120} x={266} echelle={1.05} />
    </div>
  );
}

// ── Décor de la carte Sport ─────────────────────────────────────────────────
// Même principe que Nutrition (ObjetDecor : taille réelle du SVG l × h, grossissement echelle) :
// - deux cercles doux aux tons turquoise de la roue Sport, aux mêmes places que ceux des autres cartes ;
// - à gauche : gourde, grandes feuilles et petit haltère (Decor_WS_Sport_gauche.svg, 110 × 110) ;
// - à droite : paire de baskets et eucalyptus (Decor_WS_Sport_droite.svg, 131 × 70).
function DecorSport() {
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {/* Cercle turquoise très pâle (en haut à gauche) puis petit cercle turquoise pâle en bas à droite, derrière les baskets (ronds : hauteur = largeur) */}
      <div style={{ ...placer(-118, -111, 334, 334), aspectRatio: "1", height: "auto", borderRadius: "50%", backgroundColor: "#EAF8F7", opacity: 0.8 }} />
      <div style={{ ...placer(150, 160, 280, 280), aspectRatio: "1", height: "auto", borderRadius: "50%", backgroundColor: "#EEFAF9" }} />
      {/* Gourde, feuilles et haltère, à gauche du pied de la roue */}
      <ObjetDecor src="/image_Design-SOREA/image_Wheel-Spinner/Decor_WS_Sport_gauche.svg" l={110} h={110} x={-7} echelle={1} />
      {/* Baskets et eucalyptus, à droite du pied de la roue */}
      <ObjetDecor src="/image_Design-SOREA/image_Wheel-Spinner/Decor_WS_Sport_droite.svg" l={131} h={70} x={252} echelle={1.08} />
    </div>
  );
}

export default function RouteDesDefis() {
  // Consigne : « OK » la ferme pour cette visite, « Ne plus afficher » la masque pour toujours sur le compte
  const consigne = useConsigne("ws");
  const [survol, setSurvol] = useState<'nutrition' | 'bienetre' | 'sport' | null>(null);

  // Pendant la routine d'un Fil Rouge (étape « roue ») : seule la roue Bien-être compte, Sport et Nutrition restent
  // verrouillées (même déverrouillées ci-dessous) ; l'utilisatrice voit qu'elles arrivent bientôt
  const [enFilRouge, setEnFilRouge] = useState(false);
  useEffect(() => {
    const lire = () => setEnFilRouge(jeuAFaireDansFilRouge("roue"));
    lire();
    window.addEventListener(EVENEMENT_PARCOURS, lire);
    window.addEventListener("storage", lire);
    return () => {
      window.removeEventListener(EVENEMENT_PARCOURS, lire);
      window.removeEventListener("storage", lire);
    };
  }, []);

  const isNutritionLocked = true || enFilRouge; // Mets true à false si tu souhaites déverrouiller la carte
  const isSportLocked = true || enFilRouge; // Pareil, Mets true à false si tu souhaites déverrouiller la carte

  const [themeBienEtre, setThemeBienEtre] = useState<'pastel' | 'pop'>('pastel');
  const [themeSport, setThemeSport] = useState<'pastel' | 'pop'>('pastel');
  const [themeNutrition, setThemeNutrition] = useState<'pastel' | 'pop'>('pastel');
  const [favoriWheel, setFavoriWheelState] = useState<WheelCategory | null>(null);
  const [estConnecte, setEstConnecte] = useState<boolean | null>(null); // null = vérification en cours
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Même vérification que la Navbar : /api/auth/me
  useEffect(() => {
    let annule = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        return data.user ?? null;
      })
      .then((user) => {
        if (!annule) setEstConnecte(!!user);
      })
      .catch(() => {
        if (!annule) setEstConnecte(false);
      });
    return () => {
      annule = true;
    };
  }, []);

  // Clic sur un Wheel-Spinner : sans connexion confirmée, on affiche la fenêtre au lieu d'ouvrir la page
  const protegerClic = (e: React.MouseEvent) => {
    if (estConnecte !== true) {
      e.preventDefault();
      setShowAuthModal(true);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      // Charger le favori au démarrage
      setFavoriWheelState(getFavoriWheel());

      const savedBienEtre = localStorage.getItem('soreaThemeActif_BienEtre') as 'pastel' | 'pop';
      if (savedBienEtre) setThemeBienEtre(savedBienEtre);

      const savedSport = localStorage.getItem('soreaThemeActif_Sport') as 'pastel' | 'pop';
      if (savedSport) setThemeSport(savedSport);

      const savedNutrition = localStorage.getItem('soreaThemeActif_Nutrition') as 'pastel' | 'pop';
      if (savedNutrition) setThemeNutrition(savedNutrition);

      // Fonctions de mise à jour par événement
      const handleThemeChangeBienEtre = () => {
        const updated = localStorage.getItem('soreaThemeActif_BienEtre') as 'pastel' | 'pop';
        if (updated) setThemeBienEtre(updated);
      };

      const handleThemeChangeSport = () => {
        const updated = localStorage.getItem('soreaThemeActif_Sport') as 'pastel' | 'pop';
        if (updated) setThemeSport(updated);
      };

      const handleThemeChangeNutrition = () => {
        const updated = localStorage.getItem('soreaThemeActif_Nutrition') as 'pastel' | 'pop';
        if (updated) setThemeNutrition(updated);
      };

      const handleFavoriChange = () => {
        setFavoriWheelState(getFavoriWheel());
      };

      window.addEventListener('themeChange_BienEtre', handleThemeChangeBienEtre);
      window.addEventListener('themeChange_Sport', handleThemeChangeSport);
      window.addEventListener('themeChange_Nutrition', handleThemeChangeNutrition);
      window.addEventListener('favoriChange', handleFavoriChange);
      window.addEventListener('storage', handleFavoriChange);
      
      return () => {
        window.removeEventListener('themeChange_BienEtre', handleThemeChangeBienEtre);
        window.removeEventListener('themeChange_Sport', handleThemeChangeSport);
        window.removeEventListener('themeChange_Nutrition', handleThemeChangeNutrition);
        window.removeEventListener('favoriChange', handleFavoriChange);
        window.removeEventListener('storage', handleFavoriChange);
      };
    }
  }, []);


  return (
    <div className="min-h-screen flex flex-col w-full bg-gradient-to-b from-purple-50 to-[#f9f5fa] font-sans text-gray-800">
      
      {/* NAVBAR */}
      <div className="w-full">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-[96px] pb-[24px] gap-[50px]">
          <Navbar />
        </div>
      </div>

      {/* CONTENU */}
      <main className="flex-1 w-full flex flex-col items-center py-10 ">
        <div className="w-full max-w-[1440px] mx-auto flex flex-col items-center">

          <h1 className="text-4xl font-bold text-center mb-16 mt-5">
            Relève tes défis bien-être avec SOREA
          </h1>

          {consigne.visible ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-xs animate-in fade-in duration-300">
              <div className="w-full max-w-lg mx-4 p-8 bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-purple-100 flex flex-col items-center relative animate-in zoom-in-95 duration-300">
                <p className="text-center text-[#4b3b5c] text-xl font-bold mb-2">
                  Bienvenue dans ton parcours d'équilibre !
                </p>
                <p className="text-center text-gray-600 text-base mb-8">
                  Choisis une catégorie pour commencer et Challenge toi.
                </p>
                
                <div className="flex gap-4 w-full justify-center">
                  <button 
                    onClick={consigne.fermer}
                    className="px-8 py-2.5 bg-SOREA-V1 text-white font-bold rounded-full hover:bg-[#7a3be6] transition-colors shadow-md text-sm cursor-pointer"
                  >
                    OK
                  </button>
                  <button 
                    onClick={consigne.nePlusAfficher}
                    className="px-4 py-2.5 bg-transparent text-gray-400 font-medium hover:text-SOREA-V1 transition-colors text-sm underline underline-offset-2 cursor-pointer"
                  >
                    Ne plus afficher
                  </button>
                </div>
              </div>
            </div>
          ): null}

          {/* MENU DE SÉLECTION OU AFFICHAGE DE LA ROUE */}
          <div className="relative z-10 w-full flex flex-col items-center">
              <div className="flex gap-15 w-full max-w-[1228px] justify-center">
          
          {/* NUTRITION */}
                <Link 
                  href={isNutritionLocked ? "#" : "/Wheel-Spinner/Nutrition"}
                  onClick={(e) => {
                    if (isNutritionLocked) {
                      e.preventDefault();
                      return;
                    }
                    protegerClic(e);
                  }}
                  onMouseEnter={() => setSurvol('nutrition')}
                  onMouseLeave={() => setSurvol(null)}
                  className={`relative flex flex-col items-center justify-center p-8 w-[300px] transition-all duration-300 overflow-hidden group ${
                    isNutritionLocked ? "cursor-default" : "cursor-pointer"
                  }`}
                  style={{ isolation: 'isolate' }}
                >
                  {/* Fond coloré visible uniquement au survol */}
                  <div
                    className="absolute inset-0 z-0 pointer-events-none"
                    style={{
                      background: "linear-gradient(to bottom, var(--color-SOREA-R2) 0%, rgba(244, 196, 228, 0.1) 100%)",
                      clipPath: survol === 'nutrition' ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)',
                      transition: 'clip-path 300ms ease-out',
                    }}
                  />
                  {isNutritionLocked && (
                    <div className="absolute inset-0 bg-black/10 backdrop-grayscale backdrop-blur-[1px] z-20 flex flex-col items-center justify-center">
                      <img src="/image_icone/ClosedPadlockWhite.svg" alt="Cadenas" className="w-10 h-10 drop-shadow-md" />
                      <InfoBulleBientot />
                    </div>
                  )}
                  {favoriWheel === "nutrition" && (
                    <img 
                      src="/image_icone/FavoritesYes.svg" 
                      alt="Favori" 
                      className="absolute top-4 right-4 w-6 h-6 object-contain" 
                    />
                  )}
                  {/* Titre au-dessus du décor (dont les cercles remontent derrière lui) */}
                  <h2 className="relative text-3xl font-bold text-center text-[#5A37AC] pb-5" style={{ zIndex: 20 }}>Nutrition</h2>
                  {/* Roue et son décor (au-dessus du fond coloré du survol, derrière la roue) */}
                  <div className="relative z-10 mb-4">
                    <DecorNutrition />
                    <img src={themeNutrition === 'pop' ? "/image_Design-SOREA/image_Wheel-Spinner/WS_Nutrition_Pop.svg" : "/image_Design-SOREA/image_Wheel-Spinner/WS_Nutrition_Pastel.svg"} alt="Wheel-Spinner Nutrition" className="relative transition-all duration-300" />
                  </div>
                  <span className="relative z-10 text-sm text-gray-500 text-center">Défis sains et gourmands</span>
                </Link>

         {/* BIEN-ÊTRE */}
                <Link 
                  href="/Wheel-Spinner/BienEtre"
                  onClick={protegerClic}
                  onMouseEnter={() => setSurvol('bienetre')}
                  onMouseLeave={() => setSurvol(null)}
                  className="relative flex flex-col items-center justify-center p-8 w-[300px] cursor-pointer transition-all duration-300 overflow-hidden group"
                  style={{ isolation: 'isolate' }}
                >
                  {/* Fond coloré visible uniquement au survol */}
                  <div
                    className="absolute inset-0 z-0 pointer-events-none"
                    style={{
                      background: "linear-gradient(to bottom, #C0ACFF 0%, rgba(192, 172, 255, 0.1) 100%)",
                      clipPath: survol === 'bienetre' ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)',
                      transition: 'clip-path 300ms ease-out',
                    }}
                  />
                  {favoriWheel === "bien-etre" && (
                    <img 
                      src="/image_icone/FavoritesYes.svg" 
                      alt="Favori" 
                      className="absolute top-4 right-4 w-6 h-6 object-contain" 
                    />
                  )}
                  {/* Titre au-dessus du décor (dont les cercles remontent derrière lui) */}
                  <h2 className="relative text-3xl font-bold text-center text-[#5A37AC] pb-5" style={{ zIndex: 20 }}>Bien-être</h2>
                  {/* Roue et son décor (au-dessus du fond coloré du survol, derrière la roue) */}
                  <div className="relative z-10 mb-4">
                    <DecorBienEtre />
                    <img src={themeBienEtre === 'pop' ? "/image_Design-SOREA/image_Wheel-Spinner/WS_Bien-être_Pop.svg" : "/image_Design-SOREA/image_Wheel-Spinner/WS_Bien-être_Pastel.svg"} 
                      alt="Wheel-Spinner Bien-être" 
                      className="relative transition-all duration-300" 
                    />
                  </div>
                  <span className="relative z-10 text-sm text-gray-500 text-center">Recentrage et positivité</span>
                </Link>

          {/* SPORT */}
               <Link 
                  href={isSportLocked ? "#" : "/Wheel-Spinner/Sport"}
                  onClick={(e) => {
                    if (isSportLocked) {
                      e.preventDefault();
                      return;
                    }
                    protegerClic(e);
                  }}
                  onMouseEnter={() => setSurvol('sport')}
                  onMouseLeave={() => setSurvol(null)}
                  className={`relative flex flex-col items-center justify-center p-8 w-[300px] transition-all duration-300 overflow-hidden group ${
                    isSportLocked ? "cursor-default" : "cursor-pointer"
                  }`}
                  style={{ isolation: 'isolate' }}
                >
                  {/* Fond coloré visible uniquement au survol */}
                  <div
                    className="absolute inset-0 z-0 pointer-events-none"
                    style={{
                      background: "linear-gradient(to bottom, var(--color-Bleu-UX) 0%, rgba(183, 248, 245, 0.1) 100%)",
                      clipPath: survol === 'sport' ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)',
                      transition: 'clip-path 300ms ease-out',
                    }}
                  />
                  {isSportLocked && (
                    <div className="absolute inset-0 bg-black/10 backdrop-grayscale backdrop-blur-[1px] z-20 flex flex-col items-center justify-center">
                      <img src="/image_icone/ClosedPadlockWhite.svg" alt="Cadenas" className="w-10 h-10 drop-shadow-md" />
                      <InfoBulleBientot />
                    </div>
                  )}
                  {favoriWheel === "sport" && (
                    <img 
                      src="/image_icone/FavoritesYes.svg" 
                      alt="Favori" 
                      className="absolute top-4 right-4 w-6 h-6 object-contain" 
                    />
                  )}
                  {/* Titre au-dessus du décor (dont les cercles remontent derrière lui) */}
                  <h2 className="relative text-3xl font-bold text-center text-[#5A37AC] pb-5" style={{ zIndex: 20 }}>Sport</h2>
                  {/* Roue et son décor (au-dessus du fond coloré du survol, derrière la roue) */}
                  <div className="relative z-10 mb-4">
                    <DecorSport />
                    <img src={themeSport === 'pop' ? "/image_Design-SOREA/image_Wheel-Spinner/WS_Sport_Pop.svg" : "/image_Design-SOREA/image_Wheel-Spinner/WS_Sport_Pastel.svg"} alt="Wheel-Spinner Sport" className="relative transition-all duration-300" />
                  </div>
                  <span className="relative z-10 text-sm text-gray-500 text-center">Bouge et dépense-toi</span>
                </Link>

              </div>
            
          </div>

        </div>
  
      </main>

<div 
  className="w-full py-20 relative z-10 flex justify-center"
  style={{background: "linear-gradient(to bottom, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 1) 20%, rgba(255, 255, 255, 1) 80%, rgba(255, 255, 255, 0) 100%)"
  }}>
    <div className="w-full max-w-[1228px] px-4 justify-center">
      <DailyEncouragement />
    </div>
</div>

      {/* FOOTER */}
      <Footer />

      <AuthRequiredModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </div>
  );
}