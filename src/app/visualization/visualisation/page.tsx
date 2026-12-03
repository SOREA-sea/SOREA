"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import VisualisationGallery from "@/components/VisualisationGallery";
import ZoneReservee from "@/components/ZoneReservee";
import VisualisationPayment from "@/components/VisualisationPayment";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { signalerJeuTermine } from "@/lib/parcoursFilRouge";


interface CropTransform {
  scale: number;
  x: number;
  y: number;
}

interface VisualisationImage {
  url: string;
  transform?: CropTransform;
}

interface VisualisationCard {
  id: string;
  title: string;
  images: (string | VisualisationImage)[];
}

export default function Page() {
  const [activePellicule, setActivePellicule] = useState<VisualisationCard | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeMode, setActiveMode] = useState<"aleatoire" | "favoris" | "album">("album");
  const [randomImages, setRandomImages] = useState<(string | VisualisationImage)[]>([]);
  const [favoriteImages, setFavoriteImages] = useState<(string | VisualisationImage)[]>([]);
  const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false);

  const [activeFavoriteCard, setActiveFavoriteCard] = useState<VisualisationCard | null>(null);
  const [selectedBoutiqueCard, setSelectedBoutiqueCard] = useState<any | null>(null);
  const [hasPurchaseNotif, setHasPurchaseNotif] = useState(false);

  // Fonction pour récupérer les images favorites de la album ET de la boutique
  const loadFavoriteImages = () => {
    if (typeof window !== "undefined") {
      const savedGallery = localStorage.getItem("sorea_visualisation_pellicules");
      const savedBoutique = localStorage.getItem("sorea_visualisation_boutique");
      const savedFavs = localStorage.getItem("sorea_visualisation_favorites");
      
      if (savedFavs) {
        try {
          const gallery: VisualisationCard[] = savedGallery ? JSON.parse(savedGallery) : [];
          const boutique: VisualisationCard[] = savedBoutique ? JSON.parse(savedBoutique) : [];
          const combined = [...gallery, ...boutique];
          const favIds: string[] = JSON.parse(savedFavs);
          
          const favCards = combined.filter((p) => favIds.includes(p.id));
          if (favCards.length > 0) {
            setActiveFavoriteCard(favCards[0]);
          } else {
            setActiveFavoriteCard(null);
          }

          const allFavImages = favCards.flatMap((p) => p.images || []);
          setFavoriteImages(allFavImages);
          setCurrentIndex(allFavImages.length);
        } catch (e) {
          console.error("Erreur de chargement des favoris de visualisation", e);
        }
      } else {
        setFavoriteImages([]);
        setActiveFavoriteCard(null);
      }
    }
  };

  // État pour le plein écran
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Fonction pour récupérer toutes les images de la album et les mélanger
  const loadRandomImages = () => {
    if (typeof window !== "undefined") {
      const savedGallery = localStorage.getItem("sorea_visualisation_pellicules");
      if (savedGallery) {
        try {
          const gallery: VisualisationCard[] = JSON.parse(savedGallery);
          // Récupère toutes les images uniques de toutes les pellicules de la album
          const allImages = gallery.flatMap((p) => p.images || []);
          // Mélange aléatoire des images existantes
          const shuffled = [...allImages].sort(() => Math.random() - 0.5);
          setRandomImages(shuffled);
          setCurrentIndex(shuffled.length); // Positionne au milieu pour la boucle infinie fluide
        } catch (e) {
          console.error("Erreur de mélange aléatoire des images", e);
        }
      }
    }
  };

  // Charger la pellicule active depuis le localStorage
  const loadActivePellicule = () => {
    if (typeof window !== "undefined") {
      const savedActive = localStorage.getItem("sorea_active_visualisation_pellicule");
      if (savedActive) {
        try {
          const parsed = JSON.parse(savedActive);
          setActivePellicule(parsed);
          setCurrentIndex(parsed.images?.length || 0);
          return;
        } catch (e) {
          console.error("Erreur de lecture de la pellicule active", e);
        }
      }

      // Si aucune pellicule active n'est sélectionnée, prendre la première de la album
      const savedGallery = localStorage.getItem("sorea_visualisation_pellicules");
      if (savedGallery) {
        try {
          const gallery = JSON.parse(savedGallery);
          if (gallery.length > 0) {
            setActivePellicule(gallery[0]);
            setCurrentIndex(gallery[0].images?.length || 0);
          }
        } catch (e) {
          console.error("Erreur de lecture de la album", e);
        }
      }
    }
  };

  // Badge de notification d'achat de pellicule (bouton Album)
  useEffect(() => {
    const checkPurchaseNotif = () => {
      setHasPurchaseNotif(localStorage.getItem("sorea_visualisation_purchase_notification") === "true");
    };
    checkPurchaseNotif();
    window.addEventListener("sorea_visualisation_purchase_notification_update", checkPurchaseNotif);
    window.addEventListener("storage", checkPurchaseNotif);
    return () => {
      window.removeEventListener("sorea_visualisation_purchase_notification_update", checkPurchaseNotif);
      window.removeEventListener("storage", checkPurchaseNotif);
    };
  }, []);

  // Gérer le retour de paiement réussi Stripe pour la visualisation
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("success") === "true") {
      const itemId = query.get("itemId") || query.get("id");
      const sessionId = query.get("session_id");
      window.history.replaceState({}, "", window.location.pathname);
      // L'article n'est rangé que si le serveur confirme auprès de Stripe que CE paiement est réglé, pour CE produit
      fetch("/api/checkout/confirmer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((data) => {
          if (!itemId || String(data?.produitId) !== itemId) {
            alert("Ton paiement n'a pas pu être confirmé : rien n'a été ajouté. Si tu as été débitée, contacte-nous.");
            return;
          }
          const purchased = JSON.parse(localStorage.getItem("sorea_purchased_items") || "[]");
          if (!purchased.includes(itemId)) {
            purchased.push(itemId);
            localStorage.setItem("sorea_purchased_items", JSON.stringify(purchased));
          }

          // Transfert automatique de la boutique vers l'album de visualisation
          const savedBoutique = JSON.parse(localStorage.getItem("sorea_visualisation_boutique") || "[]");
          const savedPellicules = JSON.parse(localStorage.getItem("sorea_visualisation_pellicules") || "[]");
          const itemToMove = savedBoutique.find((item: any) => item.id === itemId);
          if (itemToMove) {
            const updatedBoutique = savedBoutique.filter((item: any) => item.id !== itemId);
            const updatedPellicules = [...savedPellicules, itemToMove];
            localStorage.setItem("sorea_visualisation_boutique", JSON.stringify(updatedBoutique));
            localStorage.setItem("sorea_visualisation_pellicules", JSON.stringify(updatedPellicules));
            window.dispatchEvent(new Event("storage"));
            localStorage.setItem("sorea_visualisation_purchase_notification", "true");
            setHasPurchaseNotif(true);
            window.dispatchEvent(new Event("sorea_visualisation_purchase_notification_update"));
          }
          alert("Paiement réussi ! Ta pellicule a été transférée dans ton album.");
        });
    }
  }, []);

  useEffect(() => {
    loadActivePellicule();

    // Réagir immédiatement quand l'utilisateur clique sur "🎬 Projeter" dans VisualisationGallery
    const handlePelliculeChange = () => {
      loadActivePellicule();
    };

    window.addEventListener("visualisationPelliculeChanged", handlePelliculeChange);
    return () => {
      window.removeEventListener("visualisationPelliculeChanged", handlePelliculeChange);
    };
  }, []);

