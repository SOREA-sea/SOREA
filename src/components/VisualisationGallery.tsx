"use client";

import { PELLICULES_DE_DEPART } from "@/lib/cartesDeDepart";
import { cadrageCss, decalageRelatif } from "@/lib/cadrageImage";
import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X, Plus, Edit2, Trash2 } from "lucide-react";
import VisualisationPayment from "@/components/VisualisationPayment";
import { getBoutiqueVisualisationsAction } from "@/app/dashboard/admin/products/actions";
import BadgeAchete, { estAchetee } from "@/components/BadgeAchete";
import MessageSorea, { type Message } from "@/components/MessageSorea";

// Même limite que le serveur (src/app/api/galeries/route.ts, MAX_CARTES)
const MAX_PELLICULES = 300;
const MESSAGE_ALBUM_PLEIN: Message = {
  titre: "Album complet",
  texte: `Tu as atteint le maximum de ${MAX_PELLICULES} pellicules. Supprime-en une pour faire de la place.`,
};
const MESSAGE_CORBEILLE_PLEINE: Message = {
  titre: "Corbeille pleine",
  texte: `Ta Corbeille contient déjà ${MAX_PELLICULES} pellicules. Supprime-en définitivement une avant d'en jeter une autre.`,
};
import { CLE_FAVORI_VISUALISATION, favoriValide } from "@/lib/favoriUnique";
import { EVENEMENT_SYNC_GALERIES, signalerChoix, synchroniserGaleries } from "@/lib/galeriesServeur";
import { preparerPhoto } from "@/lib/compresserImage";
import ConfirmerSortieAjustement, { reglageModifie } from "@/components/ConfirmerSortieAjustement";
import { demanderProjection } from "@/lib/pelliculeActive";

export interface CropTransform {
  scale: number;
  x: number;
  y: number;
  relatif?: boolean; // x et y en part du cadre (sinon : anciens réglages en pixels)
}

export interface VisualisationImage {
  url: string;
  transform?: CropTransform;
}

export interface VisualisationCard {
  id: string;
  title: string;
  images: (string | VisualisationImage)[];
}

// Pellicules de départ de l'album (avant toute modification de l'utilisatrice).
// Aussi lues par la fenêtre « Mes visualisations » du calendrier (MesVisualisations.tsx).
export const PELLICULES_PAR_DEFAUT: VisualisationCard[] = PELLICULES_DE_DEPART;

interface VisualisationGalleryProps {
  externalIsOpen?: boolean;
  setExternalIsOpen?: (open: boolean) => void;
}

