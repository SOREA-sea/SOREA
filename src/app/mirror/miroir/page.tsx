"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { enregistrerUsageJeu } from "@/lib/usageJeu";
import Link from "next/link";
import Navbar from '@/components/Navbar';
import Footer from "@/components/Footer";
import ZoneReservee from "@/components/ZoneReservee";
import AffirmationGallery, { AFFIRMATIONS_PAR_DEFAUT, EVENEMENT_FAVORI_CHOISI, type AffirmationCard } from "@/components/AffirmationGallery";
import AffirmationPayment from "@/components/AffirmationPayment";
import MessageSorea, { MESSAGE_PAIEMENT_NON_CONFIRME, type Message } from "@/components/MessageSorea";
import { AFFIRMATIONS, Phase } from "@/lib/affirmations";
import { defaultAffirmationsList } from "@/lib/defaultAffirmations";
import { fetchCurrentPhase } from "@/lib/cyclePhase";
import { lireModeDiscret } from "@/lib/modeDiscret";
import { CLE_FAVORI_AFFIRMATIONS, favoriValide } from "@/lib/favoriUnique";
import { EVENEMENT_SYNC_GALERIES, modifierGalerie } from "@/lib/galeriesServeur";
import { lireAffirmationChoisie } from "@/lib/affirmationChoisie";
import { EVENEMENT_RECOMMENCER_JEU, signalerJeuTermine } from "@/lib/parcoursFilRouge";
import {
  CLE_BOUCLE_MIROIR,
  ecrireBoucle,
  enFilRougeEnSerie,
  jeuAFaireDansFilRouge,
  lireBoucle,
  suivreBoucle,
} from "@/lib/boucleJeu";
import BulleBoucle from "@/components/BulleBoucle";
import { useConsigne } from "@/lib/consignes";

// --- Karaoké du micro intelligent ---
// L'affirmation affichée est découpée en mots. Chaque mot reconnu à voix haute, dans l'ordre, passe en turquoise
// d'un coup, avec un petit « pop » ; le ✓ du début s'allume en dernier, puis l'affirmation suivante arrive.
const COULEUR_KARAOKE = "var(--color-SOREA-B1)";
const DUREE_POP = 100; // ms : durée du « pop » d'un mot qui s'allume (et du ✓)
const PAUSE_APRES_CHECK = 350; // ms entre le ✓ allumé et le passage à l'affirmation suivante
const DELAI_SUIVANTE_VOIX = 300; // ms pour afficher l'affirmation suivante quand c'est la voix qui fait avancer
// Boutons « Par défaut » / « Mon rythme » (affirmations tirées au hasard) : une séance compte toujours exactement 7
// affirmations, toutes différentes (sauf avec la boucle, sans fin). Les affirmations déjà présentées sont retenues
// d'une séance à l'autre : aucune ne revient tant que toutes les autres de la liste n'ont pas été présentées. Quand le
// tour de la liste se termine en cours de séance, un nouveau tour commence aussitôt pour compléter les 7.
const MAX_PAR_SEANCE = 7;
const CLE_DEJA_VUES = (liste: string) => `sorea_miroir_vues_${liste}`; // liste : « defaut » ou la saison du cycle
const DELAI_SUIVANTE_BOUTON = 300; // ms pour afficher l'affirmation suivante avec le bouton « Suivant » (et au Play)
const MOTS_SAUTABLES = 3; // mots que la reconnaissance peut manquer sans bloquer la suite

// Mot sans accents, ni majuscules, ni apostrophes ou parenthèses (« M’accepte » → « maccepte », « tel(le) » → « telle »)
const normaliserMot = (mot: string) =>
  mot.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

type Decoupage = { check: string; lettres: string[]; mots: { norm: string; debut: number; fin: number }[] };

// Sépare le ✓ du début, puis repère chaque mot (la lettre où il commence et celle où il se termine)
// Voix de lecture (haut-parleur activé) : la synthèse vocale du navigateur, gratuite. On prend une voix française
// féminine, par ordre de préférence (Eloise, voix jeune d'Edge, en premier), sinon n'importe quelle voix française.
const VOIX_PREFEREES = [
  "eloise", "denise", "vivienne", "coralie", "brigitte", "yvette", "jacqueline", "google français",
  "amélie", "amelie", "audrey", "aurélie", "aurelie", "marie", "julie", "hortense", "virginie",
];
const VOIX_TONALITE = 1.15; // un peu plus aiguë que la voix d'origine (moins adulte) ; 1 = voix d'origine
const VOIX_VITESSE = 0.85; // 1 = vitesse normale ; plus petit = plus lent (ex. 0.8), plus grand = plus rapide

// Boucle du Miroir (règles dans lib/boucleJeu.ts)
const lireBoucleMiroir = () => lireBoucle(CLE_BOUCLE_MIROIR);
const ecrireBoucleMiroir = (active: boolean) => ecrireBoucle(CLE_BOUCLE_MIROIR, active);

function choisirVoix(): SpeechSynthesisVoice | null {
  const francaises = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("fr"));
  for (const nom of VOIX_PREFEREES) {
    const trouvee = francaises.find((v) => v.name.toLowerCase().includes(nom));
    if (trouvee) return trouvee;
  }
  return francaises[0] ?? null;
}