// Gestion de la fermeture du plein écran avec la touche Échap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

const [noTransition, setNoTransition] = useState(false);

  const rawImages = activeMode === "album" 
    ? (activePellicule?.images || []) 
    : activeMode === "favoris" 
    ? favoriteImages 
    : randomImages;
  const totalReal = rawImages.length;
  // On répète la liste 3 fois pour permettre une boucle infinie et fluide indéfiniment à chaque clic
  const images = totalReal > 0 ? [...rawImages, ...rawImages, ...rawImages] : [];

  // Parcours Fil Rouge : la Visualisation est terminée quand chaque image de la projection a été vue au moins une fois
  const imagesVuesRef = React.useRef<Set<number>>(new Set());
  const cleProjection = `${activeMode}-${activePellicule?.id ?? ""}-${totalReal}`;
  const cleProjectionRef = React.useRef(cleProjection);
  useEffect(() => {
    if (totalReal === 0) return;
    if (cleProjectionRef.current !== cleProjection) {
      // Autre pellicule ou autre mode : on recommence à compter
      cleProjectionRef.current = cleProjection;
      imagesVuesRef.current = new Set();
    }
    imagesVuesRef.current.add(((currentIndex % totalReal) + totalReal) % totalReal);
    if (imagesVuesRef.current.size >= totalReal) signalerJeuTermine("appareil");
  }, [currentIndex, totalReal, cleProjection]);

 const changeSlide = (direction: -1 | 1) => {
    if (totalReal <= 1) return;

    // Si on atteint les extrémités de la liste triplée, on glisse d'abord normalement, puis on réinitialise l'index en arrière-plan sans transition une fois l'animation finie (500ms)
    setCurrentIndex((prev) => {
      const nextIndex = prev + direction;
      return nextIndex;
    });

    setTimeout(() => {
      setCurrentIndex((prev) => {
        if (prev >= totalReal * 2) {
          setNoTransition(true);
          const resetVal = totalReal + (prev % totalReal);
          requestAnimationFrame(() => {
            requestAnimationFrame(() => setNoTransition(false));
          });
          return resetVal;
        }
        if (prev < totalReal) {
          setNoTransition(true);
          const resetVal = totalReal * 2 - (totalReal - (prev % totalReal));
          requestAnimationFrame(() => {
            requestAnimationFrame(() => setNoTransition(false));
          });
          return resetVal;
        }
        return prev;
      });
    }, 500);
  };