export default function VisualisationGallery({
  externalIsOpen,
  setExternalIsOpen,
}: VisualisationGalleryProps) {
  const router = useRouter();
  const [pellicules, setPellicules] = useState<VisualisationCard[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_visualisation_pellicules");
      if (saved) return JSON.parse(saved);
    }
    return PELLICULES_PAR_DEFAUT;
  });

  const [favoriteId, setFavoriteId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_visualisation_favorites");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed[0]) return parsed[0];
        if (parsed) return parsed;
      }
      // S'il n'y a pas de favori sauvegardé, on regarde dans l'album ou dans la boutique
      const savedPell = JSON.parse(localStorage.getItem("sorea_visualisation_pellicules") || "[]");
      const savedBout = JSON.parse(localStorage.getItem("sorea_visualisation_boutique") || "[]");
      if (savedPell.length > 0) return savedPell[0].id;
      if (savedBout.length > 0) return savedBout[0].id;
    }
    return null;
  });

  const [trash, setTrash] = useState<VisualisationCard[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_visualisation_trash");
      if (saved) return JSON.parse(saved);
    }
    return [];
  });

  const [boutiqueCards, setBoutiqueCards] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_visualisation_boutique");
      if (saved) return JSON.parse(saved);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem("sorea_visualisation_boutique", JSON.stringify(boutiqueCards));
    } catch (e) {
      console.error("Stockage plein : boutique non sauvegardée", e);
    }
  }, [boutiqueCards]);

  useEffect(() => {
    const handleStorageChange = () => {
      // La Boutique vient de la base (GameProduct) : la même pour tous les comptes
      getBoutiqueVisualisationsAction().then((result) => {
        if (result.success) setBoutiqueCards(result.products);
      });
      const savedPell = localStorage.getItem("sorea_visualisation_pellicules");
      if (savedPell) setPellicules(JSON.parse(savedPell));
    };

    // Chargement initial au montage ou à l'ouverture de la modale ; l'album du compte est relu en base
    handleStorageChange();
    void synchroniserGaleries();

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("visualisationSentToBoutique", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("visualisationSentToBoutique", handleStorageChange);
    };
  }, [externalIsOpen]);

  // Album relu en base (navigateur vidé, autre appareil, autre compte) : pellicules, Corbeille et favori
  useEffect(() => {
    const relire = () => {
      const lire = <T,>(cle: string, defaut: T): T => {
        try {
          const v = localStorage.getItem(cle);
          return v ? (JSON.parse(v) as T) : defaut;
        } catch {
          return defaut;
        }
      };
      setPellicules(lire<VisualisationCard[]>("sorea_visualisation_pellicules", PELLICULES_PAR_DEFAUT));
      setTrash(lire<VisualisationCard[]>("sorea_visualisation_trash", []));
      const fav = lire<unknown>(CLE_FAVORI_VISUALISATION, null);
      setFavoriteId(Array.isArray(fav) ? (fav[0] ?? null) : typeof fav === "string" ? fav : null);
    };
    window.addEventListener(EVENEMENT_SYNC_GALERIES, relire);
    return () => window.removeEventListener(EVENEMENT_SYNC_GALERIES, relire);
  }, []);

  // Une pellicule de la Boutique n'est favorite que si son numéro ne se confond pas avec celui d'une pellicule de
  // l'album (ex. « 1 ») : jamais deux étoiles à la fois (comme dans la galerie du Miroir)
  // Carte de la Boutique déjà achetée : pas de second paiement, un message dit où la retrouver
  const [messageAchat, setMessageAchat] = useState<Message | null>(null);
  // Le serveur garde au plus MAX_PELLICULES pellicules par album et par Corbeille : au-delà, rien ne serait sauvegardé
  const albumPlein = pellicules.length >= MAX_PELLICULES;
  const ouvrirBoutique = (card: { id: string; title?: string }) => {
    if (!estAchetee(card, [...pellicules, ...trash]) && albumPlein) {
      setMessageAchat(MESSAGE_ALBUM_PLEIN); // avant le paiement : une pellicule payée doit pouvoir être rangée
      return;
    }
    if (estAchetee(card, [...pellicules, ...trash])) {
      const enCorbeille = estAchetee(card, trash) && !estAchetee(card, pellicules);
      setMessageAchat({
        titre: "Déjà achetée",
        texte: enCorbeille
          ? `Tu as déjà « ${card.title} » : elle est dans ta Corbeille, restaure-la pour la retrouver.`
          : `Tu as déjà « ${card.title} » : elle est dans ton album (onglet Album).`,
      });
      return;
    }
    setSelectedBoutiqueCard(card);
    setIsOpen(false);
  };

  const isBoutiqueFavori = (id: string) => favoriteId === id && !pellicules.some((p) => p.id === id);

  // Favori changé (étoile, favori supprimé ou mis à la Corbeille…) : la page de la Visualisation relit son favori
  const favoriPrecedent = useRef(favoriteId);
  useEffect(() => {
    if (favoriPrecedent.current === favoriteId) return;
    favoriPrecedent.current = favoriteId;
    window.dispatchEvent(new Event("visualisationFavoriChanged"));
  }, [favoriteId]);

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavoriteId((prev) => {
      // Si la pellicule cliquée est déjà en favori, on ne fait rien (on garde le favori actif obligatoirement)
      if (prev === id) {
        return prev;
      }
      // Sinon, on remplace par le nouvel ID sélectionné
      const updated = id;
      localStorage.setItem("sorea_visualisation_favorites", JSON.stringify([updated]));
      return updated;
    });
  };

  // Navigateur plein (environ 5 Mo pour tout le site) : la dernière modification n'a pas pu être enregistrée
  const [stockagePlein, setStockagePlein] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem("sorea_visualisation_pellicules", JSON.stringify(pellicules));
      localStorage.setItem("sorea_visualisation_trash", JSON.stringify(trash));
      setStockagePlein(false);
    } catch (e) {
      console.error("Stockage plein : pellicules non sauvegardées", e);
      setStockagePlein(true);
    }

    // Toujours un favori tant qu'il y a des pellicules (album ou boutique) : favori supprimé ou album vide puis
    // rempli, la première pellicule devient favorite
    const valide = favoriValide(CLE_FAVORI_VISUALISATION, [...pellicules, ...boutiqueCards]);
    if (valide !== favoriteId) setFavoriteId(valide);
  }, [pellicules, trash, boutiqueCards, favoriteId]);

  // Album changé (pellicule modifiée, mise à la Corbeille, supprimée…) : la projection relit sa pellicule dans
  // l'album, pour ne pas montrer une ancienne version ou une pellicule supprimée
  const albumPrecedent = useRef<string | null>(null);
  useEffect(() => {
    const album = JSON.stringify(pellicules);
    const avant = albumPrecedent.current;
    albumPrecedent.current = album;
    // Pas au premier affichage, ni quand l'album est simplement relu sans changement
    if (avant !== null && avant !== album) window.dispatchEvent(new Event("visualisationPelliculeChanged"));
  }, [pellicules]);

  const [isAdjustMode, setIsAdjustMode] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [cropScale, setCropScale] = useState(1);
  const [cropPos, setCropPos] = useState({ x: 0, y: 0 });

  // Réglage de l'image à l'ouverture de l'ajustement : la croix ou Échap demandent confirmation s'il a changé
  // sans être validé
  const [reglageOuvert, setReglageOuvert] = useState({ scale: 1, x: 0, y: 0 });
  const [confirmerSortie, setConfirmerSortie] = useState(false);
  const fermerAjustement = () => {
    setConfirmerSortie(false);
    setSelectedImageIndex(null);
    setCropScale(1);
    setCropPos({ x: 0, y: 0 });
  };
  const demanderFermeture = () => {
    if (reglageModifie(reglageOuvert, { scale: cropScale, ...cropPos })) setConfirmerSortie(true);
    else fermerAjustement();
  };
  // Échap : comme la croix (et referme la confirmation si elle est ouverte)
  useEffect(() => {
    if (selectedImageIndex === null) return;
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmerSortie) setConfirmerSortie(false);
      else demanderFermeture();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  // Début du glisser : position de la souris, ramenée au cadrage de départ, et taille du cadre (déplacement en part du cadre)
  const [dragStartPos, setDragStartPos] = useState({ x: 0, y: 0, largeur: 1, hauteur: 1 });

  const [hasPurchaseNotif, setHasPurchaseNotif] = useState(false);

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

  // Éteint le badge (ici et sur le bouton Album de la page)

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;


  // Badge d'achat : il s'éteint tout seul après 5 secondes de galerie ouverte en tout. Fermer puis rouvrir la galerie
  // reprend le décompte là où il en était (temps déjà vu gardé dans le navigateur) ; un clic sur l'onglet ne l'éteint
  // pas plus tôt.
  useEffect(() => {
    if (!isOpen || !hasPurchaseNotif) return;
    const cleVu = "sorea_visualisation_purchase_notification_vu";
    const deja = Number(localStorage.getItem(cleVu)) || 0;
    const debut = Date.now();
    const fin = setTimeout(() => {
      localStorage.removeItem("sorea_visualisation_purchase_notification");
      localStorage.removeItem(cleVu);
      setHasPurchaseNotif(false);
      window.dispatchEvent(new Event("sorea_visualisation_purchase_notification_update"));
    }, Math.max(0, 5000 - deja));
    return () => {
      clearTimeout(fin);
      // Galerie fermée avant la fin : le temps vu est gardé ; badge déjà éteint : plus rien à garder
      if (localStorage.getItem("sorea_visualisation_purchase_notification") === "true") localStorage.setItem(cleVu, String(deja + Date.now() - debut));
      else localStorage.removeItem(cleVu);
    };
  }, [isOpen, hasPurchaseNotif]);
  const setIsOpen = (val: boolean | ((prev: boolean) => boolean)) => {
    const resolvedVal = typeof val === "function" ? val(isOpen) : val;
    if (setExternalIsOpen) {
      setExternalIsOpen(resolvedVal);
    }
    setInternalIsOpen(resolvedVal);
  };

  const [previewTab, setPreviewTab] = useState<"album" | "boutique" | "corbeille">("album");
  const [activeTab, setActiveTab] = useState<"album" | "boutique" | "corbeille">("album");

  const [selectedBoutiqueCard, setSelectedBoutiqueCard] = useState<any | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [currentTitle, setCurrentTitle] = useState("");
  const [currentImages, setCurrentImages] = useState<(string | VisualisationImage)[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTitle.trim()) return;
    if (currentTitle.replace(/\s/g, "").length > 30) return;

    if (editingId) {
      setPellicules(
        pellicules.map((item) =>
          item.id === editingId
            ? { ...item, title: currentTitle, images: currentImages }
            : item
        )
      );
      setEditingId(null);
    } else {
      if (albumPlein) {
        setMessageAchat(MESSAGE_ALBUM_PLEIN);
        return;
      }
      setPellicules([
        ...pellicules,
        { id: Date.now().toString(), title: currentTitle, images: currentImages },
      ]);
    }

    setCurrentTitle("");
    setCurrentImages([]);
    setIsAdding(false);
  };

  const startEdit = (card: VisualisationCard) => {
    setEditingId(card.id);
    setCurrentTitle(card.title || "");
    setCurrentImages(card.images || []);
    setIsAdding(true);
    setActiveMenuId(null);
  };

  const selectForProjection = (card: VisualisationCard) => {
    localStorage.setItem("sorea_active_visualisation_pellicule", JSON.stringify(card));
    demanderProjection(); // la Visualisation s'ouvre sur cette pellicule (pas sur les Favoris)
    signalerChoix("visualisation"); // part en base avant que la page de projection ne la relise
    window.dispatchEvent(new Event("visualisationPelliculeChanged"));
    setActiveMenuId(null);
    setIsOpen(false); // la fenêtre de l'album se ferme (sur cette page comme sur l'accueil de la Visualisation)
    // Projetée depuis une autre page (ex. l'accueil de la Visualisation) : on va directement à la projection
    if (window.location.pathname !== "/visualization/visualisation") router.push("/visualization/visualisation");
  };

  const deleteCard = (id: string) => {
    const cardToDelete = pellicules.find((card) => card.id === id);
    if (cardToDelete) {
      if (trash.length >= MAX_PELLICULES) {
        setMessageAchat(MESSAGE_CORBEILLE_PLEINE);
        setActiveMenuId(null);
        return;
      }
      setTrash([...trash, cardToDelete]);
      setPellicules(pellicules.filter((card) => card.id !== id));
    }
    setActiveMenuId(null);
  };

  const restoreCard = (id: string) => {
    const cardToRestore = trash.find((card) => card.id === id);
    if (cardToRestore) {
      if (albumPlein) {
        setMessageAchat(MESSAGE_ALBUM_PLEIN);
        setActiveMenuId(null);
        return;
      }
      setPellicules([...pellicules, cardToRestore]);
      setTrash(trash.filter((card) => card.id !== id));
    }
    setActiveMenuId(null);
  };

  const permanentDeleteCard = (id: string) => {
    setTrash(trash.filter((card) => card.id !== id));
    setActiveMenuId(null);
  };

  // Photos ajoutées : réduites (1280 px, JPEG) puis gardées sur le serveur ; la pellicule ne garde que leur adresse
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      Array.from(e.target.files).forEach((file) => {
        preparerPhoto(file).then((url) => {
          if (url) setCurrentImages((prev) => [...prev, { url }]);
        });
      });
      e.target.value = "";
    }
  };

  const removeImageFromPellicule = (index: number) => {
    setCurrentImages(currentImages.filter((_, i) => i !== index));
  };

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [draggedImageIndex, setDraggedImageIndex] = useState<number | null>(null);
  const [dragOverImageIndex, setDragOverImageIndex] = useState<number | null>(null);

  return (
    <>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*"
        multiple
        className="hidden"
      />

      {externalIsOpen === undefined && (
        <div className="flex flex-col items-center justify-center gap-6 w-full lg:w-auto">
          <button
            onClick={() => setIsOpen(true)}
            className="bg-[var(--color-SOREA-V1)] text-white font-bold px-8 py-4 rounded-2xl shadow-lg transition-all duration-300 hover:scale-105 hover:shadow-xl cursor-pointer"
          >
            Personnaliser mes projections
          </button>

          <div className="bg-white rounded-[20px] p-6 shadow-sm border border-purple-100 w-full max-w-[400px] flex flex-col gap-6">
            <div className="flex gap-6 border-b border-purple-100 pb-3 text-sm">
              <button
                type="button"
                data-sans-compte // onglet utilisable sans compte
                onClick={() => setPreviewTab("album")}
                className={`relative font-bold pb-2 -mb-[13px] cursor-pointer transition-colors ${
                  previewTab === "album"
                    ? "text-[var(--color-SOREA-V1)] border-b-2 border-[var(--color-SOREA-V1)]"
                    : "text-gray-400 hover:text-gray-600"
                }`}
              >
                Album
                {hasPurchaseNotif && (
                  <span className="absolute -top-1 -right-3 w-2.5 h-2.5 bg-[var(--color-SOREA-B1)] rounded-full animate-pulse pointer-events-none" />
                )}
              </button>
              <button
                type="button"
                data-sans-compte // onglet utilisable sans compte
                onClick={() => setPreviewTab("boutique")}
                className={`font-bold pb-2 -mb-[13px] cursor-pointer transition-colors ${
                  previewTab === "boutique"
                    ? "text-[var(--color-SOREA-V1)] border-b-2 border-[var(--color-SOREA-V1)]"
                    : "text-gray-400 hover:text-gray-600"
                }`}
              >
                Boutique
              </button>
              <button
                type="button"
                data-sans-compte // onglet utilisable sans compte
                onClick={() => setPreviewTab("corbeille")}
                className={`font-bold pb-2 -mb-[13px] cursor-pointer transition-colors ${
                  previewTab === "corbeille"
                    ? "text-[var(--color-SOREA-V1)] border-b-2 border-[var(--color-SOREA-V1)]"
                    : "text-gray-400 hover:text-gray-600"
                }`}
              >
                Corbeille
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {previewTab === "album" ? (
                <>
                  {pellicules.slice(0, 3).map((card) => (
                    <div
                      key={card.id}
                      onClick={() => setIsOpen(true)}
                      className="relative w-full h-40 flex flex-col items-center justify-start cursor-pointer hover:scale-105 transition-transform group"
                    >
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <span className="text-xs font-bold text-purple-950 text-center">
                          {card.title}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(card.id, e)}
                          className={`transition-opacity cursor-pointer ${
                            favoriteId === card.id
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100"
                          }`}
                        >
                          <img
                            src={
                              favoriteId === card.id
                                ? "/image_icone/FavoritesYes.svg"
                                : "/image_icone/FavoritesNo.svg"
                            }
                            alt="Favori"
                            className="w-4 h-4 object-contain"
                          />
                        </button>
                      </div>

                      {/* Illustration Pellicule.svg avec aperçu des images */}
                      <div className="relative w-full h-32 flex items-center justify-center">
                        {/* Support Pellicule en dessous (z-10) */}
                        <img
                          src="/image_Design-SOREA/Pellicule.svg"
                          alt="Pellicule"
                          className="absolute inset-0 w-full h-full object-contain z-10"
                        />
                        {/* Photo au-dessus (z-20) */}
                        <div className="relative z-20 w-[62%] aspect-square overflow-hidden flex items-center justify-center bg-black/10">
                          {card.images.length > 0 && (
                            <img
                              src={typeof card.images[0] === "string" ? card.images[0] : card.images[0].url}
                              alt={card.title}
                              className="w-full h-full object-contain"
                              style={
                                typeof card.images[0] !== "string" && card.images[0]?.transform
                                  ? {
                                      transform: `${cadrageCss(card.images[0].transform)}`,
                                    }
                                  : undefined
                              }
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  <button
                    onClick={() => setIsOpen(true)}
                    className="aspect-square bg-[var(--color-FondApaisant)] border-2 border-dashed border-purple-200 rounded-2xl flex items-center justify-center text-purple-300 hover:bg-purple-50 hover:border-[var(--color-SOREA-V1)] hover:text-[var(--color-SOREA-V1)] transition-colors cursor-pointer group"
                  >
                    <span className="text-4xl font-light group-hover:text-[var(--color-SOREA-V1)]">+</span>
                  </button>
                </>
              ) : previewTab === "boutique" ? (
                boutiqueCards.length === 0 ? (
                  <div className="col-span-2 py-6 text-center text-xs text-gray-400 italic">
                    Aucun thème dans la boutique pour le moment.
                  </div>
                ) : (
                  boutiqueCards.slice(0, 4).map((card) => (
                    <div
                      key={card.id}
                      onClick={() => ouvrirBoutique(card)}
                      className="relative w-full h-40 flex flex-col items-center justify-start cursor-pointer hover:scale-105 transition-transform group"
                    >
                      {/* Titre au-dessus de la pellicule avec Icône Favori au survol */}
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <span className="text-xs font-bold text-purple-950 text-center">
                          {card.title}
                        </span>
                        {estAchetee(card, [...pellicules, ...trash]) ? (
                          <BadgeAchete />
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => toggleFavorite(card.id, e)}
                            className={`transition-opacity cursor-pointer ${
                              isBoutiqueFavori(card.id)
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            <img
                              src={
                                isBoutiqueFavori(card.id)
                                  ? "/image_icone/FavoritesYes.svg"
                                  : "/image_icone/FavoritesNo.svg"
                              }
                              alt="Favori"
                              className="w-4 h-4 object-contain"
                            />
                          </button>
                        )}
                      </div>

                      {/* Illustration Pellicule.svg avec aperçu de la photo */}
                      <div className="relative w-full h-32 flex items-center justify-center">
                        {/* Support Pellicule en dessous (z-10) */}
                        <img
                          src="/image_Design-SOREA/Pellicule.svg"
                          alt="Pellicule"
                          className="absolute inset-0 w-full h-full object-contain z-10"
                        />
                        {/* Photo au-dessus (z-20) */}
                        <div className="relative z-20 w-[68%] aspect-square overflow-hidden flex items-center justify-center">
                          {card.images && card.images.length > 0 ? (
                            <img
                              src={typeof card.images[0] === "string" ? card.images[0] : card.images[0].url}
                              alt={card.title}
                              className="w-full h-full object-contain"
                              style={
                                typeof card.images[0] !== "string" && card.images[0]?.transform
                                  ? {
                                      transform: `${cadrageCss(card.images[0].transform)}`,
                                    }
                                  : undefined
                              }
                            />
                          ) : (
                            <div className="w-full h-full bg-purple-100/60 flex items-center justify-center text-[13px] text-purple-400 font-semibold">
                              Vide
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : trash.length === 0 ? (
                <p className="col-span-2 text-gray-400 text-xs py-4 italic text-center justify-center">
                  La corbeille est vide.
                </p>
              ) : (
                trash.slice(0, 4).map((card) => (
                  <div
                    key={card.id}
                    className="aspect-square rounded-2xl overflow-hidden shadow-sm border border-gray-100 bg-purple-50/50 flex flex-col items-center justify-center p-3 text-center opacity-75"
                  >
                    <span className="text-xs font-bold text-gray-700">{card.title}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODALE DE GESTION GLOBALE */}
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white w-full max-w-4xl shadow-2xl border border-purple-100 flex flex-col gap-6 relative max-h-[90vh] overflow-y-auto rounded-3xl">
            <div className="sticky top-0 bg-white z-30 flex flex-col gap-4 border-b border-purple-100 pt-8 px-8 pb-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-900">
                  Personnalise tes Pellicules de Visualisation
                </h2>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-900 cursor-pointer"
                >
                  <X size={24} />
                </button>
              </div>

              {stockagePlein && (
                <p role="alert" className="text-sm text-[var(--color-SOREA-Red)] bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
                  Il n&apos;y a plus de place dans ce navigateur : ta dernière modification n&apos;est pas enregistrée.
                  Supprime définitivement des pellicules de la Corbeille ou retire quelques photos, puis réessaie.
                </p>
              )}

              <div className="flex gap-6 text-sm z-10 relative">
                <button
                  type="button"
                  data-sans-compte // onglet utilisable sans compte
                  onClick={() => setActiveTab("album")}
                  className={`relative font-bold pb-1 cursor-pointer transition-colors ${
                    activeTab === "album"
                      ? "text-[var(--color-SOREA-V1)] border-b-2 border-[var(--color-SOREA-V1)]"
                      : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  Album
                  {hasPurchaseNotif && (
                    <span className="absolute -top-1 -right-3 w-2.5 h-2.5 bg-[var(--color-SOREA-B1)] rounded-full animate-pulse pointer-events-none" />
                  )}
                </button>
                <button
                  type="button"
                  data-sans-compte // onglet utilisable sans compte
                  onClick={() => setActiveTab("boutique")}
                  className={`font-bold pb-1 cursor-pointer transition-colors ${
                    activeTab === "boutique"
                      ? "text-[var(--color-SOREA-V1)] border-b-2 border-[var(--color-SOREA-V1)]"
                      : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  Boutique
                </button>
                <button
                  type="button"
                  data-sans-compte // onglet utilisable sans compte
                  onClick={() => setActiveTab("corbeille")}
                  className={`font-bold pb-1 cursor-pointer transition-colors ${
                    activeTab === "corbeille"
                      ? "text-[var(--color-SOREA-V1)] border-b-2 border-[var(--color-SOREA-V1)]"
                      : "text-gray-400 hover:text-gray-600"
                  }`}
                >
                  Corbeille
                </button>
              </div>
            </div>

            {/* FORMULAIRE D'AJOUT / ÉDITION DE PELLICULE */}
            {isAdding && (
              <div className="px-8 mt-2">
                <form
                  onSubmit={handleSave}
                  className="bg-purple-50/80 p-6 rounded-2xl border border-purple-200 flex flex-col gap-4"
                >
                  <h3 className="text-lg font-bold text-purple-950">
                    {editingId ? "Modifier la pellicule" : "Créer une nouvelle pellicule"}
                  </h3>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-bold text-gray-900">Titre de la pellicule</label>
                      <span className="text-xs text-gray-500 font-medium">
                        <span className={currentTitle.replace(/\s/g, "").length >= 20 ? "text-[var(--color-SOREA-Red)] font-bold" : ""}>
                          {currentTitle.replace(/\s/g, "").length}
                        </span>
                        /30
                      </span>
                    </div>
                    <input
                      type="text"
                      value={currentTitle}
                      onChange={(e) => {
                        if (e.target.value.replace(/\s/g, "").length <= 30) {
                          setCurrentTitle(e.target.value);
                        }
                      }}
                      placeholder="Titre de la pellicule (ex: Voyage de rêve, Projets 2026)..."
                      className="w-full bg-white border border-purple-200 rounded-xl px-4 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[var(--color-SOREA-V1)]"
                      autoFocus
                    />
                  </div>

                  {/* BOUTON D'INSERTION DIRECTE ET BOUTON AJUSTER */}
                  <div className={`flex items-center gap-3 ${isAdjustMode ? "z-40" : ""}`}>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 bg-white border border-purple-300 text-purple-900 font-semibold px-4 py-2.5 rounded-xl hover:bg-purple-100/50 transition-colors cursor-pointer text-sm"
                    >
                      <Plus size={18} />
                      Insérer une image
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsAdjustMode(!isAdjustMode);
                        setSelectedImageIndex(null);
                        setCropScale(1);
                      }}
                      className={`flex items-center gap-2 border font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer text-sm ${
                        isAdjustMode
                          ? "bg-[var(--color-SOREA-V1)] text-white border-[var(--color-SOREA-V1)]"
                          : "bg-white border-purple-300 text-purple-900 hover:bg-purple-100/50"
                      }`}
                    >
                      Ajuster
                    </button>
                  </div>

                 {/* APERÇU DES IMAGES AJOUTÉES À LA PELLICULE AVEC TRAIT VERTICAL D'INDICATEUR */}
{/* APERÇU DES IMAGES AJOUTÉES AVEC GESTION DU MODE AJUSTEMENT ET OVERLAY GRIS */}
{currentImages.length > 0 && (
  <div className="relative">
    {/* Fond gris à faible opacité recouvrant tout en mode ajustement sauf les images et le bouton */}
    {isAdjustMode && (
      <div className="absolute inset-[-12px] bg-gray-900/30 backdrop-blur-[1px] z-30 rounded-2xl pointer-events-none transition-all" />
    )}

    <div className={`flex gap-3 overflow-x-auto py-2 relative ${isAdjustMode ? "z-40" : ""}`}>
      {currentImages.map((img, idx) => (
        <div
          key={idx}
          draggable={!isAdjustMode}
          onClick={() => {
            if (isAdjustMode) {
              // Reprend le zoom et la position déjà validés pour cette image (sinon : image entière, centrée)
              const reglage = typeof img === "string" ? undefined : img.transform;
              setSelectedImageIndex(idx);
              setCropScale(reglage?.scale ?? 1);
              setCropPos(decalageRelatif(reglage));
              setReglageOuvert({ scale: reglage?.scale ?? 1, ...decalageRelatif(reglage) });
            }
          }}
          onDragStart={() => setDraggedImageIndex(idx)}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverImageIndex(idx);
          }}
          onDrop={() => {
            if (draggedImageIndex === null || draggedImageIndex === idx) return;
            const updatedImages = [...currentImages];
            const [movedImage] = updatedImages.splice(draggedImageIndex, 1);
            updatedImages.splice(idx, 0, movedImage);
            setCurrentImages(updatedImages);
            setDraggedImageIndex(null);
            setDragOverImageIndex(null);
          }}
          onDragEnd={() => {
            setDraggedImageIndex(null);
            setDragOverImageIndex(null);
          }}
          className={`relative flex items-center shrink-0 ${isAdjustMode ? "cursor-pointer ring-2 ring-[var(--color-SOREA-V1)] rounded-xl" : ""}`}
        >
          {/* Trait vertical indicateur au survol de glissement */}
          {!isAdjustMode && dragOverImageIndex === idx && (
            <div className="w-1 h-20 bg-[var(--color-SOREA-V1)] rounded-full mr-2 transition-all animate-pulse" />
          )}

          <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-purple-200 cursor-grab active:cursor-grabbing group bg-purple-50/50 flex items-center justify-center bg-black/10">
            <img
              src={typeof img === "string" ? img : img.url}
              alt="Aperçu"
              className="w-full h-full object-contain pointer-events-none"
              style={
                typeof img !== "string" && img.transform
                  ? {
                      transform: `${cadrageCss(img.transform)}`,
                    }
                  : undefined
              }
            />
            {!isAdjustMode && (
              <button
                type="button"
                onClick={() => removeImageFromPellicule(idx)}
                className="absolute top-1 right-1 bg-black/60 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[var(--color-SOREA-Red)] cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  </div>
)}
{/*système de rognage */}

{/* MODAL FULLSCREEN DE ROGNAGE & AJUSTEMENT (COPIE DU SYSTÈME DE PAGE.TSX) */}
      {selectedImageIndex !== null && currentImages[selectedImageIndex] && (
        <div className="fixed inset-0 z-[200000] bg-[var(--text-Ecriture)] backdrop-blur-md flex items-center justify-center animate-fade-in select-none">
          
          {/* Titre en haut à gauche */}
          <h3 className="absolute top-[3vh] left-[3vw] text-white text-lg font-medium tracking-wide z-[100000]">
            Zoom et maintien pour ajuster
          </h3>

          {/* Bouton Croix pour fermer en haut à droite */}
          <button
            type="button"
            onClick={demanderFermeture}
            className="absolute top-[3vh] right-[3vw] text-white hover:text-purple-300 p-[1.2vh] rounded-full bg-black/20 hover:bg-black/40 transition-all cursor-pointer z-[100000] flex items-center justify-center"
            title="Quitter (Échap)"
          >
            <X className="w-[4vh] h-[4vh]" />
          </button>
          {confirmerSortie && (
            <ConfirmerSortieAjustement onRester={() => setConfirmerSortie(false)} onQuitter={fermerAjustement} />
          )}

          <div className="flex items-center justify-center w-full h-full px-6 gap-8">
            
            {/* Curseur de zoom vertical à gauche de la pellicule avec le bouton Valider */}
            <div className="bg-white/10 backdrop-blur-md border border-white/20 p-5 rounded-2xl flex flex-col items-center gap-4 shadow-2xl z-[100000]">
              <span className="text-xs font-semibold text-white tracking-wider whitespace-nowrap">
                Zoom
              </span>
              <input
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={cropScale}
                onChange={(e) => setCropScale(parseFloat(e.target.value))}
                className="h-44 w-2 accent-[var(--color-SOREA-V1)] cursor-pointer bg-white/20 rounded-lg appearance-none my-2"
                style={{ writingMode: "vertical-lr", direction: "rtl" }}
              />
              <span className="text-xs font-bold text-purple-300">
                {cropScale.toFixed(2)}x
              </span>

              <button
                type="button"
                onClick={() => {
                  if (selectedImageIndex !== null) {
                    const updated = [...currentImages];
                    const currentImgObj = updated[selectedImageIndex];
                    const urlStr = typeof currentImgObj === "string" ? currentImgObj : currentImgObj.url;
                    
                    updated[selectedImageIndex] = {
                      url: urlStr,
                      transform: { scale: cropScale, x: cropPos.x, y: cropPos.y, relatif: true },
                    };
                    setCurrentImages(updated);
                  }
                  setSelectedImageIndex(null);
                  setCropScale(1);
                  setCropPos({ x: 0, y: 0 });
                }}
                className="bg-[var(--color-SOREA-V1)] text-white font-bold px-6 py-2.5 rounded-xl shadow-lg hover:bg-[#7535e6] transition-all cursor-pointer text-xs w-full mt-2"
              >
                Valider
              </button>
            </div>

            {/* Conteneur Géant de la Pellicule (identique à page.tsx) */}
            <div className="w-[115vw] h-[105vh] max-w-[125vh] max-h-[110vw] overflow-hidden relative drop-shadow-2xl flex items-center justify-center">  
              <div className="w-full h-full relative flex items-center justify-center z-20">
                {/* Fond de la pellicule SVG */}
                <img
                  src="/image_Design-SOREA/Pellicule.svg"
                  alt="Cadre Pellicule Plein Écran"
                  className="absolute inset-0 w-full h-full object-contain z-10 pointer-events-none"
                />

                {/* Carré de l'image interne avec les dimensions et règles exactes (62 % de large, carré) et bordure en pointillés */}
                    <div className="relative z-20 w-[62%] aspect-square border-2 border-dashed border-white/80 overflow-hidden flex items-center justify-center bg-black/20">
                      <img
                        src={typeof currentImages[selectedImageIndex] === "string" ? (currentImages[selectedImageIndex] as string) : (currentImages[selectedImageIndex] as VisualisationImage).url}
                        alt="Ajustement"
                        draggable={false}
                        onMouseDown={(e) => {
                          setIsDraggingImage(true);
                          const largeur = e.currentTarget.offsetWidth || 1;
                          const hauteur = e.currentTarget.offsetHeight || 1;
                          setDragStartPos({ x: e.clientX - cropPos.x * largeur, y: e.clientY - cropPos.y * hauteur, largeur, hauteur });
                        }}
                        onMouseMove={(e) => {
                          if (!isDraggingImage) return;
                          setCropPos({
                            x: (e.clientX - dragStartPos.x) / dragStartPos.largeur,
                            y: (e.clientY - dragStartPos.y) / dragStartPos.hauteur,
                          });
                        }}
                        onMouseUp={() => setIsDraggingImage(false)}
                        onMouseLeave={() => setIsDraggingImage(false)}
                        className="w-full h-full object-contain transition-transform select-none cursor-grab active:cursor-grabbing"
                        style={{
                          transform: `translate(${cropPos.x * 100}%, ${cropPos.y * 100}%) scale(${cropScale})`,
                        }}
                      />
                    </div>
              </div>
            </div>

          </div>

        </div>
      )}

                  <div className="flex justify-end gap-3 mt-2">

                    <button
                      type="button"
                      onClick={() => setIsAdding(false)}
                      className="px-5 py-2 rounded-xl text-gray-600 hover:bg-gray-200 font-semibold transition-colors"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="bg-[var(--color-SOREA-V1)] text-white px-6 py-2 rounded-xl font-bold shadow-md hover:bg-[#7535e6] transition-colors"
                    >
                      {editingId ? "Mettre à jour" : "Ajouter"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* GRILLE DES PELLICULES */}
{/* GRILLE DES PELLICULES */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-8 pt-4 w-full">              {activeTab === "album" ? (
                <>
                  {pellicules.map((card, index) => (
                    <div
                      key={card.id}
                      draggable
                      onDragStart={() => setDraggedIndex(index)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverIndex(index);
                      }}
                      onDrop={() => {
                        if (draggedIndex === null || draggedIndex === index) return;
                        const updated = [...pellicules];
                        const [movedItem] = updated.splice(draggedIndex, 1);
                        updated.splice(index, 0, movedItem);
                        setPellicules(updated);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      className={`relative transition-all ${
                        dragOverIndex === index ? "border-l-4 border-[var(--color-SOREA-V1)] pl-1" : ""
                      }`}
                    >
                      {/* PELLICULE DE VISUALISATION (Directement comme carte) */}
                      <div
                        onClick={() =>
                          setActiveMenuId(activeMenuId === card.id ? null : card.id)
                        }
                        className="relative w-48 h-56 flex flex-col items-center justify-start cursor-pointer hover:scale-105 transition-transform group"
                      >
                        {/* Titre au-dessus de la pellicule avec Icône Favori au survol */}
                        <div className="flex items-center justify-center gap-1.5 mb-2 z-10">
                          <span className="text-sm font-bold text-purple-950 text-center">
                            {card.title}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => toggleFavorite(card.id, e)}
                            className={`transition-opacity cursor-pointer ${
                              favoriteId === card.id
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            <img
                              src={
                                favoriteId === card.id
                                  ? "/image_icone/FavoritesYes.svg"
                                  : "/image_icone/FavoritesNo.svg"
                              }
                              alt="Favori"
                              className="w-5 h-5 object-contain"
                            />
                          </button>
                        </div>

                        {/* Conteneur de la Pellicule SVG */}
                        <div className="relative w-full h-44 flex items-center justify-center">
                          {/* 1. L'image de la pellicule SVG en fond (z-10) */}
                          <img
                            src="/image_Design-SOREA/Pellicule.svg"
                            alt="Pellicule support"
                            className="absolute inset-0 w-full h-full object-contain z-10 drop-shadow-md"
                          />

                          {/* 2. L'image miniature affichée PAR-DESSUS la pellicule avec prise en compte du scale d'ajustement (z-20) */}
                          <div className="relative z-20 w-[62%] aspect-square overflow-hidden flex items-center justify-center bg-black/10">
                            {card.images.length > 0 ? (
                              <img
                                src={typeof card.images[0] === "string" ? card.images[0] : card.images[0].url}
                                alt={card.title}
                                className="w-full h-full object-contain"
                                style={
                                  typeof card.images[0] !== "string" && card.images[0]?.transform
                                    ? {
                                        transform: `${cadrageCss(card.images[0].transform)}`,
                                      }
                                    : undefined
                                }
                              />
                            ) : (
                              <div className="w-full h-full bg-purple-100/60 flex items-center justify-center text-[13px] text-purple-400 font-semibold">
                                Vide
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* MENU CONTEXTUEL (Projection, Modifier, Supprimer) */}
                      {activeMenuId === card.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute top-2 right-2 bg-white rounded-xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 z-20 w-44 animate-scale-up"
                        >
                         <button
                            type="button"
                            onClick={() => selectForProjection(card)}
                            className="flex items-center gap-2 text-xs font-semibold text-[var(--color-SOREA-V1)] hover:bg-purple-50 p-2 rounded-lg transition-colors text-left cursor-pointer w-full"
                          >
                            🖼️ Me projeter
                          </button>
                          <button
                            onClick={() => startEdit(card)}
                            className="flex items-center gap-2 text-xs font-semibold text-gray-700 hover:text-[var(--color-SOREA-V1)] hover:bg-purple-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                          >
                            <Edit2 size={14} /> Modifier
                          </button>
                          <button
                            onClick={() => deleteCard(card.id)}
                            className="flex items-center gap-2 text-xs font-semibold text-[var(--color-SOREA-Red)] hover:bg-red-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                          >
                            <Trash2 size={14} /> Supprimer
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  <button
                    onClick={() => {
                      if (albumPlein) {
                        setMessageAchat(MESSAGE_ALBUM_PLEIN);
                        return;
                      }
                      setIsAdding(true);
                      setEditingId(null);
                      setCurrentTitle("");
                      setCurrentImages([]);
                    }}
                    className="w-48 h-48 rounded-2xl border-2 border-dashed border-purple-300 bg-[var(--color-FondApaisant)] hover:bg-purple-50 transition-colors flex flex-col items-center justify-center text-purple-400 gap-2 cursor-pointer shadow-sm"
                  >
                    <Plus size={32} />
                    <span className="text-xs font-bold">Ajouter</span>
                  </button>
                </>
              ) : activeTab === "boutique" ? (
                boutiqueCards.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-gray-500 text-sm italic">
                    La boutique des visualisations sera bientôt disponible.
                  </div>
                ) : (
                  boutiqueCards.map((card: any) => (
                    <div
                      key={card.id}
                      onClick={() => ouvrirBoutique(card)}
                      className="relative w-48 h-56 flex flex-col items-center justify-start cursor-pointer hover:scale-105 transition-transform group mx-auto"
                    >
                      {/* Titre au-dessus de la pellicule avec Icône Favori au survol */}
                      <div className="flex items-center justify-center gap-1.5 mb-2 z-10">
                        <span className="text-sm font-bold text-purple-950 text-center">
                          {card.title}
                        </span>
                        {estAchetee(card, [...pellicules, ...trash]) ? (
                          <BadgeAchete grand />
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => toggleFavorite(card.id, e)}
                            className={`transition-opacity cursor-pointer ${
                              isBoutiqueFavori(card.id)
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            <img
                              src={
                                isBoutiqueFavori(card.id)
                                  ? "/image_icone/FavoritesYes.svg"
                                  : "/image_icone/FavoritesNo.svg"
                              }
                              alt="Favori"
                              className="w-5 h-5 object-contain"
                            />
                          </button>
                        )}
                      </div>

                      {/* Conteneur de la Pellicule SVG */}
                      <div className="relative w-full h-44 flex items-center justify-center">
                        <img
                          src="/image_Design-SOREA/Pellicule.svg"
                          alt="Pellicule support"
                          className="absolute inset-0 w-full h-full object-contain z-10 drop-shadow-md"
                        />
                        <div className="relative z-20 w-[62%] aspect-square overflow-hidden flex items-center justify-center">
                          {card.images && card.images.length > 0 ? (
                            <img
                              src={typeof card.images[0] === "string" ? card.images[0] : card.images[0].url}
                              alt={card.title}
                              className="w-full h-full object-contain"
                              style={
                                typeof card.images[0] !== "string" && card.images[0]?.transform
                                  ? {
                                      transform: `${cadrageCss(card.images[0].transform)}`,
                                    }
                                  : undefined
                              }
                            />
                          ) : (
                            <div className="w-full h-full bg-purple-100/60 flex items-center justify-center text-[13px] text-purple-400 font-semibold">
                              Vide
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Prix en bas à droite */}
                      <div className="w-full flex justify-end mt-1 px-2">
                        <span className="text-xs font-semibold" style={{ color: "var(--color-Gris1-SOREA)" }}>
                          {card.price ? card.price.toFixed(2) : "0.95"}€
                        </span>
                      </div>
                    </div>
                  ))
                )
              ) : trash.length === 0 ? (
                <p className="col-span-full py-12 text-center txt-gray-500 text-sm italic">
                  La corbeille est vide.
                </p>
              ) : (
                trash.map((card) => (
                  <div key={card.id} className="relative">
                    <div
                      onClick={() =>
                        setActiveMenuId(activeMenuId === card.id ? null : card.id)
                      }
                      className="w-48 h-48 rounded-2xl bg-gray-50 border border-gray-200 p-4 flex flex-col items-center justify-center text-center text-sm font-medium text-gray-600 shadow-sm cursor-pointer hover:bg-gray-100 transition-all relative"
                    >
                      <span>{card.title}</span>
                    </div>

                    {activeMenuId === card.id && (
                      <div className="absolute top-2 right-2 bg-white rounded-xl shadow-xl border border-gray-200 p-2 flex flex-col gap-1 z-20 w-40 animate-scale-up">
                        <button
                          onClick={() => restoreCard(card.id)}
                          className="flex items-center gap-2 text-xs font-semibold text-purple-700 hover:bg-purple-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                        >
                          Restaurer
                        </button>
                        <button
                          onClick={() => permanentDeleteCard(card.id)}
                          className="flex items-center gap-2 text-xs font-semibold text-[var(--color-SOREA-Red)] hover:bg-red-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                        >
                          <Trash2 size={14} /> Supprimer définitivement
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODALE DE PAIEMENT DE LA BOUTIQUE VISUALISATION */}
      <MessageSorea message={messageAchat} onFermer={() => setMessageAchat(null)} />

      {selectedBoutiqueCard && (
        <VisualisationPayment
          isOpen={!!selectedBoutiqueCard}
          onClose={() => setSelectedBoutiqueCard(null)}
          data={{
            id: selectedBoutiqueCard.id,
            title: selectedBoutiqueCard.title,
            imagesCount: selectedBoutiqueCard.imagesCount ?? (selectedBoutiqueCard.images ? selectedBoutiqueCard.images.length : 3),
            description: selectedBoutiqueCard.description || "Une parenthèse en images pour conserver les instants qui te font du bien et célébrer ton équilibre au quotidien.",
            price: selectedBoutiqueCard.price || 0.95,
            // Favori uniquement si l'id ne se confond pas avec celui d'une pellicule de l'album (ex : "1", "2")
            isFavorite: isBoutiqueFavori(selectedBoutiqueCard.id),
            images: (selectedBoutiqueCard.images || []).slice(0, 3),
            imageUrl: (() => {
              const candidate = selectedBoutiqueCard.imageUrl || (selectedBoutiqueCard.images?.[0] ? (typeof selectedBoutiqueCard.images[0] === 'string' ? selectedBoutiqueCard.images[0] : selectedBoutiqueCard.images[0].url) : "");
              // Une image Base64 (data:...) est trop lourde pour une API de paiement : on utilise l'image par défaut
              return candidate && !String(candidate).startsWith("data:") ? candidate : "/image_Design-SOREA/PelliculeTest.svg";
            })(),
          }}
        />
      )}
    </>
  );
}