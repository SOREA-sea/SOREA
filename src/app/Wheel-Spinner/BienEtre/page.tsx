"use client";
import { useState, useEffect } from "react";
import Link from "next/link"; // Import de Link pour le retour
import Navbar from '@/components/Navbar';
import Footer from "@/components/Footer";
import DailyEncouragement from "@/components/DailyEncouragement";
import WheelSpinnerBienEtre from "@/components/WheelSpinnerBienEtre";
import WheelSinnerBienEtrePayment from "@/components/WheelSpinnerBienEtrePayment";
// Ajout des imports pour la gestion de la phase
import { fetchCurrentPhase } from "@/lib/cyclePhase";
import { Phase } from "@/lib/affirmations";
import { EVENEMENT_SYNC_WS } from "@/lib/wheelSpinnerServeur";
import { lireModeDiscret, nomPhase } from "@/lib/modeDiscret";
import { useConsigne } from "@/lib/consignes";
import { CLE_MODE_WS_DEMANDE } from "@/lib/reglagesJeux";
import { REJOUER_OFFERT, rejouerOffert } from "@/lib/roles";

export default function PageBienEtre() {
  // Consigne : « OK » la ferme pour cette visite, « Ne plus afficher » la masque pour toujours sur le compte
  const consigne = useConsigne("ws_bienetre");
  // État pour le mode actif des défis
  const [activeMode, setActiveMode] = useState<"default" | "cycle">("default");
  // Ajout de l'état pour stocker la phase actuelle du cycle
  const [currentPhase, setCurrentPhase] = useState<Phase>("Printemps");
  // Calendrier en mode « Saison » (flocon) : les phases s'appellent Printemps, Été, Automne, Hiver
  const [isSnowflakeMode, setIsSnowflakeMode] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  // Statuts qui rejouent sans payer (admin, ambassadrices) : pour eux, pas de frame de paiement, on rejoue direct
  const [offert, setOffert] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setOffert(rejouerOffert(d?.user?.role)))
      .catch(() => {});
  }, []);
  // Clic sur « Rejouer » : les statuts offerts rejouent tout de suite ; les autres passent par la frame de paiement
  const ouvrirRejouer = () => {
    if (offert) window.location.href = `${window.location.pathname}?success=true&session_id=${REJOUER_OFFERT}`;
    else setShowPaymentModal(true);
  };
  const [wheelKey, setWheelKey] = useState(0);
  // La roue tourne : « Mon rythme » et « Par défaut » ne répondent plus jusqu'à son arrêt
  const [roueTourne, setRoueTourne] = useState(false);
  // État de la roue relu depuis le compte (autre appareil, roue déjà jouée aujourd'hui…) : la roue se réaffiche
  useEffect(() => {
    const relire = () => setWheelKey((k) => k + 1);
    window.addEventListener(EVENEMENT_SYNC_WS, relire);
    return () => window.removeEventListener(EVENEMENT_SYNC_WS, relire);
  }, []);
  // État pour vérifier si le calendrier menstruel est actif (ON/OFF)
  const [isCalendarActive, setIsCalendarActive] = useState<boolean>(true);
  // État pour afficher l'infobulle au survol si désactivé
  const [showTooltip, setShowTooltip] = useState(false);

  // Récupération de la phase et du profil menstruel au chargement de la page
  useEffect(() => {
    fetchCurrentPhase().then(setCurrentPhase);
    // Ouverte par un Fil Rouge réglé sur « Mon rythme » ou « Par défaut » : une fois, effacée dès l'arrivée.
    // « Mon rythme » sans suivi du cycle activé : la roue reste sur « Par défaut », comme le bouton
    const modeDemande = localStorage.getItem(CLE_MODE_WS_DEMANDE);
    localStorage.removeItem(CLE_MODE_WS_DEMANDE);
    fetch("/api/menstrual-profile")
      .then((res) => res.json())
      .then((data) => {
        if (data?.profile) {
          setIsCalendarActive(data.profile.isActive);
          if (modeDemande === "cycle" && data.profile.isActive) setActiveMode("cycle");
          // Mode du calendrier : « Phase » (Phase Lutéale…) ou « Saison » (Automne…)
          setIsSnowflakeMode(lireModeDiscret(data.profile.discreetMode));
        }
      })
      .catch((err) => console.error("Erreur chargement profil", err));
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full bg-gradient-to-b from-purple-50 to-[#f9f5fa] font-sans text-gray-800 relative">
      
      {/* NAVBAR */}
      <div className="w-full">
        <div className="max-w-[1440px] mx-auto px-4 md:px-12 lg:px-[96px] pb-[24px] pt-[24px]">
          <Navbar />
        </div>
      </div>

{consigne.visible && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-xs animate-in fade-in duration-300">
              <div className="w-full max-w-lg mx-4 p-8 bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-purple-100 flex flex-col items-center relative animate-in zoom-in-95 duration-300">
                <p className="text-center text-[#4b3b5c] text-xl font-bold mb-2">
                  Cultive ta paix intérieure
                </p>
                <p className="text-gray-600 text-base mb-8 mt-3">
                  Tourne ton Wheel-Spinner et développe un bien-être durable en apprenant à mieux te connaître, à renforcer ton équilibre émotionnel et à cultiver des habitudes positives qui te permettront de révéler ton plein potentiel.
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
          )}

      {/* CONTENU PRINCIPAL - Juste la roue centrée */}
      <main className="flex-1 w-full flex flex-col items-center py-3">
        <div className="w-full max-w-[1440px] mx-auto flex flex-col items-center">
          
          {/* Bouton Retour stylé */}
          {/* 1. En-tête de la zone de jeu (Retour, Style, Favoris) */}
    
    {/* Bouton Retour stylé */}
          <div className="w-full max-w-[1440px] mx-auto px-6 lg:px-[96px] sticky top-[85px] z-40 pointer-events-none mb-[-60px]">
          <div className="flex flex-col items-start gap-2 pointer-events-auto w-fit">
            <Link 
              href="/Wheel-Spinner" // Lien vers la page de sélection
              className="text-SOREA-V1 font-bold px-6 py-2 rounded-2xl border border-SOREA-V1 hover:bg-SOREA-V1 hover:text-white transition-all shadow-sm flex items-center gap-2 bg-white cursor-pointer"
            >
              ← Retour aux choix
            </Link>
          </div>
          </div>

          {/* La roue spécifique affichée ici directement */}
          {/* 2. Le jeu de la roue (maintenant dans la même div englobante) */}
       
       {/* Conteneur principal côte à côte (Flexbox) */}
          <div className="w-full max-w-[1200px] flex flex-row items-center justify-center gap-20 mt-12 z-10 pointer-events-auto">
            
            {/* Bloc de gauche : Titre et boutons de sélection */}
            <div className="relative flex flex-col items-center text-center gap-8 shrink-0 translate-x-[80px] -mt-[40px]">
              <div className="flex flex-col items-center text-center gap-4">
                <h1 className="text-3xl md:text-4xl font-serif font-light text-[var(--text-Ecriture)] tracking-wider whitespace-nowrap">
                  Défis<br />Bien-être
                </h1>
                {/* Affichage dynamique de la phase si le mode "cycle" est actif */}
                {activeMode === "cycle" && (
                  <h2 className="text-3xl font-semibold text-SOREA-V1 italic">
                    {nomPhase(currentPhase, isSnowflakeMode)}
                  </h2>
                )}
              </div>

              {/* Conteneur global avec le décalage d'origine pour garder l'infobulle libre */}
              <div className="relative">
                {/* Les boutons de sélection de mode (forme pilule avec bordure/stroke intacte) */}
                <div
                  aria-disabled={roueTourne}
                  className={`flex w-[350px] h-[55px] bg-white border border-[#9b6fd9] rounded-xl overflow-hidden shadow-sm transition-opacity ${roueTourne ? "opacity-50 pointer-events-none" : ""}`}
                >
                  <div 
                    className="flex-1 h-full flex items-center justify-center border-r border-[#9b6fd9]"
                    onMouseEnter={() => !isCalendarActive && setShowTooltip(true)}
                    onMouseLeave={() => setShowTooltip(false)}
                  >
                    <button 
                      type="button"
                      disabled={roueTourne}
                      onClick={() => {
                        if (roueTourne) return;
                        if (isCalendarActive) setActiveMode("cycle");
                      }}
                      className={`w-full h-full flex items-center justify-center text-xs font-medium transition-colors text-center px-1 ${
                        !isCalendarActive 
                          ? "bg-gray-100 text-gray-400 cursor-pointer" 
                          : activeMode === "cycle" 
                          ? "bg-purple-100 text-SOREA-V1 font-bold cursor-pointer" 
                          : "text-gray-800 hover:bg-purple-50 cursor-pointer"
                      }`}
                    >
                      Mon rythme
                    </button>
                  </div>

                  <button 
                    type="button"
                    disabled={roueTourne}
                    onClick={() => {
                      if (!roueTourne) setActiveMode("default");
                    }}
                    className={`flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors cursor-pointer text-center px-1 ${
                      activeMode === "default" ? "bg-purple-100 text-SOREA-V1 font-bold" : "text-gray-800 hover:bg-purple-50"
                    }`}
                  >
                    Par défaut
                  </button>
                </div>

                {/* Infobulle placée EN BAS et PLUS LARGE (350px comme la pilule) */}
                {!isCalendarActive && showTooltip && (
                  <div className="absolute top-full mt-3 left-0 w-[250px] p-3.5 bg-gray-800 text-white text-xs rounded-xl shadow-2xl z-50 pointer-events-none text-center animate-in fade-in duration-200 leading-relaxed">
                    Active ton calendrier de suivi pour <br/> découvrir les défis selon ton cycle.
                  </div>
                )}
              </div>
            </div>

            {/* Bloc de droite : La roue spécifique avec son échelle */}
            <div className="relative flex flex-col items-center scale-65 origin-top shrink-0">
              <div className="relative flex justify-center items-center">
                {/* Transmission du mode à la roue */}
                <WheelSpinnerBienEtre 
                  key={wheelKey} 
                  mode={activeMode} 
                  onTourne={setRoueTourne}
                  onOpenPayment={ouvrirRejouer}
                />
              </div>
            </div>

          </div>
    
  </div>
  
      </main>

      <WheelSinnerBienEtrePayment
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
      />
     
           {/* FOOTER */}
           <Footer />
         </div>
       );
     }