return (
    <div className="min-h-screen flex flex-col w-full bg-gradient-to-b from-purple-50 to-[#f9f5fa] font-sans text-gray-800">
      
      {/* NAVBAR */}
      <div className="w-full">
        <div className="max-w-[1440px] mx-auto px-6 md:px-[96px] pb-[24px]">
          <Navbar />
        </div>
      </div>
      
<div className="w-full max-w-[1440px] mx-auto px-[96px] sticky top-[85px] z-40 pointer-events-none mb-[-60px]">
          <div className="flex flex-col items-start gap-2 pointer-events-auto w-fit">
            <Link href="welcomevisualization">
              <button className="flex items-center gap-2 bg-white text-[#8B47FF] font-bold px-6 py-3 rounded-xl shadow-md transition-all duration-300 hover:scale-105 hover:shadow-xl cursor-pointer border border-[#8B47FF]">
                ← Retour
              </button>
            </Link>
          </div>
        </div>

      {/* CONTENU PRINCIPAL DU JEU */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto flex items-center mt-18 mb-9.5 pl-[90px]">
        

        <div className="flex items-center gap-10 md:gap-16 relative">
          
          {/* GROUPE "VISUALISATION" ET LES 2 BOUTONS STYLISÉS À GAUCHE */}
          <div className="flex flex-col items-center gap-10">
            <div className="flex flex-col items-center text-center gap-4">
              <h1 className="text-3xl md:text-4xl font-serif font-light text-[#212121] tracking-wider whitespace-nowrap">
                Visualisation
              </h1>
              {activeMode === "album" && activePellicule && (
                <h2 className="text-2xl font-semibold text-[#7F4DC5] italic">
                  {activePellicule.title}
                </h2>
              )}
              {activeMode === "favoris" && activeFavoriteCard && (
                <h2 className="text-2xl font-semibold text-[#7F4DC5] italic">
                  {activeFavoriteCard.title}
                </h2>
              )}
            </div>

            {/* Les 3 boutons de sélection */}
            <div className="flex w-[350px] h-[55px] bg-white border border-[#9b6fd9] rounded-[10px] overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setActiveMode("aleatoire");
                  loadRandomImages();
                }}
                className={`flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors border-r border-[#9b6fd9] cursor-pointer text-center px-2 ${
                  activeMode === "aleatoire"
                    ? "bg-purple-100 text-[#7F4DC5] font-bold"
                    : "text-gray-800 hover:bg-purple-50"
                }`}
              >
                Aléatoire
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveMode("favoris");
                  loadFavoriteImages();
                }}
                className={`flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors border-r border-[#9b6fd9] cursor-pointer text-center px-2 ${
                  activeMode === "favoris"
                    ? "bg-purple-100 text-[#7F4DC5] font-bold"
                    : "text-gray-800 hover:bg-purple-50"
                }`}
              >
                Favoris
              </button>

              {/* Sans compte : « Album » et le bouton play affichent « Connecte-toi pour continuer » */}
              <ZoneReservee>
              <button
                type="button"
                onClick={() => {
                  setActiveMode("album");
                  loadActivePellicule();
                  setIsGalleryModalOpen(true);
                }}
                className={`relative flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors cursor-pointer text-center px-2 ${
                  activeMode === "album"
                    ? "bg-purple-100 text-[#7F4DC5] font-bold"
                    : "text-gray-800 hover:bg-purple-50"
                }`}
              >
               Album
               {hasPurchaseNotif && (
                 <span className="absolute top-1.5 right-2 w-2.5 h-2.5 bg-[#00CEC9] rounded-full animate-pulse pointer-events-none" />
               )}
              </button>
              </ZoneReservee>
            </div>
          </div>
          
          {/* Conteneur de la Pellicule SVG */}
          <div className="w-[300px] h-[300px] sm:w-[380px] sm:h-[380px] md:w-[440px] md:h-[440px] overflow-hidden relative drop-shadow-xl flex items-center justify-center">
            <img
              src="/image_Design-SOREA/Pellicule.svg"
              alt="Cadre Pellicule"
              className="absolute inset-0 w-full h-full object-contain z-10 pointer-events-none"
            />

            <div className="relative z-20 w-[58%] h-[65%] overflow-hidden flex items-center justify-center">
              {images.length > 0 ? (
                <img
                  src={typeof images[currentIndex] === "string" ? images[currentIndex] : images[currentIndex].url}
                  alt={`Image ${currentIndex + 1}`}
                  className="w-full h-full object-contain transition-all duration-300 select-none"
                  style={
                    typeof images[currentIndex] !== "string" && images[currentIndex]?.transform
                      ? {
                          transform: `translate(${images[currentIndex].transform.x}px, ${images[currentIndex].transform.y}px) scale(${images[currentIndex].transform.scale})`,
                        }
                      : undefined
                  }
                />
              ) : (
                <div className="w-full h-full bg-purple-50/90 flex items-center justify-center p-6 text-center">
                  <span className="text-purple-900 font-medium text-sm md:text-base leading-snug">
                    Intègre des images dans <br/>ton album pour visualiser
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Bouton Play unique sans state (changement au survol CSS) */}
          <div className="flex items-center justify-center z-20">
            <ZoneReservee>
            <button
              onClick={() => {
                if (activeMode === "favoris" && activeFavoriteCard) {
                  const boutiqueCards = JSON.parse(localStorage.getItem("sorea_visualisation_boutique") || "[]");
                  const foundBoutique = boutiqueCards.find((c: any) => c.id === activeFavoriteCard.id);
                  if (foundBoutique) {
                    setSelectedBoutiqueCard(foundBoutique);
                    return;
                  }
                }
                setIsFullscreen(true);
              }}
              className="group hover:scale-105 active:scale-95 transition-transform cursor-pointer relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center"
              title="Lancer la projection en plein écran"
            >
              <img
                src="/image_icone/play0.svg"
                alt="Play"
                className="w-full h-full drop-shadow-md group-hover:hidden"
              />
              <img
                src="/image_icone/play1.svg"
                alt="Play Hover"
                className="w-full h-full drop-shadow-md hidden group-hover:block"
              />
            </button>
            </ZoneReservee>
          </div>

        </div>
      </main>

      {/* FOOTER */}
      <Footer />

      {/* OVERLAY PLEIN ÉCRAN (Fond gris semi-transparent et flouté) */}
      {isFullscreen && typeof window !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[99999] bg-[#212121] backdrop-blur-md flex items-center justify-center animate-fade-in">
          
          {/* Bouton Croix pour fermer adaptatif au zoom (taille et marge en vh/vw) */}
                <button
                    onClick={() => setIsFullscreen(false)}
                    className="absolute top-[3vh] right-[3vw] text-white hover:text-purple-300 p-[1.2vh] rounded-full bg-black/20 hover:bg-black/40 transition-all cursor-pointer z-[100000] flex items-center justify-center"
                    title="Quitter le plein écran (Échap)"
                >
                    <X className="w-[4vh] h-[4vh]" />
                </button>

          <div className="flex items-center justify-center gap-8 md:gap-14 w-full h-full px-6 pl-[120px]">
            
            {/* Conteneur Géant de la Pellicule en mode Glissement Vertical (Duplication) */}
<div className="w-[115vw] h-[105vh] max-w-[125vh] max-h-[110vw] overflow-hidden relative drop-shadow-2xl flex items-center justify-center">  
  {images.length > 0 ? (
    <div
      className={`absolute top-0 left-0 w-full h-full flex flex-col z-20 ${
        noTransition ? "" : "transition-transform duration-500 ease-in-out"
      }`}
      style={{ transform: `translateY(calc(-${currentIndex} * 100%))` }}
    >
      {images.map((imgSrc, idx) => (
        <div key={idx} className="w-full h-full flex-shrink-0 relative flex items-center justify-center">
          {/* Fond de la pellicule pour chaque slide dupliqué */}
          <img
            src="/image_Design-SOREA/Pellicule.svg"
            alt="Cadre Pellicule Plein Écran"
            className="absolute inset-0 w-full h-full object-contain z-10 pointer-events-none"
          />
          {/* Image interne dupliquée */}
          <div className="relative z-20 w-[62%] h-[75%] overflow-hidden flex items-center justify-center">
            <img
              src={typeof imgSrc === "string" ? imgSrc : imgSrc.url}
              alt={`Image ${idx + 1}`}
              className="w-full h-full object-contain select-none pointer-events-none"
              style={
                typeof imgSrc !== "string" && imgSrc?.transform
                  ? {
                      transform: `translate(${imgSrc.transform.x}px, ${imgSrc.transform.y}px) scale(${imgSrc.transform.scale})`,
                    }
                  : undefined
              }
            />
          </div>
        </div>
      ))}
    </div>
  ) : (
    <div className="w-full h-full relative flex items-center justify-center z-20">
      <img
        src="/image_Design-SOREA/Pellicule.svg"
        alt="Cadre Pellicule Vide"
        className="absolute inset-0 w-full h-full object-contain z-10 pointer-events-none"
      />
      <div className="relative z-20 w-[60%] h-[72%] bg-purple-100/60 flex items-center justify-center p-6 text-center">
        <span className="text-purple-900 font-medium text-base md:text-lg leading-snug">
          Intègre des images dans <br/> ton album pour visualiser
        </span>
      </div>
    </div>
  )}
</div>

            {/* Flèches de navigation adaptatives au zoom */}
<div className="flex flex-col gap-[3vh] z-20">
  <button
    onClick={() => changeSlide(-1)}
    disabled={images.length <= 1}
    className="hover:scale-110 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-white/90 p-[1.5vh] rounded-[2vh] shadow-lg border border-purple-100 flex items-center justify-center"
    title="Image précédente"
  >
    <img
      src="/image_icone/ArrowCarousel.svg"
      alt="Précédent"
      className="w-[8vh] h-[8vh] rotate-180"
    />
  </button>

  <button
    onClick={() => changeSlide(1)}
    disabled={images.length <= 1}
    className="hover:scale-110 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-white/90 p-[1.5vh] rounded-[2vh] shadow-lg border border-purple-100 flex items-center justify-center"
    title="Image suivante"
  >
    <img
      src="/image_icone/ArrowCarousel.svg"
      alt="Suivant"
      className="w-[8vh] h-[8vh] rotate-0"
    />
  </button>
</div>

          </div>
        </div>,
        document.body
      )}

      {/* Modale de l'Album */}
      <VisualisationGallery
        externalIsOpen={isGalleryModalOpen}
        setExternalIsOpen={setIsGalleryModalOpen}
      />

      {/* MODALE DE PAIEMENT DE LA BOUTIQUE VISUALISATION */}
      {selectedBoutiqueCard && (
        <VisualisationPayment
          isOpen={!!selectedBoutiqueCard}
          onClose={() => setSelectedBoutiqueCard(null)}
          onPaymentSuccess={() => {
            alert(`Paiement réussi pour la pellicule "${selectedBoutiqueCard.title}" !`);
            setSelectedBoutiqueCard(null);
            setIsFullscreen(true);
          }}
          data={{
            id: selectedBoutiqueCard.id,
            title: selectedBoutiqueCard.title,
            imagesCount: selectedBoutiqueCard.images ? selectedBoutiqueCard.images.length : 3,
            description: selectedBoutiqueCard.description || "Une parenthèse en images pour conserver les instants qui vous font du bien et célébrer votre équilibre au quotidien.",
            price: selectedBoutiqueCard.price || 0.95,
            imageUrl: selectedBoutiqueCard.imageUrl || (selectedBoutiqueCard.images?.[0] ? (typeof selectedBoutiqueCard.images[0] === 'string' ? selectedBoutiqueCard.images[0] : selectedBoutiqueCard.images[0].url) : "/image_Design-SOREA/PelliculeTest.svg"),
          }}
        />
      )}
    </div>
  );
}