function decouperAffirmation(texte: string): Decoupage {
  const debut = texte.match(/^\s*✓\s*/);
  const check = debut ? debut[0] : "";
  const lettres = Array.from(texte.slice(check.length));
  const mots: Decoupage["mots"] = [];
  let mot = "";
  lettres.forEach((c, i) => {
    if (/[\p{L}\p{N}'’()]/u.test(c)) mot += c;
    else if (mot) {
      if (normaliserMot(mot)) mots.push({ norm: normaliserMot(mot), debut: i - Array.from(mot).length, fin: i });
      mot = "";
    }
  });
  if (mot && normaliserMot(mot))
    mots.push({ norm: normaliserMot(mot), debut: lettres.length - Array.from(mot).length, fin: lettres.length });
  return { check, lettres, mots };
}

// Deux mots se ressemblent-ils assez ? (« tel » / « telle », une lettre mal reconnue…)
function motsProches(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  // Une seule lettre de différence (distance d'édition 1)
  let i = 0;
  let j = 0;
  let ecarts = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++ecarts > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return ecarts + (a.length - i) + (b.length - j) <= 1;
}

export default function NouvellePage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState(true);
  
  // État pour contrôler l'ouverture de la modale "Personnalisées"
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  // État pour détecter si le calendrier est en mode Saison (true) ou Phase (false)
  // Enregistré en base dans le profil menstruel (relu avec le profil, et au retour sur l'onglet)
  const [isSnowflakeMode, setIsSnowflakeMode] = useState(false);

  const audioStreamRef = useRef<MediaStream | null>(null);
  const [microActive, setMicroActive] = useState(false); // Désactivé par défaut pour ne pas bloquer les utilisateurs sans micro
  // Copie toujours à jour de microActive, lue par la reconnaissance vocale (ses fonctions gardent sinon l'ancienne valeur)
  const microActiveRef = useRef(false);
  // Micro choisi par l'utilisatrice (icône du micro) : éteint à l'arrivée, il reste ensuite allumé (Pause, Play,
  // retour sur l'onglet) tant qu'elle ne l'a pas coupé elle-même
  const microVouluRef = useRef(false);
  const demandeMicroRef = useRef(0); // numéro de la dernière demande d'accès au micro (seule la dernière compte)
  // Micro impossible à activer : explication affichée sous le miroir
  const [erreurMicro, setErreurMicro] = useState<string | null>(null);
  // État du mode d'affirmation sélectionné ('default' par défaut)
  const [activeMode, setActiveMode] = useState<"default" | "cycle" | "custom">("default");

  const [activeFavoriteCard, setActiveFavoriteCard] = useState<any>(null);
  const [activeCustomCard, setActiveCustomCard] = useState<AffirmationCard | null>(null); // affirmation du mode Galerie

  // Carte favorite (Galerie + Boutique), celle par laquelle le jeu « Favoris » commencera. Galerie jamais encore
  // enregistrée (première visite) : ses cartes de départ. Galerie et Boutique vides : pas de favori, pas de titre.
  const lireCarteFavorite = () => {
    const galerie = localStorage.getItem("sorea_affirmations");
    const cartes: { id: string; title?: string; text: string }[] = [
      ...(galerie ? JSON.parse(galerie) : AFFIRMATIONS_PAR_DEFAUT),
      ...JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]"),
    ];
    const favori = favoriValide(CLE_FAVORI_AFFIRMATIONS, cartes);
    return cartes.find((c) => c.id === favori) ?? null;
  };

  // Titre du favori affiché dès l'arrivée sur la page (mode « Favoris » par défaut), et remis à jour à la fermeture
  // de la galerie (le favori a pu changer, l'affirmation de « M'affirmer » a pu être modifiée ou supprimée)
  useEffect(() => {
    if (isCustomModalOpen) return;
    const t = setTimeout(() => {
      setActiveFavoriteCard(lireCarteFavorite());
      setActiveCustomCard(lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT));
    }, 0);
    return () => clearTimeout(t);
  }, [isCustomModalOpen]);

  // Galerie relue en base (navigateur vidé, autre appareil) : le titre du favori et l'affirmation choisie suivent
  useEffect(() => {
    const relire = () => {
      setActiveFavoriteCard(lireCarteFavorite());
      setActiveCustomCard(lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT));
    };
    window.addEventListener(EVENEMENT_SYNC_GALERIES, relire);
    return () => window.removeEventListener(EVENEMENT_SYNC_GALERIES, relire);
  }, []);
  const [customIndex, setCustomIndex] = useState<number>(0);
  const [profile, setProfile] = useState<any>(null);

  // État pour gérer la modale de paiement de la boutique
  const [selectedBoutiqueCard, setSelectedBoutiqueCard] = useState<any | null>(null);
  const [hasPurchaseNotif, setHasPurchaseNotif] = useState(false);
  // Message du retour de paiement, dans le style de SOREA
  const [message, setMessage] = useState<Message | null>(null);

  // État pour gérer la lecture / pause du bouton central
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // --- États pour les affirmations (100% local, plus d'IA) ---
  const [affirmation, setAffirmation] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [currentPhase, setCurrentPhase] = useState<Phase>("Printemps");

  // --- RECONNAISSANCE VOCALE ---
  const [isListening, setIsListening] = useState<boolean>(false);
  const recognitionRef = useRef<any>(null);

  // --- Karaoké (mots allumés au fil de la voix) ---
  const [motsLus, setMotsLus] = useState(0); // mots de l'affirmation reconnus, dans l'ordre (allumés en turquoise)
  const motsLusRef = useRef(0); // copie à jour, lue par l'écoute
  const isPlayingRef = useRef(false);
  const [lectureFinie, setLectureFinie] = useState(false); // toute l'affirmation a été dite
  const [checkAllume, setCheckAllume] = useState(false); // le ✓, allumé en dernier

  // Icône Voix (haut-parleur), à droite du bouton « Suivant » : coupé (clair, barré) / activé (dégradé, ondes)
  const [voixActive, setVoixActive] = useState(false);

  // Boucle (icône en haut à gauche) : activée, les affirmations continuent sans fin ;
  // désactivée, la séance s'arrête après la dernière affirmation de la liste (fenêtre de félicitations).
  const boucleActive = useSyncExternalStore(suivreBoucle, lireBoucleMiroir, () => false);
  const setBoucle = ecrireBoucleMiroir;
  // Arrivée sur le Miroir pendant un Fil Rouge en série : la boucle repart désactivée
  useLayoutEffect(() => {
    if (enFilRougeEnSerie() && lireBoucleMiroir()) ecrireBoucleMiroir(false);
  }, []);
  // Petite fenêtre à l'activation de la boucle (filRouge : le Miroir est l'étape à faire d'un Fil Rouge)
  const [bulleBoucle, setBulleBoucle] = useState<{ filRouge: boolean } | null>(null);
  // Tour de la liste en cours : affirmations déjà montrées (ids) et taille de la liste du mode choisi
  const tourRef = useRef<{ ids: string[]; total: number }>({ ids: [], total: 0 });
  const faitesRef = useRef(0); // affirmations terminées (voix ou « Suivant ») depuis le début de la séance
  const timerSuivanteRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [felicitations, setFelicitations] = useState<number | null>(null); // fenêtre de fin (nombre d'affirmations)

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch (err) {
      console.error("Erreur d'accès à la caméra :", err);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const toggleCamera = () => {
    if (cameraActive) {
      stopCamera();
    } else {
      startCamera();
    }
  };

  // Rien à jouer (Favoris ou Galerie avec galerie et boutique vides) : aucune séance ne démarre, un message l'explique
  const MESSAGE_GALERIE_VIDE = {
    titre: "Ta galerie est vide",
    texte: "Ajoute au moins une affirmation dans ta galerie pour lancer ta séance devant ton miroir.",
  };
  const rienAJouer = () => {
    if (activeMode === "custom") return !lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT);
    if (activeMode !== "default") return false;
    const galerie: unknown[] = JSON.parse(localStorage.getItem("sorea_affirmations") || "[]");
    const boutique: unknown[] = JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]");
    return galerie.length + boutique.length === 0;
  };

  const togglePlayPause = () => {
    if (!isPlaying) {
      if (!affirmation && rienAJouer()) {
        setActiveFavoriteCard(null);
        setMessage(MESSAGE_GALERIE_VIDE);
        return;
      }
      // Si on est en mode "default" (Favoris), on vérifie si le favori actif est un article de la boutique
      if (activeMode === "default") {
        const boutiqueCards: any[] = JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]");
        const galerie: { id: string }[] = JSON.parse(localStorage.getItem("sorea_affirmations") || "[]");
        const currentFavId = favoriValide(CLE_FAVORI_AFFIRMATIONS, [...galerie, ...boutiqueCards]); // Le favori actif
        const foundBoutiqueCard = boutiqueCards.find((c) => c.id === currentFavId);

        if (foundBoutiqueCard) {
          // Si c'est un article de la boutique, on ouvre la modale de paiement et on arrête
          setSelectedBoutiqueCard(foundBoutiqueCard);
          return;
        }
      }

      setIsPlaying(true);
      isPlayingRef.current = true;
      enregistrerUsageJeu("miroir");
      if (!affirmation) {
        genererAffirmationMiroir();
      }
    } else {
      setIsPlaying(false);
      isPlayingRef.current = false;
      // Pause : l'écoute s'arrête, mais le micro reste allumé (il resservira dès Play)
      arreterEcoute();
    }
  };

  const startMicro = async () => {
    const demande = ++demandeMicroRef.current;
    setErreurMicro(null);
    // Navigateur sans reconnaissance vocale (Firefox, souvent Safari) : le micro intelligent ne peut pas marcher
    const fenetre = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    if (!fenetre.SpeechRecognition && !fenetre.webkitSpeechRecognition) {
      microVouluRef.current = false;
      setErreurMicro("Ton navigateur ne reconnaît pas la voix. Utilise Chrome ou Edge, ou le bouton « Suivant ».");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setErreurMicro("Ton navigateur ne donne pas accès au micro. Utilise le bouton « Suivant ».");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Une demande plus récente (ou l'arrêt du micro) est passée entre-temps : ce micro-ci est refermé
      if (demande !== demandeMicroRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      audioStreamRef.current?.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = stream;
      microActiveRef.current = true;
      setMicroActive(true);
    } catch (err) {
      if (demande !== demandeMicroRef.current) return;
      console.error("Erreur d'accès au micro :", err);
      microVouluRef.current = false; // micro impossible : elle le rallumera elle-même une fois le problème réglé
      const nom = (err as { name?: string })?.name;
      setErreurMicro(
        nom === "NotAllowedError" || nom === "SecurityError"
          ? "Le micro est bloqué : clique sur le cadenas à gauche de l'adresse du site, autorise le micro, puis réessaie."
          : nom === "NotFoundError" || nom === "OverconstrainedError"
            ? "Aucun micro n'a été trouvé. Branche un micro, puis réessaie."
            : nom === "NotReadableError"
              ? "Ton micro est déjà utilisé par une autre application. Ferme-la, puis réessaie."
              : "Impossible d'activer le micro. Réessaie, ou utilise le bouton « Suivant »."
      );
    }
  };

  const stopMicro = () => {
    demandeMicroRef.current++; // une demande d'accès encore en cours ne rallumera pas le micro
    microActiveRef.current = false;
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
    setMicroActive(false);
    arreterEcoute();
  };

  // Arrête la reconnaissance vocale (sans relance automatique), sans toucher au micro
  const arreterEcoute = () => {
    setIsListening(false);
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
  };

  // Icône du micro : c'est l'utilisatrice qui l'allume et le coupe
  const toggleMicro = () => {
    if (microActive) {
      microVouluRef.current = false;
      stopMicro();
    } else {
      microVouluRef.current = true;
      startMicro();
    }
  };

  // Badge de notification d'achat d'affirmation (bouton Galerie)
  useEffect(() => {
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

  // Gérer le retour de paiement réussi Stripe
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
            setMessage(MESSAGE_PAIEMENT_NON_CONFIRME);
            return;
          }
          const purchased = JSON.parse(localStorage.getItem("sorea_purchased_items") || "[]");
          if (!purchased.includes(itemId)) {
            purchased.push(itemId);
            localStorage.setItem("sorea_purchased_items", JSON.stringify(purchased));
          }

          // Transfert automatique de la boutique vers la galerie. La galerie est d'abord relue en base (modifierGalerie),
          // sinon cette relecture effacerait l'affirmation achetée (comme dans la Visualisation)
          const ranger = async (): Promise<string | null> => {
            const savedBoutique: AffirmationCard[] = JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]");
            const itemToMove = savedBoutique.find((item) => item.id === itemId);
            if (!itemToMove) return null;
            await modifierGalerie("miroir", (galerie) => {
              const cartes = (galerie as AffirmationCard[] | null) ?? AFFIRMATIONS_PAR_DEFAUT;
              return cartes.some((c) => c.id === itemId) ? cartes : [...cartes, itemToMove];
            });
            localStorage.setItem("sorea_affirmations_boutique", JSON.stringify(savedBoutique.filter((item) => item.id !== itemId)));
            window.dispatchEvent(new Event("storage"));
            localStorage.setItem("sorea_affirmation_purchase_notification", "true"); localStorage.removeItem("sorea_affirmation_purchase_notification_vu"); // nouvel achat : 5 secondes de badge entières
            setHasPurchaseNotif(true);
            window.dispatchEvent(new Event("sorea_purchase_notification_update"));
            return itemToMove.title ?? null;
          };
          void ranger()
            .catch((e) => {
              console.error("Affirmation achetée non rangée dans la galerie", e);
              return null;
            })
            .then((titre) =>
              setMessage({
                titre: "Paiement réussi",
                texte: titre
                  ? `Ton affirmation « ${titre} » est dans ta galerie. Belle séance devant ton miroir !`
                  : "Ton affirmation est dans ta galerie. Belle séance devant ton miroir !",
              })
            );
        });
    }
  }, []);

  // Charger le profil menstruel
  useEffect(() => {
    // Anciennes listes « déjà vues aujourd'hui » (remplacées par CLE_DEJA_VUES) : effacées
    Object.keys(localStorage)
      .filter((k) => k.startsWith("sorea_affirmations_used_"))
      .forEach((k) => localStorage.removeItem(k));
    // Détermine la phase réelle du cycle (remplace la phase codée en dur)
    fetchCurrentPhase().then(setCurrentPhase);

    // Chargement du profil pour connaître son statut actif/inactif
    const fetchProfile = async () => {
      try {
        const res = await fetch("/api/menstrual-profile");
        if (!res.ok) return;
        const data = await res.json();
        setProfile(data.profile);
        setIsSnowflakeMode(lireModeDiscret(data.profile?.discreetMode));
      } catch (e) {
        console.error("Erreur lors du chargement du profil menstruel", e);
      }
    };
    fetchProfile();
    // Le mode discret a pu changer dans le calendrier, ouvert dans un autre onglet
    window.addEventListener("focus", fetchProfile);
    return () => window.removeEventListener("focus", fetchProfile);
  }, []);

  useEffect(() => {
    // On arrive toujours sur Favoris (comme la Visualisation) ; seul un clic sur « M'affirmer » (galerie, tâche du
    // calendrier, Fil Rouge réglé sur une affirmation) ouvre le Miroir sur la Galerie, une fois : la demande est effacée à l'arrivée, la visite suivante
    // repart sur Favoris
    const loadCustom = (arrivee: boolean) => {
      setActiveCustomCard(lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT)); // version actuelle de la galerie
      if (localStorage.getItem("sorea_active_mode") === "custom") {
        if (arrivee) localStorage.removeItem("sorea_active_mode"); // pas avant : « M'affirmer » recharge la page
        setActiveMode("custom");
      } else if (arrivee && localStorage.getItem("sorea_active_mode") === "cycle") {
        // Fil Rouge réglé sur « Mon rythme / Par défaut » : le Miroir s'ouvre une fois sur ce mode
        localStorage.removeItem("sorea_active_mode");
        setActiveMode("cycle");
      }
    };
    loadCustom(true);
    const changement = () => loadCustom(false); // aussi quand elle revient de la base (autre appareil)
    window.addEventListener("customAffirmationChanged", changement);
    return () => window.removeEventListener("customAffirmationChanged", changement);
  }, []);

  // Consigne du miroir (étape 1 puis étape 2) : « OK » la ferme pour cette visite, « Ne plus afficher » la masque pour
  // toujours sur le compte (les deux étapes)
  const consigne = useConsigne("miroir");
  const [instructionStep, setInstructionStep] = useState<1 | 2>(1);

 // --- Génère la prochaine affirmation avec un délai de transition de 3s pour "Reflet suivant..." ---
  // L'affirmation suivante arrive presque aussitôt, sans message de transition : après DELAI_SUIVANTE_VOIX avec la
  // voix (rapide === true), après DELAI_SUIVANTE_BOUTON avec « Suivant » ou au Play.
  // (rapide n'est vrai que si on passe true : le clic sur « Suivant » transmet l'événement du clic)
  const genererAffirmationMiroir = (rapide?: unknown) => {
    const viaVoix = rapide === true;

    setLoading(true);
    // Début d'une séance (aucune affirmation affichée) : nouveau tour de la liste
    if (!affirmation) {
      tourRef.current = { ids: [], total: 0 };
      faitesRef.current = 0;
    }

    const hideTimer = setTimeout(() => {

      let chosenText = "";
      let chosenId = "";
      const tour = tourRef.current;
      // Listes tirées au hasard (« Par défaut », « Mon rythme ») : voir MAX_PAR_SEANCE
      const tirerAuHasard = <T extends { id: string }>(liste: string, pool: T[]): T => {
        const cle = CLE_DEJA_VUES(liste);
        let vues: string[] = [];
        try {
          const v = JSON.parse(localStorage.getItem(cle) || "[]");
          if (Array.isArray(v)) vues = v.filter((id) => pool.some((a) => a.id === id));
        } catch {}
        // Début de séance (ou nouveau tour avec la boucle) : toujours MAX_PAR_SEANCE affirmations (les listes en ont
        // plus) ; tout a été présenté : nouveau tour de la liste
        if (tour.ids.length === 0) {
          if (vues.length >= pool.length) vues = [];
          tour.total = Math.min(MAX_PAR_SEANCE, pool.length);
        }
        let libres = pool.filter((a) => !vues.includes(a.id) && !tour.ids.includes(a.id));
        // Fin du tour de la liste en cours de séance : un nouveau tour la complète (sans reprendre celles de la séance)
        if (libres.length === 0) {
          vues = [];
          libres = pool.filter((a) => !tour.ids.includes(a.id));
        }
        if (libres.length === 0) libres = pool;
        const choisie = libres[Math.floor(Math.random() * libres.length)];
        localStorage.setItem(cle, JSON.stringify([...vues, choisie.id]));
        return choisie;
      };

      if (activeMode === "default") {
        // Mode Favoris : utilise exclusivement le système de favoris de AffirmationGallery
        const allCards: any[] = JSON.parse(localStorage.getItem("sorea_affirmations") || "[]");
        const boutiqueCards: any[] = JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]");

        // Regrouper toutes les cartes (Galerie + Boutique) ; toujours un favori tant qu'il y a des cartes
        const combined = [...allCards, ...boutiqueCards];
        const favori = favoriValide(CLE_FAVORI_AFFIRMATIONS, combined);
        const currentFavCard = combined.find((c) => c.id === favori); // un seul favori à la fois

        if (currentFavCard) {
          // La liste : toutes les lignes de la carte favorite
          const lines = currentFavCard.text
            .split("\n")
            .map((l: string) => l.trim())
            .filter((l: string) => l.length > 0);
          tour.total = lines.length;
          setActiveFavoriteCard(currentFavCard);

          const lineIdx = customIndex % lines.length;
          chosenText = lines[lineIdx];
          chosenId = `${currentFavCard.id}_${lineIdx}`;
          setCustomIndex((lineIdx + 1) % lines.length);
        } else {
          // Galerie et boutique vidées pendant la séance : elle s'arrête (jamais un message joué comme une affirmation)
          setActiveFavoriteCard(null);
          arreterSeance();
          setMessage(MESSAGE_GALERIE_VIDE);
          return;
        }
      } else if (activeMode === "cycle" && !profile?.isActive) {
        // Mode Par défaut : utilise exclusivement le fichier defaultAffirmations.ts
        const chosen = tirerAuHasard("defaut", defaultAffirmationsList);
        chosenText = chosen.text;
        chosenId = chosen.id;
      } else if (activeMode === "custom" && !lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT)) {
        // Galerie vidée pendant la séance : elle s'arrête (comme Favoris), jamais la liste du cycle à la place
        setActiveCustomCard(null);
        arreterSeance();
        setMessage(MESSAGE_GALERIE_VIDE);
        return;
      } else if (activeMode === "custom") {
        // Relue dans la galerie à chaque affirmation : une carte modifiée pendant la séance est jouée à jour.
        // Aucune choisie avec « M'affirmer » : la première de la galerie (comme l'Album de la Visualisation)
        const carte = lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT)!;
        setActiveCustomCard(carte);
        const lines = carte.text
          .split("\n")
          .map((l: string) => l.trim())
          .filter((l: string) => l.length > 0);

        tour.total = lines.length;
        const currentIndex = customIndex % lines.length;
        chosenText = lines[currentIndex];
        chosenId = `${carte.id}_${currentIndex}`;

        const nextIndex = (currentIndex + 1) % lines.length;
        setCustomIndex(nextIndex);
      } else {
        const chosen = tirerAuHasard(currentPhase, AFFIRMATIONS.filter((a) => a.phase === currentPhase));
        chosenText = chosen.text;
        chosenId = chosen.id;
      }

      setAffirmation(chosenText);
      tour.ids.push(chosenId);
      // Nouvelle affirmation : le karaoké repart du premier mot
      motsLusRef.current = 0;
      setMotsLus(0);
      setLectureFinie(false);
      setCheckAllume(false);
      viaBoutonRef.current = false;

      setLoading(false);
    }, viaVoix ? DELAI_SUIVANTE_VOIX : DELAI_SUIVANTE_BOUTON);
    timerSuivanteRef.current = hideTimer;
  };

  // Séance arrêtée net : affirmation demandée annulée, écoute coupée (le micro reste allumé), tour remis à zéro
  const arreterSeance = () => {
    if (timerSuivanteRef.current) clearTimeout(timerSuivanteRef.current);
    timerSuivanteRef.current = null;
    setLoading(false);
    setIsPlaying(false);
    isPlayingRef.current = false;
    arreterEcoute();
    setAffirmation("");
    motsLusRef.current = 0;
    setMotsLus(0);
    setLectureFinie(false);
    setCheckAllume(false);
    viaBoutonRef.current = false;
    tourRef.current = { ids: [], total: 0 };
    faitesRef.current = 0;
  };
  // Changement de mode (Par défaut / Mon rythme, Favoris, Galerie) : la séance en cours s'arrête vraiment, sans
  // fenêtre de fin ; elle repartira de zéro au prochain Play
  const changerDeMode = (mode: "default" | "cycle" | "custom") => {
    arreterSeance();
    setActiveMode(mode);
    setCustomIndex(0);
  };

  // Étoile cliquée dans la galerie (ouverte par le bouton « Galerie », qui passe le jeu en mode Galerie) : le Miroir
  // passe en mode Favoris (séance remise à zéro), sinon Play jouerait la carte de la Galerie ou l'ancien favori
  const passerEnFavorisRef = useRef<() => void>(() => {});
  useEffect(() => {
    passerEnFavorisRef.current = () => {
      // La séance en cours (autre mode ou ancienne carte favorite) s'arrête : elle repart du favori au prochain Play
      changerDeMode("default");
      setActiveFavoriteCard(lireCarteFavorite());
    };
  });
  useEffect(() => {
    const choisi = () => passerEnFavorisRef.current();
    window.addEventListener(EVENEMENT_FAVORI_CHOISI, choisi);
    return () => window.removeEventListener(EVENEMENT_FAVORI_CHOISI, choisi);
  }, []);

  // Fin de la séance (dernière affirmation de la liste, sans boucle) : tout s'arrête et la fenêtre de
  // félicitations s'ouvre (si au moins une affirmation a été faite)
  const terminerSeance = (avecFelicitations = true) => {
    if (timerSuivanteRef.current) clearTimeout(timerSuivanteRef.current);
    timerSuivanteRef.current = null;
    setLoading(false);
    setIsPlaying(false);
    isPlayingRef.current = false;
    arreterEcoute();
    setAffirmation("");
    motsLusRef.current = 0;
    setMotsLus(0);
    setLectureFinie(false);
    setCheckAllume(false);
    viaBoutonRef.current = false;
    setBoucle(false);
    tourRef.current = { ids: [], total: 0 };
    const faites = faitesRef.current;
    faitesRef.current = 0;
    if (faites > 0 && avecFelicitations) setFelicitations(faites);
  };

  // Icône Boucle
  const cliquerBoucle = () => {
    // Activée : les affirmations continuent sans fin. Désactivée : la séance s'arrêtera après la dernière
    // affirmation de la liste.
    if (!boucleActive) {
      setBoucle(true);
      setBulleBoucle({ filRouge: jeuAFaireDansFilRouge("miroire") });
      return;
    }
    setBoucle(false);
    setBulleBoucle(null);
    // Fil Rouge : boucle arrêtée après au moins une affirmation, le jeu est accompli (fenêtre « Jeu accompli »)
    if (faitesRef.current > 0 && jeuAFaireDansFilRouge("miroire")) {
      terminerSeance(false);
      signalerJeuTermine("miroire");
    }
  };

  // « Recommencer » dans la fenêtre « Jeu accompli » du Fil Rouge : nouvelle séance depuis le début
  const recommencerRef = useRef<() => void>(() => {});
  useEffect(() => {
    recommencerRef.current = () => {
      setFelicitations(null);
      if (!isPlayingRef.current) togglePlayPause();
    };
  });
  useEffect(() => {
    const surRecommencer = (e: Event) => {
      if ((e as CustomEvent).detail === "miroire") recommencerRef.current();
    };
    window.addEventListener(EVENEMENT_RECOMMENCER_JEU, surRecommencer);
    return () => window.removeEventListener(EVENEMENT_RECOMMENCER_JEU, surRecommencer);
  }, []);

