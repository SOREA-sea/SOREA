"use client";

import React, { useState } from "react";
import { X, Plus, Edit2, Trash2 } from "lucide-react";
import AffirmationPayment from "@/components/AffirmationPayment";
import { getBoutiqueAffirmationsAction } from "@/app/dashboard/admin/products/actions";
import BadgeAchete, { estAchetee } from "@/components/BadgeAchete";
import MessageSorea, { type Message } from "@/components/MessageSorea";
import { CLE_FAVORI_AFFIRMATIONS, favoriValide } from "@/lib/favoriUnique";
import { EVENEMENT_SYNC_GALERIES, signalerChoix, synchroniserGaleries } from "@/lib/galeriesServeur";

export interface AffirmationCard {
  id: string;
  title: string;
  text: string;
  price?: number;
}

// Affirmations de départ de la galerie (avant toute modification de l'utilisatrice).
// Aussi lues par la fenêtre « Mes affirmations » du calendrier (MesAffirmations.tsx).
export const AFFIRMATIONS_PAR_DEFAUT: AffirmationCard[] = [
  {
    id: "1",
    title: "Mon Bien-être",
    text: "✓ Je m’accepte telle que je suis et j’ai de la valeur.\n✓ Mon esprit est calme et apaisé.\n✓ Je prends soin de mon corps et de mon état d’esprit.\n✓ Je m’entoure des bonnes personnes et je mérite d’être bien entourée.\n✓ Je reconnais les efforts que je fais, même lorsqu’ils sont invisibles.\n✓ J’accueille mon chemin parcouru avec fierté.\n✓ Je vis pleinement chaque moment de ma vie.\n✓ Je ne compare mon parcours qu’à mon propre chemin.\n✓ Je crois en moi et en mon potentiel.\n✓ Je cultive la sérénité au quotidien.\n✓ Je surmonte mes défis et je grandis à travers eux.\n✓ Je mérite d’être heureuse et épanouie dans ma vie, et je le suis."
  },
  {
    id: "2",
    title: "Projet & Objectifs",
    text: "✓ Je fixe mes objectifs avec clarté et j’ai la capacité de les atteindre.\n✓ Je crois en la réussite de mes projets et en ma capacité à les concrétiser.\n✓ J’ai la discipline nécessaire pour réaliser mes ambitions.\n✓ J’avance vers ce qui me tient à cœur.\n✓ Mes projets se développent de manière fluide et harmonieuse.\n✓ Je surmonte les obstacles avec confiance et persévérance.\n✓ J’attire les bonnes ressources et les bonnes personnes pour faire grandir mes projets.\n✓ Je reste concentrée et déterminée face à mes priorités.\n✓ Je suis capable de dépasser mes doutes et de passer à l’action.\n✓ Je transforme mes idées en actions.\n✓ Je suis fière du chemin parcouru et de ce que je construis chaque jour.\n✓ Je lâche prise et j’avance sereinement.\n✓ Je mérite d’atteindre tous les objectifs que je me fixe."
  }
];

interface AffirmationGalleryProps {
  externalIsOpen?: boolean;
  setExternalIsOpen?: (open: boolean) => void;
}

// Étoile cliquée dans la galerie (le Miroir l'écoute pour passer en mode Favoris)
export const EVENEMENT_FAVORI_CHOISI = "sorea_affirmation_favori_choisi";