// --- Reconnaissance vocale du navigateur (Chrome, Edge), gratuite et tolérante. Attention : la voix est envoyée
// au service de reconnaissance du navigateur (Google pour Chrome, Microsoft pour Edge), il faut internet ---
  const startSpeechRecognition = (textToMatch: string) => {
    if (!microActiveRef.current || !isPlayingRef.current || !textToMatch) return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.abort();
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "fr-FR";
    recognition.continuous = true;
    recognition.interimResults = true;

    // Karaoké : les mots dits sont suivis dans l'ordre de l'affirmation. La progression ne recule jamais, et
    // continue après une relance de l'écoute (le navigateur coupe parfois l'écoute en cours de phrase).
    const motsCibles = decouperAffirmation(textToMatch).mots.map((m) => m.norm);
    let progression = motsLusRef.current; // mots déjà reconnus (après une pause, on reprend où elle en était)
    let depart = 0; // progression au (re)démarrage de l'écoute

    recognition.onstart = () => {
      depart = progression;
      setIsListening(true);
    };

    recognition.onresult = (event: any) => {
      // Tout ce qui a été dit depuis le (re)démarrage de l'écoute (résultats provisoires compris)
      let transcription = "";
      for (let i = 0; i < event.results.length; ++i) transcription += " " + event.results[i][0].transcript;
      const motsDits = transcription.split(/\s+/).map(normaliserMot).filter(Boolean);

      // Chaque mot dit fait avancer jusqu'au mot de l'affirmation qui lui correspond, en tolérant quelques mots
      // manqués par la reconnaissance
      let position = depart;
      for (const dit of motsDits) {
        for (let k = position; k < Math.min(motsCibles.length, position + MOTS_SAUTABLES + 1); k++) {
          if (motsProches(dit, motsCibles[k])) {
            position = k + 1;
            break;
          }
        }
      }
      if (position <= progression) return;
      progression = position;
      motsLusRef.current = progression;
      setMotsLus(progression);

      // Affirmation dite jusqu'au bout : les dernières lettres puis le ✓ s'allument, et l'affirmation suivante
      // arrive (voir l'effet du karaoké)
      if (progression >= motsCibles.length) {
        recognition.onend = null;
        recognition.stop();
        setIsListening(false);
        setLectureFinie(true);
      }
    };

    // Relance automatique immédiate si le navigateur coupe l'écoute par inadvertance
    recognition.onend = () => {
      setIsListening(false);
      if (microActiveRef.current && isPlayingRef.current && textToMatch && recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch (e) {
          // Ignore si l'instance est déjà active
        }
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (e) {
      console.error("Erreur de démarrage de la reconnaissance vocale :", e);
    }
  };

  // Clic sur « Suivant » : toute l'affirmation passe en turquoise en même temps que le ✓, puis la suivante arrive
  // (voir l'effet toutAllume plus bas). Pas encore d'affirmation : la première arrive directement.
  const cliquerSuivant = () => {
    if (!affirmation) {
      genererAffirmationMiroir();
      return;
    }
    if (lectureFinie) return; // déjà en train de passer à la suivante
    viaBoutonRef.current = true;
    setCheckAllume(true);
    setLectureFinie(true);
  };

  // « Suivant » et le haut-parleur : utilisables quand le jeu tourne et que le micro est coupé
  const suivantActif = isPlaying && !loading && !microActive;
  const voixAffichee = voixActive && suivantActif;

  // Karaoké : mots allumés (tous une fois l'affirmation entièrement dite)
  const decoupage = decouperAffirmation(affirmation);

  // Haut-parleur activé : la voix lit l'affirmation affichée (sans le ✓). Elle se tait quand on coupe la voix,
  // au clic sur « Suivant », à la Pause, en quittant l'onglet ou la page.
  const texteALire = decoupage.lettres.join("").trim();
  useEffect(() => {
    if (!voixAffichee || !texteALire || lectureFinie) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synthese = window.speechSynthesis;
    let lancee = false;
    const lire = () => {
      if (lancee) return;
      lancee = true;
      const phrase = new SpeechSynthesisUtterance(texteALire);
      const voix = choisirVoix();
      if (voix) phrase.voice = voix;
      phrase.lang = voix?.lang ?? "fr-FR";
      // Eloise est déjà une voix jeune : on ne la monte pas
      phrase.pitch = voix?.name.toLowerCase().includes("eloise") ? 1 : VOIX_TONALITE;
      phrase.rate = VOIX_VITESSE;
      synthese.cancel();
      synthese.speak(phrase);
    };
    // Les voix arrivent parfois un peu après l'ouverture de la page
    if (synthese.getVoices().length > 0) lire();
    else synthese.addEventListener("voiceschanged", lire, { once: true });
    const surVisibilite = () => {
      if (document.hidden) synthese.cancel();
    };
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      synthese.removeEventListener("voiceschanged", lire);
      document.removeEventListener("visibilitychange", surVisibilite);
      synthese.cancel();
    };
  }, [voixAffichee, texteALire, lectureFinie]);
  const motsAllumes = lectureFinie ? decoupage.mots.length : motsLus;

  // Affirmation entièrement dite : le dernier mot fait son « pop », puis le ✓ s'allume, puis l'affirmation suivante arrive
  const suiteRef = useRef<() => void>(() => {});
  const viaBoutonRef = useRef(false); // l'affirmation a été allumée par le bouton « Suivant » (pas par la voix)
  useEffect(() => {
    suiteRef.current = () => {
      const viaBouton = viaBoutonRef.current;
      viaBoutonRef.current = false;
      faitesRef.current += 1;
      // Dernière affirmation de la liste (voix ou « Suivant ») : fin de la séance, ou nouveau tour avec la boucle.
      // Pendant un Fil Rouge, le jeu est alors accompli : la fenêtre « Jeu accompli » remplace celle du Miroir.
      // (avec la boucle, le jeu est accompli quand elle l'arrête : voir cliquerBoucle)
      const tour = tourRef.current;
      if (tour.total > 0 && tour.ids.length >= tour.total) {
        if (!boucleActive) {
          const filRouge = jeuAFaireDansFilRouge("miroire");
          terminerSeance(!filRouge);
          if (filRouge) signalerJeuTermine("miroire");
          return;
        }
        tour.ids = [];
      }
      if (viaBouton) genererAffirmationMiroir();
      else genererAffirmationMiroir(true); // tout de suite : c'est la voix qui fait avancer
    };
  });
  const toutAllume = lectureFinie;
  useEffect(() => {
    if (!toutAllume) return;
    // Avec la voix : le dernier mot, puis le ✓. Avec « Suivant » : tout (✓ compris) s'est allumé en même temps.
    const viaBouton = viaBoutonRef.current;
    const allumerCheck = setTimeout(() => setCheckAllume(true), viaBouton ? 0 : DUREE_POP);
    const suivante = setTimeout(
      () => suiteRef.current(),
      viaBouton ? DUREE_POP + PAUSE_APRES_CHECK : 2 * DUREE_POP + PAUSE_APRES_CHECK
    );
    return () => {
      clearTimeout(allumerCheck);
      clearTimeout(suivante);
    };
  }, [toutAllume]);

  // Écoute dès qu'une affirmation est affichée, le jeu en cours et le micro allumé (nouvelle affirmation, Play
  // après une Pause, micro rallumé…) ; pas pendant le passage à l'affirmation suivante
  useEffect(() => {
    if (affirmation && microActive && isPlaying && !lectureFinie) {
      const timer = setTimeout(() => {
        startSpeechRecognition(affirmation);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [affirmation, microActive, isPlaying, lectureFinie]);

  // Démarre la caméra à l'arrivée sur la page (le micro, c'est l'utilisatrice qui l'allume), coupe tout au départ
  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      stopMicro();
    };
  }, []);

  // Coupe caméra/micro si l'utilisatrice change d'onglet ou minimise la fenêtre ; à son retour, le micro se
  // rallume s'il était allumé (elle ne l'avait pas coupé)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopCamera();
        stopMicro();
      } else if (microVouluRef.current) {
        startMicro();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full bg-gradient-to-b from-purple-50 to-[#f9f5fa] font-sans text-gray-800">

      {/* NAVBAR */}
      <div className="w-full">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-[96px] pb-[24px]">
          <Navbar />
        </div>
      </div>

      {/* CONTENU */}
      {/* Sans compte : seuls « Retour », « Par défaut », « Favoris » et la caméra s'utilisent ;
          tout le reste affiche « Connecte-toi pour continuer » */}
      <ZoneReservee>
      <main className="flex-1 w-full flex flex-col items-center relative">
        
        {/* Bouton "Retour" positionné en mode flottant sous la Navbar avec les mêmes marges (px-[96px]) */}
        <div className="w-full max-w-[1440px] mx-auto px-6 lg:px-[96px] sticky top-[85px] z-40 pointer-events-none mb-[-60px]">
          <div className="flex flex-col items-start gap-2 pointer-events-auto w-fit">
            <Link href="welcomemirror" data-sans-compte>
              <button className="flex items-center gap-2 bg-white text-SOREA-V1 font-bold px-6 py-3 rounded-xl shadow-md transition-all duration-300 hover:scale-105 hover:shadow-xl cursor-pointer border border-SOREA-V1">
                ← Retour
              </button>
            </Link>
          </div>
        </div>

        <div className="w-full max-w-[1440px] mx-auto px-6 lg:px-[96px] flex flex-col items-center pt-[100px] pb-[24px]">
          <div className="w-full mb-6 flex flex-col items-start gap-2">
            {/* Le bouton a été remonté en mode flottant */}
          </div>

          <div className="flex-grow flex flex-col items-center justify-center w-full min-h-[300px] gap-8 relative z-10">

            <div
              className="relative flex justify-center items-center rounded-3xl transition-all duration-300"
              style={{ width: "400px", height: "550px" }}
            >

 {/* Groupe "Affirmation" et les 3 boutons placés strictement à gauche du miroir */}
<div className="absolute left-[-380px] top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-14">
  <div className="flex flex-col items-center text-center gap-10">
    <h1 className="text-3xl md:text-4xl font-serif font-light text-[var(--text-Ecriture)] tracking-wider whitespace-nowrap">
      Affirmation
    </h1>
    {activeMode === "default" && activeFavoriteCard && (
      <h2 className="text-4xl font-semibold text-SOREA-V1 italic">
        {activeFavoriteCard.title}
      </h2>
    )}
    {activeMode === "custom" && activeCustomCard && (
      <h2 className="text-4xl font-semibold text-SOREA-V1 italic">
        {activeCustomCard.title}
      </h2>
    )}
    {activeMode === "cycle" && profile?.isActive && (
      <h2 className="text-4xl font-semibold text-SOREA-V1 italic">
        {isSnowflakeMode 
          ? currentPhase 
          : (currentPhase === "Printemps" ? "Phase Folliculaire" 
             : currentPhase === "Été" ? "Phase Ovulatoire" 
             : currentPhase === "Automne" ? "Phase Lutéale" 
             : "Phase Menstruelle")}
      </h2>
    )}
  </div>

  {/* Les 3 boutons de sélection de mode (changement de mode sans déclenchement automatique) */}
  {/* Lecture en cours (bouton pause affiché) : les modes ne répondent plus, il faut d'abord mettre en pause */}
  <div
    aria-disabled={isPlaying}
    title={isPlaying ? "Mets en pause pour changer de mode" : undefined}
    className={`flex w-[350px] h-[55px] bg-white border border-[#9b6fd9] rounded-[10px] overflow-hidden shadow-sm transition-opacity ${isPlaying ? "opacity-50 cursor-default" : ""}`}
  >
    <button 
      data-sans-compte
      disabled={isPlaying}
      onClick={() => {
        if (!isPlaying) changerDeMode("cycle");
      }}
      className={`flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors border-r border-[#9b6fd9] cursor-pointer disabled:cursor-default disabled:pointer-events-none text-center px-1 ${
        activeMode === "cycle" ? "bg-purple-100 text-SOREA-V1 font-bold" : "text-gray-800 hover:bg-purple-50"
      }`}
    >
      {profile?.isActive ? "Mon rythme" : "Par défaut"}
    </button>
<button 
      data-sans-compte
      disabled={isPlaying}
      onClick={() => {
        if (isPlaying) return;
        changerDeMode("default");
        // Comme « Mon rythme » : le titre s'affiche dès le clic, sans attendre le bouton play.
        setActiveFavoriteCard(lireCarteFavorite());
      }}
      className={`flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors border-r border-[#9b6fd9] cursor-pointer disabled:cursor-default disabled:pointer-events-none text-center px-1 ${
        activeMode === "default" ? "bg-purple-100 text-SOREA-V1 font-bold" : "text-gray-800 hover:bg-purple-50"
      }`}
    >
      Favoris
    </button>
    <button 
      disabled={isPlaying}
      onClick={() => {
        if (isPlaying) return;
        changerDeMode("custom");
        // Comme Favoris : le titre s'affiche dès le clic (celle de « M'affirmer », sinon la première de la galerie)
        setActiveCustomCard(lireAffirmationChoisie(AFFIRMATIONS_PAR_DEFAUT));
        setIsCustomModalOpen(true);
      }}
      className={`flex-1 h-full flex items-center justify-center text-xs font-medium transition-colors border-r border-[#9b6fd9] cursor-pointer disabled:cursor-default disabled:pointer-events-none text-center px-1 ${
        activeMode === "custom" ? "bg-purple-100 text-SOREA-V1 font-bold relative" : "text-gray-800 hover:bg-purple-50 relative"
      }`}
    >
      Galerie
      {hasPurchaseNotif && (
        <span className="absolute top-1.5 right-2 w-2.5 h-2.5 bg-[var(--color-SOREA-B1)] rounded-full animate-pulse pointer-events-none" />
      )}
    </button>
  </div>

</div>

              <img
                src="/image_Design-SOREA/miroir.svg"
                alt="Cadre du miroir"
                className="absolute z-0 w-full h-full object-contain pointer-events-none"
              />

              <div
                className="absolute z-10 overflow-hidden"
                style={{
                  width: "220px",
                  height: "290px",
                  borderRadius: "50%",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  marginTop: "6px",
                  marginLeft: "-2px"
                }}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              </div>

              {/* Frame de contrôle placée strictement à droite du miroir (300x300px, border-radius 15px) */}
              <div className="absolute left-[440px] top-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-white border border-[#9b6fd9] rounded-[15px] shadow-sm flex flex-col items-center justify-between z-30 overflow-hidden">
                
                {/* Ligne du haut avec les icônes réduites caméra et micro + le trait séparateur sur toute la largeur */}
                <div className="w-full flex flex-col items-end">
                  <div className="w-full flex justify-between items-center px-5 pt-4 pb-3">
                    {/* Boucle : colorée (dégradé) quand elle est activée, claire quand elle est désactivée */}
                    <button
                      type="button"
                      onClick={cliquerBoucle}
                      aria-pressed={boucleActive}
                      className="transition-transform duration-300 hover:scale-110 cursor-pointer"
                      title={boucleActive ? "Boucle activée : les affirmations continuent sans fin" : "Boucle désactivée"}
                    >
                      <img
                        src={boucleActive ? "/image_icone/Boucle.svg" : "/image_icone/Boucle_desactive.svg"}
                        alt={boucleActive ? "Boucle activée" : "Boucle désactivée"}
                        className="w-9 h-9"
                      />
                    </button>

                    <div className="flex items-center gap-8">
                    <button 
                      data-sans-compte
                      onClick={toggleCamera}
                      className="transition-transform duration-300 hover:scale-110 cursor-pointer"
                    >
                      <img
                        src={cameraActive ? "/image_icone/Camera_active.svg" : "/image_icone/Camera_desactive.svg"}
                        alt="Caméra"
                        className="w-9 h-9"
                      />
                    </button>

                    <button 
                      onClick={toggleMicro}
                      className="transition-transform duration-300 hover:scale-110 cursor-pointer"
                    >
                      <img
                        src={microActive ? "/image_icone/Micro_active.svg" : "/image_icone/Micro_desactive.svg"}
                        alt="Micro"
                        className="w-9 h-9"
                      />
                    </button>
                    </div>
                  </div>
                  {/* Trait horizontal séparateur */}
                  <div className="w-full border-b border-SOREA-V1/50" />
                </div>

                {/* Élément central cliquable avec bascule Play / Pause (indépendant du micro) */}
                <div className="flex-1 flex items-center justify-center">
                  <button 
                    onClick={togglePlayPause}
                    disabled={loading}
                    className="transition-transform duration-300 hover:scale-110 cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:hover:scale-100"
                    title={isPlaying ? "Pause" : "Commencer"}
                  >
                    <img
                      src={isPlaying ? "/image_icone/pause1.svg" : "/image_icone/play1.svg"}
                      alt={isPlaying ? "Pause" : "Lecture"}
                      className="w-20 h-20 object-contain"
                    />
                  </button>
                </div>

                {/* Bouton Suivant et haut-parleur (icône Voix), reliés : utilisables quand le jeu est en cours et que le micro
                    est coupé. Micro activé : c'est la voix qui fait passer à la suivante, les deux sont désactivés
                    (haut-parleur coupé). */}
                <div className="w-full px-6 pb-4 flex items-center gap-3">
                  <button
                    onClick={cliquerSuivant}
                    disabled={!suivantActif}
                    className={`flex-1 bg-SOREA-V1 text-white font-bold py-3 rounded-xl shadow-lg transition-all duration-300 text-center ${
                      !suivantActif ? "opacity-40 cursor-default" : "hover:scale-105 hover:shadow-xl cursor-pointer"
                    }`}
                    title={
                      !isPlaying
                        ? "Lance la lecture pour utiliser le bouton Suivant"
                        : microActive
                          ? "Micro activé : récite l'affirmation à voix haute (coupe le micro pour utiliser Suivant)"
                          : "Affirmation suivante"
                    }
                  >
                    Suivant
                  </button>

                  {/* Haut-parleur : coupé, s'active au clic (et inversement) ; coupé quand Suivant est désactivé */}
                  <button
                    type="button"
                    onClick={() => setVoixActive((v) => !v)}
                    disabled={!suivantActif}
                    className={`shrink-0 transition-transform duration-300 ${
                      suivantActif ? "hover:scale-110 cursor-pointer" : "opacity-70 cursor-default"
                    }`}
                    title={voixAffichee ? "Lecture à voix haute activée" : "Lecture à voix haute coupée"}
                    aria-pressed={voixAffichee}
                  >
                    <img
                      src={voixAffichee ? "/image_icone/HautParleur_active.svg" : "/image_icone/HautParleur_desactive.svg"}
                      alt={voixAffichee ? "Voix activée" : "Voix désactivée"}
                      className="w-9 h-9"
                    />
                  </button>
                </div>

              </div>

              {/* Boucle activée : petite fenêtre au-dessus de la carte de contrôle */}
              {bulleBoucle && (
                <div className="absolute left-[440px] w-[300px] z-40" style={{ bottom: "calc(50% + 162px)" }}>
                  <BulleBoucle
                    quoi="tes affirmations"
                    filRouge={bulleBoucle.filRouge}
                    onFermer={() => setBulleBoucle(null)}
                  />
                </div>
              )}

              {/* Mention de protection des données, placée sous la carte de contrôle, visible dès que la caméra est active */}
              {cameraActive && (
                <p
                  className="absolute left-[440px] w-[300px] z-30 text-xs text-gray-400 text-center flex items-start justify-center gap-1.5"
                  style={{ top: "calc(50% + 174px)" }}
                >
                  <img src="/image_icone/ClosedPadlockG1.svg" alt="Cadenas" className="w-3.5 h-3.5 inline-block shrink-0 mt-0.5" />
                  <span>Ta caméra sert uniquement à t&apos;afficher en direct dans le miroir. Rien n&apos;est enregistré ni partagé.</span>
                </p>
              )}

              {/* Affirmation superposée sur le miroir (reste affichée pendant le chargement de la suivante) */}
              {affirmation && (
                <div
                  className="absolute z-20 text-center text-white text-sm font-medium rounded-[4px]"
                  style={{
                    width: "210px",
                    top: cameraActive ? "72%" : "50%",
                    left: "49.5%",
                    transform: "translate(-50%, -50%)",
                    backgroundColor: "rgba(33, 33, 33, 0.5)",
                    padding: "10px 25px",
                  }}
                >
                  {/* Karaoké : chaque mot dit passe en turquoise avec un « pop » ; le ✓ en dernier */}
                  <style>{`@keyframes soreaKaraokePop {
                    0% { transform: scale(1); text-shadow: none; }
                    40% { transform: scale(1.18); text-shadow: 0 0 10px ${COULEUR_KARAOKE}; }
                    100% { transform: scale(1); text-shadow: 0 0 4px ${COULEUR_KARAOKE}80; }
                  }`}</style>
                  {decoupage.check && (
                    <span
                      className="inline-block"
                      style={{
                        color: checkAllume ? COULEUR_KARAOKE : undefined,
                        transition: `color ${DUREE_POP}ms ease-out`,
                        animation: checkAllume ? `soreaKaraokePop ${DUREE_POP}ms ease-out both` : undefined,
                      }}
                    >
                      {decoupage.check}
                    </span>
                  )}
                  {decoupage.mots.map((m, k) => {
                    const allume = k < motsAllumes;
                    // Espaces et ponctuation avant le mot : de la couleur du mot précédent
                    const avant = decoupage.lettres.slice(k === 0 ? 0 : decoupage.mots[k - 1].fin, m.debut).join("");
                    return (
                      <span key={k}>
                        <span
                          style={{
                            color: k > 0 && k - 1 < motsAllumes ? COULEUR_KARAOKE : undefined,
                            transition: `color ${DUREE_POP}ms ease-out`,
                          }}
                        >
                          {avant}
                        </span>
                        <span
                          className="inline-block"
                          style={{
                            color: allume ? COULEUR_KARAOKE : undefined,
                            transition: `color ${DUREE_POP}ms ease-out`,
                            animation: allume ? `soreaKaraokePop ${DUREE_POP}ms ease-out both` : undefined,
                          }}
                        >
                          {decoupage.lettres.slice(m.debut, m.fin).join("")}
                        </span>
                      </span>
                    );
                  })}
                  {/* Ponctuation finale (point…) : allumée avec le dernier mot */}
                  <span
                    style={{
                      color: decoupage.mots.length > 0 && motsAllumes >= decoupage.mots.length ? COULEUR_KARAOKE : undefined,
                      transition: `color ${DUREE_POP}ms ease-out`,
                    }}
                  >
                    {decoupage.lettres.slice(decoupage.mots.length ? decoupage.mots[decoupage.mots.length - 1].fin : 0).join("")}
                  </span>
                </div>
              )}
            </div>

            {/* Micro impossible à activer : explication */}
            {erreurMicro && (
              <div className="max-w-[400px] text-center bg-red-50 border border-red-300 text-[var(--color-SOREA-Red)] text-sm font-medium px-4 py-3 rounded-2xl">
                {erreurMicro}
              </div>
            )}

            {/* Consigne sous le miroir */}
            {affirmation && (
              <div className="flex items-center gap-2 px-4 py-1.5 bg-purple-100 text-SOREA-V1 rounded-full text-sm font-semibold">
                <span className="w-2 h-2 rounded-full bg-SOREA-V1"></span>
                {microActive 
                  ? (isListening ? "Répète à haute voix pour passer à la suivante..." : "Micro en attente...")
                  : "Clique sur « Suivant » pour passer à la phrase suivante"}
              </div>
            )}

          </div>
        </div>
        
      </main>
      </ZoneReservee>

      {/* FOOTER */}
      <Footer />
      {/* Composant pour afficher la modale au clic sur "Personnalisées" */}
      <AffirmationGallery externalIsOpen={isCustomModalOpen} setExternalIsOpen={setIsCustomModalOpen} />

      {/* Fin de la séance (sans boucle, après la dernière affirmation) */}
      {felicitations !== null && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          style={{ zIndex: 100001 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="miroir-fin-titre"
        >
          <div className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-6 sm:p-8 text-center">
            <h2 id="miroir-fin-titre" className="text-2xl font-bold text-[var(--color-SOREA-V1)]">
              Séance terminée
            </h2>
            <p className="text-gray-700 mt-3">
              Tu as parcouru {felicitations} affirmation{felicitations > 1 ? "s" : ""}. Prends un instant pour
              ressentir ce que ces mots t&apos;apportent, puis recommence quand tu veux.
            </p>
            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => setFelicitations(null)}
                className="flex-1 rounded-2xl border border-SOREA-V1 text-SOREA-V1 font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => {
                  setFelicitations(null);
                  togglePlayPause();
                }}
                className="flex-1 rounded-2xl bg-SOREA-V1 text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
              >
                Recommencer
              </button>
            </div>
          </div>
        </div>
      )}

      <MessageSorea message={message} onFermer={() => setMessage(null)} />

      {/* MODALE DE PAIEMENT DE LA BOUTIQUE SI UN FAVORI BOUTIQUE EST LANCÉ */}
      {selectedBoutiqueCard && (
        <AffirmationPayment
          isOpen={!!selectedBoutiqueCard}
          onClose={() => setSelectedBoutiqueCard(null)}
          data={{
            id: selectedBoutiqueCard.id,
            title: selectedBoutiqueCard.title,
            quotes: selectedBoutiqueCard.text ? selectedBoutiqueCard.text.split("\n").filter((l: string) => l.trim().length > 0).slice(0, 2) : [],
            totalQuotesCount: selectedBoutiqueCard.text ? selectedBoutiqueCard.text.split("\n").filter((l: string) => l.trim().length > 0).length : 1,
            description: selectedBoutiqueCard.description || "Un ensemble d'affirmations puissantes pour ton quotidien.",
            price: selectedBoutiqueCard.price || 0.95,
            imageUrl: selectedBoutiqueCard.imageUrl || "/image_Design-SOREA/PaiementAffirmation.svg",
          }}
        />
      )}

{/* MODALE DE CONSIGNES DU MIROIR */}
      {consigne.visible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-xs animate-in fade-in duration-300">
          <div className="w-full max-w-lg mx-4 p-8 bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-purple-100 flex flex-col items-center relative animate-in zoom-in-95 duration-300">
            
            {instructionStep === 1 ? (
              <>
                <p className="text-center text-[#4b3b5c] text-xl font-bold mb-2">
                  Miroir mon beau miroir
                </p>
                <p className="text-gray-600 text-base mb-8 mt-3 text-center">
                  Affirme-toi chaque jour face à ton miroir virtuel. Répète des phrases positives à haute voix pour renforcer ta confiance et cultiver ta lumière intérieure.
                </p>
                
                <div className="flex w-full justify-center">
                  <button 
                    onClick={() => setInstructionStep(2)}
                    className="px-8 py-2.5 bg-SOREA-V1 text-white font-bold rounded-full hover:bg-[#7a3be6] transition-colors shadow-md text-sm cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-center text-[#4b3b5c] text-xl font-bold mb-2">
                  Comment jouer ?
                </p>
                <p className="text-gray-600 text-base mb-8 mt-3 text-center">
                  Clique sur <strong>Play</strong> pour démarrer l'expérience. Tu peux répéter tes affirmations grâce au <b>Micro intelligent</b> ou utiliser le bouton <b>Suivant</b> pour faire défiler tes reflets manuellement.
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
              </>
            )}

          </div>
        </div>
      )}

    </div>
  );
  
}