export default function AffirmationGallery({ 
  externalIsOpen, 
  setExternalIsOpen 
}: AffirmationGalleryProps) {
  const [affirmations, setAffirmations] = React.useState<AffirmationCard[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_affirmations");
      if (saved) return JSON.parse(saved);
    }
    return AFFIRMATIONS_PAR_DEFAUT;
  });

  const [trash, setTrash] = React.useState<AffirmationCard[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_affirmations_trash");
      if (saved) return JSON.parse(saved);
    }
    return [];
  });

  const [favoriteId, setFavoriteId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_affirmations_favorites");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed[0]) return parsed[0];
        if (parsed) return parsed;
      }
      // S'il n'y a pas de favori sauvegardé, on regarde dans la galerie ou dans la boutique
      const savedAff = JSON.parse(localStorage.getItem("sorea_affirmations") || "[]");
      const savedBout = JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]");
      if (savedAff.length > 0) return savedAff[0].id;
      if (savedBout.length > 0) return savedBout[0].id;
    }
    return null;
  });

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    // Carte déjà favorite : elle le reste (il y a toujours un favori). Sinon elle remplace l'ancien favori, écrit
    // tout de suite dans le navigateur (le Miroir le relit dès l'événement ci-dessous)
    if (favoriteId !== id) {
      localStorage.setItem(CLE_FAVORI_AFFIRMATIONS, JSON.stringify([id]));
      setFavoriteId(id);
      // Noté « à envoyer » tout de suite : la relecture de la base (ouverture de la galerie, arrivée sur le Miroir)
      // ne le remplace pas par l'ancien favori
      signalerChoix("miroir");
    }
    // Le dernier choix l'emporte : une demande « M'affirmer » pas encore appliquée (Miroir ouvert sur Galerie) est
    // annulée, le Miroir s'ouvrira sur Favoris
    localStorage.removeItem("sorea_active_mode");
    // Le Miroir (galerie ouverte par son bouton « Galerie ») passe en mode Favoris : le favori choisi est celui joué
    // au prochain Play, même si c'était déjà le favori
    window.dispatchEvent(new Event(EVENEMENT_FAVORI_CHOISI));
  };

  // Une carte de la boutique n'est favorite que si son id ne se confond pas avec celui d'une carte de la galerie
  // Carte de la Boutique déjà achetée : pas de second paiement, un message dit où la retrouver
  const [messageAchat, setMessageAchat] = useState<Message | null>(null);
  const ouvrirBoutique = (card: { id: string; title?: string }) => {
    if (estAchetee(card, [...affirmations, ...trash])) {
      const enCorbeille = estAchetee(card, trash) && !estAchetee(card, affirmations);
      setMessageAchat({
        titre: "Déjà achetée",
        texte: enCorbeille
          ? `Tu as déjà « ${card.title} » : elle est dans ta Corbeille, restaure-la pour la retrouver.`
          : `Tu as déjà « ${card.title} » : elle est dans ta galerie (onglet Galerie).`,
      });
      return;
    }
    setSelectedBoutiqueCard(card);
    setIsOpen(false);
  };

  const isBoutiqueFavori = (id: string) =>
    favoriteId === id && !affirmations.some((a) => a.id === id);

  const [boutiqueCards, setBoutiqueCards] = React.useState<AffirmationCard[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sorea_affirmations_boutique");
      if (saved) return JSON.parse(saved);
    }
    return [];
  });

  React.useEffect(() => {
    localStorage.setItem("sorea_affirmations", JSON.stringify(affirmations));
    localStorage.setItem("sorea_affirmations_trash", JSON.stringify(trash));
    localStorage.setItem("sorea_affirmations_boutique", JSON.stringify(boutiqueCards));

    // Toujours un favori tant qu'il y a des cartes (galerie ou boutique) : favori supprimé ou galerie vide puis
    // remplie, la première carte devient favorite
    const valide = favoriValide(CLE_FAVORI_AFFIRMATIONS, [...affirmations, ...boutiqueCards]);
    if (valide !== favoriteId) setFavoriteId(valide);
  }, [affirmations, trash, boutiqueCards, favoriteId]);

  React.useEffect(() => {
    const handleStorageChange = () => {
      const savedAff = localStorage.getItem("sorea_affirmations");
      if (savedAff) setAffirmations(JSON.parse(savedAff));
      // La Boutique vient de la base (GameProduct) : la même pour tous les comptes
      getBoutiqueAffirmationsAction().then((result) => {
        if (result.success) setBoutiqueCards(result.products);
      });
    };

    // Chargement initial au montage ou à l'ouverture de la modale ; la galerie du compte est relue en base
    handleStorageChange();
    void synchroniserGaleries();

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("affirmationSentToBoutique", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("affirmationSentToBoutique", handleStorageChange);
    };
  }, [externalIsOpen]);

  // Galerie relue en base (navigateur vidé, autre appareil, autre compte) : cartes, Corbeille et favori
  React.useEffect(() => {
    const relire = () => {
      const lire = <T,>(cle: string, defaut: T): T => {
        try {
          const v = localStorage.getItem(cle);
          return v ? (JSON.parse(v) as T) : defaut;
        } catch {
          return defaut;
        }
      };
      setAffirmations(lire<AffirmationCard[]>("sorea_affirmations", AFFIRMATIONS_PAR_DEFAUT));
      setTrash(lire<AffirmationCard[]>("sorea_affirmations_trash", []));
      const fav = lire<unknown>(CLE_FAVORI_AFFIRMATIONS, null);
      setFavoriteId(Array.isArray(fav) ? (fav[0] ?? null) : typeof fav === "string" ? fav : null);
    };
    window.addEventListener(EVENEMENT_SYNC_GALERIES, relire);
    return () => window.removeEventListener(EVENEMENT_SYNC_GALERIES, relire);
  }, []);

  const [hasPurchaseNotif, setHasPurchaseNotif] = useState(false);

  React.useEffect(() => {
    const checkPurchaseNotif = () => {
      setHasPurchaseNotif(localStorage.getItem("sorea_affirmation_purchase_notification") === "true");
    };
    checkPurchaseNotif();
    window.addEventListener("sorea_purchase_notification_update", checkPurchaseNotif);
    window.addEventListener("storage", checkPurchaseNotif);
    return () => {
      window.removeEventListener("sorea_purchase_notification_update", checkPurchaseNotif);
      window.removeEventListener("storage", checkPurchaseNotif);
    };
  }, []);

  // Éteint le badge (ici et sur le bouton Galerie de la page)

  const [internalIsOpen, setInternalIsOpen] = useState(false);

  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;


  // Badge d'achat : il s'éteint tout seul après 5 secondes de galerie ouverte en tout. Fermer puis rouvrir la galerie
  // reprend le décompte là où il en était (temps déjà vu gardé dans le navigateur) ; un clic sur l'onglet ne l'éteint
  // pas plus tôt.
  React.useEffect(() => {
    if (!isOpen || !hasPurchaseNotif) return;
    const cleVu = "sorea_affirmation_purchase_notification_vu";
    const deja = Number(localStorage.getItem(cleVu)) || 0;
    const debut = Date.now();
    const fin = setTimeout(() => {
      localStorage.removeItem("sorea_affirmation_purchase_notification");
      localStorage.removeItem(cleVu);
      setHasPurchaseNotif(false);
      window.dispatchEvent(new Event("sorea_purchase_notification_update"));
    }, Math.max(0, 5000 - deja));
    return () => {
      clearTimeout(fin);
      // Galerie fermée avant la fin : le temps vu est gardé ; badge déjà éteint : plus rien à garder
      if (localStorage.getItem("sorea_affirmation_purchase_notification") === "true") localStorage.setItem(cleVu, String(deja + Date.now() - debut));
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

  const [previewTab, setPreviewTab] = useState<"galerie" | "boutique" | "corbeille">("galerie");
  const [activeTab, setActiveTab] = useState<"galerie" | "boutique" | "corbeille">("galerie");
  
  const [selectedBoutiqueCard, setSelectedBoutiqueCard] = useState<any | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [currentTitle, setCurrentTitle] = useState("");
  const [currentText, setCurrentText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // Ferme le menu contextuel si on clique en dehors
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // On ferme uniquement si le clic n'est pas à l'intérieur d'un menu ou d'une carte active
      setActiveMenuId(null);
    };
    if (activeMenuId !== null) {
      document.addEventListener("click", handleClickOutside);
    }
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [activeMenuId]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTitle.trim() || !currentText.trim()) return;
    if (currentTitle.replace(/\s/g, "").length > 30) return;

    if (editingId) {
      setAffirmations(affirmations.map(item => item.id === editingId ? { ...item, title: currentTitle, text: currentText } : item));
      setEditingId(null);
    } else {
      setAffirmations([...affirmations, { id: Date.now().toString(), title: currentTitle, text: currentText }]);
    }

    setCurrentTitle("");
    setCurrentText("");
    setIsAdding(false);
  };

  const startEdit = (card: AffirmationCard) => {
    setEditingId(card.id);
    setCurrentTitle(card.title || "");
    setCurrentText(card.text);
    setIsAdding(true);
    setActiveMenuId(null);
  };

  const selectForMirror = (card: AffirmationCard) => {
    // 1. Sauvegarde la carte sélectionnée et active le mode personnalisées
    localStorage.setItem("sorea_active_custom_affirmation", JSON.stringify(card));
    localStorage.setItem("sorea_active_mode", "custom");
    localStorage.setItem("sorea_custom_index", "0"); // Réinitialise l'index au début de la liste
    // 2. Notifie l'application en cas d'utilisation sur la même page
    window.dispatchEvent(new Event("customAffirmationChanged"));
    setActiveMenuId(null);
    if (setExternalIsOpen) setExternalIsOpen(false);

    // 3. Redirige automatiquement vers la page du miroir
    window.location.href = "/mirror/miroir"; // Ajuste le chemin si ta route exacte est "/mirror/miroir"
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      
      const newValue = currentText.substring(0, start) + "\n✓ " + currentText.substring(end);
      setCurrentText(newValue);

      setTimeout(() => {
        target.selectionStart = target.selectionEnd = start + 3;
        target.scrollTop = target.scrollHeight; // Fait défiler le texte jusqu'en bas
      }, 0);
    }
  };

  const deleteCard = (id: string) => {
    const cardToDelete = affirmations.find(card => card.id === id);
    if (cardToDelete) {
      setTrash([...trash, cardToDelete]);
      setAffirmations(affirmations.filter(card => card.id !== id));
    }
    setActiveMenuId(null);
  };

  const restoreCard = (id: string) => {
    const cardToRestore = trash.find(card => card.id === id);
    if (cardToRestore) {
      setAffirmations([...affirmations, cardToRestore]);
      setTrash(trash.filter(card => card.id !== id));
    }
    setActiveMenuId(null);
  };

  const permanentDeleteCard = (id: string) => {
    setTrash(trash.filter(card => card.id !== id));
    setActiveMenuId(null);
  };

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  return (
    <>
      {externalIsOpen === undefined && (
        <div className="flex flex-col items-center justify-center gap-6 w-full lg:w-auto">
          <button 
            onClick={() => setIsOpen(true)}
            className="bg-[#7F4DC5] text-white font-bold px-8 py-4 rounded-2xl shadow-lg transition-all duration-300 hover:scale-105 hover:shadow-xl cursor-pointer"
          >
            Personnaliser mes affirmations
          </button>

          <div className="bg-white rounded-[20px] p-6 shadow-sm border border-purple-100 w-full max-w-[400px] flex flex-col gap-6">
            <div className="flex gap-6 border-b border-purple-100 pb-3 text-sm">
              <button 
                type="button"
                data-sans-compte // onglet utilisable sans compte
                onClick={() => setPreviewTab("galerie")}
                className={`relative font-bold pb-2 -mb-[13px] cursor-pointer transition-colors ${previewTab === "galerie" ? "text-[#8B47FF] border-b-2 border-[#8B47FF]" : "text-gray-400 hover:text-gray-600"}`}
              >
                Galerie
                {hasPurchaseNotif && (
                  <span className="absolute -top-1 -right-3 w-2.5 h-2.5 bg-[#00CEC9] rounded-full animate-pulse pointer-events-none" />
                )}
              </button>
              {/* POINT DE REPÈRE 2 : Ajout de l'onglet Boutique dans l'aperçu */}
              <button 
                type="button"
                data-sans-compte // onglet utilisable sans compte
                onClick={() => setPreviewTab("boutique")}
                className={`font-bold pb-2 -mb-[13px] cursor-pointer transition-colors ${previewTab === "boutique" ? "text-[#8B47FF] border-b-2 border-[#8B47FF]" : "text-gray-400 hover:text-gray-600"}`}
              >
                Boutique
              </button>
              <button 
                type="button"
                data-sans-compte // onglet utilisable sans compte
                onClick={() => setPreviewTab("corbeille")}
                className={`font-bold pb-2 -mb-[13px] cursor-pointer transition-colors ${previewTab === "corbeille" ? "text-[#8B47FF] border-b-2 border-[#8B47FF]" : "text-gray-400 hover:text-gray-600"}`}
              >
                Corbeille
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {previewTab === "galerie" ? (
                <>
                  {affirmations.slice(0, 3).map((card) => {
                    return (
                      <div 
                        key={card.id} 
                        className="aspect-square rounded-2xl overflow-hidden shadow-sm border border-purple-100 bg-purple-50 flex flex-col items-center justify-center p-3 text-center relative group"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="text-xs font-bold text-purple-900">{card.title}</span>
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
                      </div>
                    );
                  })}

                  <button 
                    onClick={() => setIsOpen(true)}
                    className="aspect-square bg-[#FAF5FF] border-2 border-dashed border-purple-200 rounded-2xl flex items-center justify-center text-purple-300 hover:bg-purple-50 hover:border-[#7F4DC5] hover:text-[#7F4DC5] transition-colors cursor-pointer group"
                  >
                    <span className="text-4xl font-light group-hover:text-[#7F4DC5]">+</span>
                  </button>
                </>
              ) : previewTab === "boutique" ? (
                boutiqueCards.length === 0 ? (
                  <div className="col-span-2 py-6 text-center text-xs text-gray-400 italic">
                    Aucun article dans la boutique.
                  </div>
                ) : (
                  boutiqueCards.slice(0, 4).map((card) => (
                    <div 
                      key={card.id} 
                      onClick={() => ouvrirBoutique(card)}
                      className="aspect-square rounded-2xl bg-purple-50 border border-purple-200 p-4 flex flex-col items-center justify-between text-center shadow-sm relative group cursor-pointer hover:scale-105 transition-transform"
                    >
                      <div className="w-full"></div>
                      <div className="flex flex-col items-center justify-center gap-1 w-full">
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="text-xs font-bold text-purple-950">{card.title}</span>
                          {estAchetee(card, [...affirmations, ...trash]) ? (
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
                        <span className="text-[10px] font-medium text-purple-800 italic line-clamp-3 whitespace-pre-line text-left w-full px-1">
                          &quot;{card.text}&quot;
                        </span>
                      </div>
                      <div className="w-full flex justify-end">
                        <span className="text-[10px] font-semibold" style={{ color: "#7F6674" }}>
                          {card.price ? card.price.toFixed(2) : "0.95"}€
                        </span>
                      </div>
                    </div>
                  ))
                )
              ) : (
                trash.length === 0 ? (
                  <p className="col-span-2 text-gray-400 text-xs py-4 italic text-center justify-center">La corbeille est vide.</p>
                ) : (
                  <>
                    {trash.slice(0, 4).map((card) => {
                      return (
                        <div 
                          key={card.id} 
                          className="aspect-square rounded-2xl overflow-hidden shadow-sm border border-gray-100 bg-purple-50/50 flex flex-col items-center justify-center p-3 text-center opacity-75"
                        >
                          <span className="text-xs font-bold text-gray-700">{card.title}</span>
                        </div>
                      );
                    })}
                    {trash.length === 3 && (
                      <div className="aspect-square pointer-events-none opacity-0" aria-hidden="true" />
                    )}
                  </>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODALE DE GESTION GLOBALE */}
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white w-full max-w-4xl shadow-2xl border border-purple-100 flex flex-col gap-6 relative max-h-[90vh] overflow-y-auto">
            
            <div className="sticky top-0 bg-white z-20 flex flex-col gap-4 border-b border-purple-100 pt-8 px-8 pb-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-900">Personnalise tes Affirmations</h2>
                <button 
                  onClick={() => setIsOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-900 cursor-pointer"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex gap-6 text-sm z-10 relative">
                <button 
                  type="button"
                  data-sans-compte // onglet utilisable sans compte
                  onClick={() => setActiveTab("galerie")}
                  className={`relative font-bold pb-1 cursor-pointer transition-colors ${activeTab === "galerie" ? "text-[#8B47FF] border-b-2 border-[#8B47FF]" : "text-gray-400 hover:text-gray-600"}`}
                >
                  Galerie
                  {hasPurchaseNotif && (
                    <span className="absolute -top-1 -right-3 w-2.5 h-2.5 bg-[#00CEC9] rounded-full animate-pulse pointer-events-none" />
                  )}
                </button>
                {/* POINT DE REPÈRE 4 : Ajout de l'onglet Boutique dans la modale */}
                <button 
                  type="button"
                  data-sans-compte // onglet utilisable sans compte
                  onClick={() => setActiveTab("boutique")}
                  className={`font-bold pb-1 cursor-pointer transition-colors ${activeTab === "boutique" ? "text-[#8B47FF] border-b-2 border-[#8B47FF]" : "text-gray-400 hover:text-gray-600"}`}
                >
                  Boutique
                </button>
                <button 
                  type="button"
                  data-sans-compte // onglet utilisable sans compte
                  onClick={() => setActiveTab("corbeille")}
                  className={`font-bold pb-1 cursor-pointer transition-colors ${activeTab === "corbeille" ? "text-[#8B47FF] border-b-2 border-[#8B47FF]" : "text-gray-400 hover:text-gray-600"}`}
                >
                  Corbeille
                </button>
              </div>
              </div>

            {isAdding && (
              <div className="px-8 mt-2">
                <form onSubmit={handleSave} className="bg-purple-50/80 p-6 rounded-2xl border border-purple-200 flex flex-col gap-4">
                  <h3 className="text-lg font-bold text-purple-950">
                    {editingId ? "Modifier ton affirmation" : "Créer ta nouvelle affirmation"}
                  </h3>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-bold text-gray-900">Titre de l'affirmation</label>
                      <span className="text-xs text-gray-500 font-medium">
                        <span className={currentTitle.replace(/\s/g, "").length >= 20 ? "text-red-500 font-bold" : ""}>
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
                      placeholder="Titre de l'affirmation (ex: Confiance en soi)..."
                      className="w-full bg-white border border-purple-200 rounded-xl px-4 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#8B47FF]"
                      autoFocus
                    />
                  </div>
                  <textarea 
                    value={currentText}
                    onFocus={() => { if (!currentText) setCurrentText("✓ "); }}
                    onKeyDown={handleKeyDown}
                    onChange={(e) => setCurrentText(e.target.value)}
                    placeholder="Écris tes affirmations... (appuie sur Entrée pour passer à la ligne)"
                    className="w-full bg-white border border-purple-200 rounded-xl px-4 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#8B47FF] h-28 resize-none whitespace-pre-line overflow-y-auto"
                  />

                  <div className="flex justify-end gap-3">
                    <button 
                      type="button" 
                      onClick={() => setIsAdding(false)}
                      className="px-5 py-2 rounded-xl text-gray-600 hover:bg-gray-200 font-semibold transition-colors"
                    >
                      Annuler
                    </button>
                    <button 
                      type="submit"
                      className="bg-[#8B47FF] text-white px-6 py-2 rounded-xl font-bold shadow-md hover:bg-[#7535e6] transition-colors"
                    >
                      {editingId ? "Mettre à jour" : "Ajouter"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-8 pt-4 w-full">
              {activeTab === "galerie" ? (
                <>
                  {affirmations.map((card, index) => (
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
                        const updated = [...affirmations];
                        const [movedItem] = updated.splice(draggedIndex, 1);
                        updated.splice(index, 0, movedItem);
                        setAffirmations(updated);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      className={`relative transition-all ${dragOverIndex === index ? "border-l-4 border-[#7F4DC5] pl-1" : ""}`}
                    >
                      <div 
                        onClick={() => setActiveMenuId(activeMenuId === card.id ? null : card.id)}
                        className="w-48 h-48 rounded-2xl bg-purple-50 border border-purple-200 p-4 flex flex-col items-center justify-center text-center shadow-sm cursor-grab active:cursor-grabbing hover:bg-purple-100 transition-all relative gap-2 group"
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="text-sm font-bold text-purple-950">{card.title}</span>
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
                        <span className="text-xs font-medium text-purple-800 italic line-clamp-3 whitespace-pre-line text-left w-full px-2">
                          &quot;{card.text}&quot;
                        </span>
                      </div>

                      {activeMenuId === card.id && (
                        <div 
                          onClick={(e) => e.stopPropagation()}
                          className="absolute top-2 right-2 bg-white rounded-xl shadow-xl border border-purple-100 p-2 flex flex-col gap-1 z-20 w-44 animate-scale-up"
                        >

                          <button 
                            onClick={() => selectForMirror(card)}
                            className="flex items-center gap-2 text-xs font-semibold text-[#8B47FF] hover:bg-purple-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                          >
                            🪞 M'affirmer
                          </button>
                          <button 
                            onClick={() => startEdit(card)}
                            className="flex items-center gap-2 text-xs font-semibold text-gray-700 hover:text-[#8B47FF] hover:bg-purple-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                          >
                            <Edit2 size={14} /> Modifier
                          </button>
                          <button 
                            onClick={() => deleteCard(card.id)}
                            className="flex items-center gap-2 text-xs font-semibold text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                          >
                            <Trash2 size={14} /> Supprimer
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  <button 
                    onClick={() => { setIsAdding(true); setEditingId(null); setCurrentText(""); }}
                    className="w-48 h-48 rounded-2xl border-2 border-dashed border-purple-300 bg-[#FAF5FF] hover:bg-purple-50 transition-colors flex flex-col items-center justify-center text-purple-400 gap-2 cursor-pointer shadow-sm"
                  >
                    <Plus size={32} />
                    <span className="text-xs font-bold">Ajouter</span>
                  </button>
                </>
              ) : activeTab === "boutique" ? (
                boutiqueCards.length === 0 ? (
                  <p className="text-gray-400 text-sm py-8 italic w-full text-center">La boutique est vide.</p>
                ) : (
                  boutiqueCards.map((card: any) => (
                    <div 
                      key={card.id} 
                      onClick={() => ouvrirBoutique(card)}
                      className="w-48 h-48 rounded-2xl bg-purple-50 border border-purple-200 p-4 flex flex-col items-center justify-between text-center shadow-sm relative group mx-auto cursor-pointer hover:scale-105 transition-transform"
                    >
                      <div className="w-full"></div>
                      <div className="flex flex-col items-center justify-center gap-1 w-full">
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="text-sm font-bold text-purple-950">{card.title}</span>
                          {estAchetee(card, [...affirmations, ...trash]) ? (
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
                        <span className="text-xs font-medium text-purple-800 italic line-clamp-3 whitespace-pre-line text-left w-full px-2">
                          &quot;{card.text}&quot;
                        </span>
                      </div>
                      <div className="w-full flex justify-end">
                        <span className="text-xs font-semibold" style={{ color: "#7F6674" }}>
                          {card.price ? card.price.toFixed(2) : "0.95"}€
                        </span>
                      </div>
                    </div>
                  ))
                )
              ) : (
                trash.length === 0 ? (
                  <p className="text-gray-400 text-sm py-8 italic w-full text-center">La corbeille est vide.</p>
                ) : (
                  trash.map((card) => (
                    <div key={card.id} className="relative">
                      <div 
                        onClick={() => setActiveMenuId(activeMenuId === card.id ? null : card.id)}
                        className="w-48 h-48 rounded-2xl bg-purple-50/50 border border-gray-200 p-4 flex flex-col items-center justify-center text-center shadow-sm cursor-pointer hover:bg-gray-100 transition-all relative"
                      >
                        <span className="text-sm font-bold text-gray-700">{card.title}</span>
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
                            className="flex items-center gap-2 text-xs font-semibold text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors text-left cursor-pointer"
                          >
                            <Trash2 size={14} /> Supprimer définitivement
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )
              )}
            </div>

          </div>
        </div>
      )}

      {/* MODALE DE PAIEMENT DE LA BOUTIQUE */}
      <MessageSorea message={messageAchat} onFermer={() => setMessageAchat(null)} />

      {selectedBoutiqueCard && (
        <AffirmationPayment
          isOpen={!!selectedBoutiqueCard}
          onClose={() => setSelectedBoutiqueCard(null)}
          data={{
            id: selectedBoutiqueCard.id,
            title: selectedBoutiqueCard.title,
            quotes: selectedBoutiqueCard.text ? selectedBoutiqueCard.text.split("\n").filter((l: string) => l.trim().length > 0).slice(0, 3) : [],
            totalQuotesCount: selectedBoutiqueCard.text ? selectedBoutiqueCard.text.split("\n").filter((l: string) => l.trim().length > 0).length : 1,
            description: selectedBoutiqueCard.description || "Un ensemble d'affirmations puissantes pour ton quotidien.",
            price: selectedBoutiqueCard.price || 0.95,
            imageUrl: selectedBoutiqueCard.imageUrl || "/image_Design-SOREA/PaiementAffirmation.svg",
            isFavorite: isBoutiqueFavori(selectedBoutiqueCard.id),
          }}
        />
      )}
    </>
  );
}