"use client";

import React, { useRef, useState, useEffect } from "react";
import { getFavoriWheel, setFavoriWheel, WheelCategory } from "../lib/favorites-store";
import { fetchCurrentPhase } from "../lib/cyclePhase";
import { getCycleNutritionThemesForPhase } from "../lib/WheelCycleNutrition";
import { Phase } from "../lib/affirmations";
import CarteDefi from "./CarteDefi";
import AuthRequiredModal from "./AuthRequiredModal";
import { createPortal } from "react-dom";
import { compteWS, jourWS, pousserWS, verrouDuJour } from "../lib/wheelSpinnerServeur";

interface WheelSpinnerNutritionProps {
  mode?: "default" | "cycle";
  onOpenPayment?: () => void;
}

// Thèmes de la roue (aussi lus par le calendrier pour afficher la card d'un défi de la Todo-List)
export const themesData = [
  {
    name: "Nourrir mon corps",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Nourrir_mon_corps.svg",
    desc: "Plongez au plus profond de vos pensées pour mieux vous comprendre.",
    objectifs: [
      "Évite de t'éparpiller, concentre-toi sur tes réponses.",
    ],
    defis: [
      "Nourrir mon corps 1",
      "Nourrir mon corps 2",
      "Nourrir mon corps 3",
      "Nourrir mon corps 4",
      "Nourrir mon corps 5",
      "Nourrir mon corps 6",
      "Nourrir mon corps 7",
      "Nourrir mon corps 8",
      "Nourrir mon corps 9",
      "Nourrir mon corps 10",
      "Nourrir mon corps 11",
      "Nourrir mon corps 12",
      "Nourrir mon corps 13",
      "Nourrir mon corps 14",
      "Nourrir mon corps 15",
      "Nourrir mon corps 16",
      "Nourrir mon corps 17",
      "Nourrir mon corps 18",
      "Nourrir mon corps 19",
      "Nourrir mon corps 20",
      "Nourrir mon corps 21",
      "Nourrir mon corps 22",
      "Nourrir mon corps 23",
      "Nourrir mon corps 24",
      "Nourrir mon corps 25",
      "Nourrir mon corps 26",
      "Nourrir mon corps 27",
      "Nourrir mon corps 28",
      "Nourrir mon corps 29",
      "Nourrir mon corps 30",
      "Nourrir mon corps 31",
      "Nourrir mon corps 32",
      "Nourrir mon corps 33",
      "Nourrir mon corps 34",
      "Nourrir mon corps 35",
      "Nourrir mon corps 36",
      "Nourrir mon corps 37"
    ]
  },
  {
    name: "Équilibre & harmonie",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Équilibre_&_harmonie.svg",
    desc: "Célébrez les petites victoires et les bonheurs quotidiens.",
    objectifs: [
      "Ouvre ton cœur aux cadeaux simples de la vie.",
    ],
    defis: [
      "Équilibre & harmonie 1",
      "Équilibre & harmonie 2",
      "Équilibre & harmonie 3",
      "Équilibre & harmonie 4",
      "Équilibre & harmonie 5",
      "Équilibre & harmonie 6",
      "Équilibre & harmonie 7",
      "Équilibre & harmonie 8",
      "Équilibre & harmonie 9",
      "Équilibre & harmonie 10",
      "Équilibre & harmonie 11",
      "Équilibre & harmonie 12",
      "Équilibre & harmonie 13",
      "Équilibre & harmonie 14",
      "Équilibre & harmonie 15",
      "Équilibre & harmonie 16",
      "Équilibre & harmonie 17",
      "Équilibre & harmonie 18",
      "Équilibre & harmonie 19",
      "Équilibre & harmonie 20",
      "Équilibre & harmonie 21",
      "Équilibre & harmonie 22",
      "Équilibre & harmonie 23",
      "Équilibre & harmonie 24",
      "Équilibre & harmonie 25",
      "Équilibre & harmonie 26",
      "Équilibre & harmonie 27",
      "Équilibre & harmonie 28",
      "Équilibre & harmonie 29",
      "Équilibre & harmonie 30",
      "Équilibre & harmonie 31",
      "Équilibre & harmonie 32",
      "Équilibre & harmonie 33",
      "Équilibre & harmonie 34",
      "Équilibre & harmonie 35",
      "Équilibre & harmonie 36",
      "Équilibre & harmonie 37"
    ]
  },
  {
    name: "Hydratation consciente",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Hydratation_consciente.svg",
    desc: "Vivez l'instant présent sans jugement.",
    objectifs: [
      "Reste ancré ici et maintenant.",
    ],
    defis: [
      "Hydratation consciente 1",
      "Hydratation consciente 2",
      "Hydratation consciente 3",
      "Hydratation consciente 4",
      "Hydratation consciente 5",
      "Hydratation consciente 6",
      "Hydratation consciente 7",
      "Hydratation consciente 8",
      "Hydratation consciente 9",
      "Hydratation consciente 10",
      "Hydratation consciente 11",
      "Hydratation consciente 12",
      "Hydratation consciente 13",
      "Hydratation consciente 14",
      "Hydratation consciente 15",
      "Hydratation consciente 16",
      "Hydratation consciente 17",
      "Hydratation consciente 18",
      "Hydratation consciente 19",
      "Hydratation consciente 20",
      "Hydratation consciente 21",
      "Hydratation consciente 22",
      "Hydratation consciente 23",
      "Hydratation consciente 24",
      "Hydratation consciente 25",
      "Hydratation consciente 26",
      "Hydratation consciente 27",
      "Hydratation consciente 28",
      "Hydratation consciente 29",
      "Hydratation consciente 30",
      "Hydratation consciente 31",
      "Hydratation consciente 32",
      "Hydratation consciente 33",
      "Hydratation consciente 34",
      "Hydratation consciente 35",
      "Hydratation consciente 36",
      "Hydratation consciente 37"
    ]
  },
  {
    name: "Énergie & vitalité",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Énergie_&_vitalité.svg",
    desc: "Accueillez et comprenez le message derrière chaque émotion.",
    objectifs: [
      "Nomme précisément ce que tu ressens.",
    ],
    defis: [
      "Énergie & vitalité 1",
      "Énergie & vitalité 2",
      "Énergie & vitalité 3",
      "Énergie & vitalité 4",
      "Énergie & vitalité 5",
      "Énergie & vitalité 6",
      "Énergie & vitalité 7",
      "Énergie & vitalité 8",
      "Énergie & vitalité 9",
      "Énergie & vitalité 10",
      "Énergie & vitalité 11",
      "Énergie & vitalité 12",
      "Énergie & vitalité 13",
      "Énergie & vitalité 14",
      "Énergie & vitalité 15",
      "Énergie & vitalité 16",
      "Énergie & vitalité 17",
      "Énergie & vitalité 18",
      "Énergie & vitalité 19",
      "Énergie & vitalité 20",
      "Énergie & vitalité 21",
      "Énergie & vitalité 22",
      "Énergie & vitalité 23",
      "Énergie & vitalité 24",
      "Énergie & vitalité 25",
      "Énergie & vitalité 26",
      "Énergie & vitalité 27",
      "Énergie & vitalité 28",
      "Énergie & vitalité 29",
      "Énergie & vitalité 30",
      "Énergie & vitalité 31",
      "Énergie & vitalité 32",
      "Énergie & vitalité 33",
      "Énergie & vitalité 34",
      "Énergie & vitalité 35",
      "Énergie & vitalité 36",
      "Énergie & vitalité 37"
    ]
  },
  {
    name: "Couleurs dans l'assiette",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Couleurs_dans_l'assiette.svg",
    desc: "Osez sortir de votre zone de confort pas à pas.",
    objectifs: [
      "Passe à l'action sans chercher la perfection.",
    ],
    defis: [
      "Couleurs dans l'assiette 1",
      "Couleurs dans l'assiette 2",
      "Couleurs dans l'assiette 3",
      "Couleurs dans l'assiette 4",
      "Couleurs dans l'assiette 5",
      "Couleurs dans l'assiette 6",
      "Couleurs dans l'assiette 7",
      "Couleurs dans l'assiette 8",
      "Couleurs dans l'assiette 9",
      "Couleurs dans l'assiette 10",
      "Couleurs dans l'assiette 11",
      "Couleurs dans l'assiette 12",
      "Couleurs dans l'assiette 13",
      "Couleurs dans l'assiette 14",
      "Couleurs dans l'assiette 15",
      "Couleurs dans l'assiette 16",
      "Couleurs dans l'assiette 17",
      "Couleurs dans l'assiette 18",
      "Couleurs dans l'assiette 19",
      "Couleurs dans l'assiette 20",
      "Couleurs dans l'assiette 21",
      "Couleurs dans l'assiette 22",
      "Couleurs dans l'assiette 23",
      "Couleurs dans l'assiette 24",
      "Couleurs dans l'assiette 25",
      "Couleurs dans l'assiette 26",
      "Couleurs dans l'assiette 27",
      "Couleurs dans l'assiette 28",
      "Couleurs dans l'assiette 29",
      "Couleurs dans l'assiette 30",
      "Couleurs dans l'assiette 31",
      "Couleurs dans l'assiette 32",
      "Couleurs dans l'assiette 33",
      "Couleurs dans l'assiette 34",
      "Couleurs dans l'assiette 35",
      "Couleurs dans l'assiette 36",
      "Couleurs dans l'assiette 37"
    ]
  },
  {
    name: "Savourer l'instant",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Savourer_l'instant.svg",
    desc: "Canalisez votre énergie et gérez vos impulsions.",
    objectifs: [
      "Garde ton calme face aux imprévus.",
    ],
    defis: [
      "Savourer l'instant 1",
      "Savourer l'instant 2",
      "Savourer l'instant 3",
      "Savourer l'instant 4",
      "Savourer l'instant 5",
      "Savourer l'instant 6",
      "Savourer l'instant 7",
      "Savourer l'instant 8",
      "Savourer l'instant 9",
      "Savourer l'instant 10",
      "Savourer l'instant 11",
      "Savourer l'instant 12",
      "Savourer l'instant 13",
      "Savourer l'instant 14",
      "Savourer l'instant 15",
      "Savourer l'instant 16",
      "Savourer l'instant 17",
      "Savourer l'instant 18",
      "Savourer l'instant 19",
      "Savourer l'instant 20",
      "Savourer l'instant 21",
      "Savourer l'instant 22",
      "Savourer l'instant 23",
      "Savourer l'instant 24",
      "Savourer l'instant 25",
      "Savourer l'instant 26",
      "Savourer l'instant 27",
      "Savourer l'instant 28",
      "Savourer l'instant 29",
      "Savourer l'instant 30",
      "Savourer l'instant 31",
      "Savourer l'instant 32",
      "Savourer l'instant 33",
      "Savourer l'instant 34",
      "Savourer l'instant 35",
      "Savourer l'instant 36",
      "Savourer l'instant 37"
    ]
  },
  {
    name: "Saveurs du monde",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Saveurs_du_monde.svg",
    desc: "Nourrissez votre esprit de positif et de créativité.",
    objectifs: [
      "Laisse libre cours à ton imagination.",
    ],
    defis: [
      "Saveurs du monde 1",
      "Saveurs du monde 2",
      "Saveurs du monde 3",
      "Saveurs du monde 4",
      "Saveurs du monde 5",
      "Saveurs du monde 6",
      "Saveurs du monde 7",
      "Saveurs du monde 8",
      "Saveurs du monde 9",
      "Saveurs du monde 10",
      "Saveurs du monde 11",
      "Saveurs du monde 12",
      "Saveurs du monde 13",
      "Saveurs du monde 14",
      "Saveurs du monde 15",
      "Saveurs du monde 16",
      "Saveurs du monde 17",
      "Saveurs du monde 18",
      "Saveurs du monde 19",
      "Saveurs du monde 20",
      "Saveurs du monde 21",
      "Saveurs du monde 22",
      "Saveurs du monde 23",
      "Saveurs du monde 24",
      "Saveurs du monde 25",
      "Saveurs du monde 26",
      "Saveurs du monde 27",
      "Saveurs du monde 28",
      "Saveurs du monde 29",
      "Saveurs du monde 30",
      "Saveurs du monde 31",
      "Saveurs du monde 32",
      "Saveurs du monde 33",
      "Saveurs du monde 34",
      "Saveurs du monde 35",
      "Saveurs du monde 36",
      "Saveurs du monde 37"
    ]
  },
  {
    name: "Digestion sereine",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Digestion_sereine.svg",
    desc: "Prenez du temps pour écouter vos besoins fondamentaux.",
    objectifs: [
      "Accorde-toi un moment de douceur mérité.",
    ],
    defis: [
      "Digestion sereine 1",
      "Digestion sereine 2",
      "Digestion sereine 3",
      "Digestion sereine 4",
      "Digestion sereine 5",
      "Digestion sereine 6",
      "Digestion sereine 7",
      "Digestion sereine 8",
      "Digestion sereine 9",
      "Digestion sereine 10",
      "Digestion sereine 11",
      "Digestion sereine 12",
      "Digestion sereine 13",
      "Digestion sereine 14",
      "Digestion sereine 15",
      "Digestion sereine 16",
      "Digestion sereine 17",
      "Digestion sereine 18",
      "Digestion sereine 19",
      "Digestion sereine 20",
      "Digestion sereine 21",
      "Digestion sereine 22",
      "Digestion sereine 23",
      "Digestion sereine 24",
      "Digestion sereine 25",
      "Digestion sereine 26",
      "Digestion sereine 27",
      "Digestion sereine 28",
      "Digestion sereine 29",
      "Digestion sereine 30",
      "Digestion sereine 31",
      "Digestion sereine 32",
      "Digestion sereine 33",
      "Digestion sereine 34",
      "Digestion sereine 35",
      "Digestion sereine 36",
      "Digestion sereine 37"
    ]
  },
  {
    name: "Mon assiette intelligente",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Mon_assiette_intelligente.svg",
    desc: "Clarifiez vos rêves et planifiez l'avenir en toute sérénité.",
    objectifs: [
      "Évite de t'éparpiller et choisis la priorité absolue du moment.",
    ],
    defis: [
      "Mon assiette intelligente 1",
      "Mon assiette intelligente 2",
      "Mon assiette intelligente 3",
      "Mon assiette intelligente 4",
      "Mon assiette intelligente 5",
      "Mon assiette intelligente 6",
      "Mon assiette intelligente 7",
      "Mon assiette intelligente 8",
      "Mon assiette intelligente 9",
      "Mon assiette intelligente 10",
      "Mon assiette intelligente 11",
      "Mon assiette intelligente 12",
      "Mon assiette intelligente 13",
      "Mon assiette intelligente 14",
      "Mon assiette intelligente 15",
      "Mon assiette intelligente 16",
      "Mon assiette intelligente 17",
      "Mon assiette intelligente 18",
      "Mon assiette intelligente 19",
      "Mon assiette intelligente 20",
      "Mon assiette intelligente 21",
      "Mon assiette intelligente 22",
      "Mon assiette intelligente 23",
      "Mon assiette intelligente 24",
      "Mon assiette intelligente 25",
      "Mon assiette intelligente 26",
      "Mon assiette intelligente 27",
      "Mon assiette intelligente 28",
      "Mon assiette intelligente 29",
      "Mon assiette intelligente 30",
      "Mon assiette intelligente 31",
      "Mon assiette intelligente 32",
      "Mon assiette intelligente 33",
      "Mon assiette intelligente 34",
      "Mon assiette intelligente 35",
      "Mon assiette intelligente 36",
      "Mon assiette intelligente 37"
    ]
  },
  {
    name: "Relation alimentaire",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Relation_alimentaire.svg",
    desc: "Libérez-vous du contrôle et acceptez le flux de la vie.",
    objectifs: [
      "Accepte ce que tu ne peux pas changer.",
    ],
    defis: [
      "Relation alimentaire 1",
      "Relation alimentaire 2",
      "Relation alimentaire 3",
      "Relation alimentaire 4",
      "Relation alimentaire 5",
      "Relation alimentaire 6",
      "Relation alimentaire 7",
      "Relation alimentaire 8",
      "Relation alimentaire 9",
      "Relation alimentaire 10",
      "Relation alimentaire 11",
      "Relation alimentaire 12",
      "Relation alimentaire 13",
      "Relation alimentaire 14",
      "Relation alimentaire 15",
      "Relation alimentaire 16",
      "Relation alimentaire 17",
      "Relation alimentaire 18",
      "Relation alimentaire 19",
      "Relation alimentaire 20",
      "Relation alimentaire 21",
      "Relation alimentaire 22",
      "Relation alimentaire 23",
      "Relation alimentaire 24",
      "Relation alimentaire 25",
      "Relation alimentaire 26",
      "Relation alimentaire 27",
      "Relation alimentaire 28",
      "Relation alimentaire 29",
      "Relation alimentaire 30",
      "Relation alimentaire 31",
      "Relation alimentaire 32",
      "Relation alimentaire 33",
      "Relation alimentaire 34",
      "Relation alimentaire 35",
      "Relation alimentaire 36",
      "Relation alimentaire 37"
    ]
  }
];

const raisonsIndisponibilite = [
  "J'ai du mal à me lancer aujourd'hui",
  "Ce défi ne correspond pas à mon énergie du moment",
];

// ============================================================================
// THÈMES DE COULEURS — couleurs Figma exactes
// ============================================================================
const THEMES = {
  pastel: {
    bgCarte: "var(--color-Blanc-Rose)",
    borderCarte: "var(--color-SOREA-R1)", //LED Rose
    bgBulle: "var(--color-Blanc-Rose)", // Cercle indicatif
    borderBulle: "var(--color-SOREA-R2)", //Bordure du cercle indicatif
    textAccent: "var(--color-SOREA-R1)",
    socle: "var(--color-Rose-feature)",
    socleText: "var(--color-SOREA-R2)",
    conic1: "var(--color-Blanc-Violet)",
    conic2: "var(--color-SOREA-R2)",
    pointerCenter: "var(--color-SOREA-R2)",
    pointerDot: "var(--color-SOREA-R1)",
    centerDot: "var(--color-Rose-feature)",
    btnPrimary: "#725D6E",
    btnPrimaryHover: "#5d4b5a",
  },
  pop: {
    bgCarte: "var(--color-Blanc-Rose)",
    borderCarte: "var(--color-SOREA-R1)", //LED Rose
    bgBulle: "var(--color-Blanc-Rose)", // Cercle indicatif
    borderBulle: "var(--color-SOREA-R2)", //Bordure du cercle indicatif
    textAccent: "var(--color-SOREA-R1)",
    socle: "var(--color-SOREA-R2)",
    socleText: "var(--color-SOREA-R2)",
    conic1: "var(--color-Blanc-Violet)",
    conic2: "var(--color-SOREA-R1)",
    pointerCenter: "var(--color-SOREA-R1)",
    pointerDot: "var(--color-SOREA-R1)",
    centerDot: "var(--color-SOREA-R2)",
    btnPrimary: "var(--color-Gris1-SOREA)",
    btnPrimaryHover: "#5d4b5a",
  }
};

// ============================================================================
// COMPOSANT
// ============================================================================
export default function WheelSpinnerNutrition({ mode = "default", onOpenPayment }: WheelSpinnerNutritionProps) {
  const [isFavori, setIsFavori] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // 🌟 État de la phase du cycle
  const [currentPhase, setCurrentPhase] = useState<Phase>("Printemps");
  useEffect(() => {
    fetchCurrentPhase().then(setCurrentPhase);
  }, []);
  
    const [themeActif, setThemeActif] = useState<'pastel' | 'pop'>('pastel');
    const [themeCharge, setThemeCharge] = useState(false);

    // Lecture du thème sauvegardé APRÈS le montage (évite le décalage serveur/navigateur)
    useEffect(() => {
      const themeSauvegarde = localStorage.getItem('soreaThemeActif_Nutrition');
      if (themeSauvegarde === 'pop' || themeSauvegarde === 'pastel') {
        setThemeActif(themeSauvegarde);
      }
      setThemeCharge(true);
    }, []);



  const [estEnTrainDeTourner, setEstEnTrainDeTourner] = useState(false);

  // Roue réservée aux comptes : même arrivée directement par l'adresse de la page (sans passer par
  // /Wheel-Spinner ou /challenge), elle ne tourne pas sans être connectée ; la fenêtre de connexion s'affiche
  const [estConnecte, setEstConnecte] = useState<boolean | null>(null);
  const [demanderConnexion, setDemanderConnexion] = useState(false);
  const idCompteRef = useRef<string | null>(null); // compte connecté (sa Todo-List reçoit les défis)
  useEffect(() => {
    let annule = false;
    fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user?.id) idCompteRef.current = String(data.user.id);
        if (!annule) setEstConnecte(!!data?.user);
      })
      .catch(() => {
        if (!annule) setEstConnecte(false);
      });
    return () => {
      annule = true;
    };
  }, []);
  const [afficherFenetreResultat, setAfficherFenetreResultat] = useState(false);
  const [resultatGagnant, setResultatGagnant] = useState<{
    name: string;
    iconPath: string;
    objectifs: string[];
    defiDuJour: string;
  } | null>(null);
  const [choixUtilisateur, setChoixUtilisateur] = useState<'attente' | 'oui' | 'non'>('attente');
  const [raisonSelectionnee, setRaisonSelectionnee] = useState("");
  const [raisonPersonnalisee, setRaisonPersonnalisee] = useState("");
  const [modePasEnParler, setModePasEnParler] = useState(false);

  // Mesures utilisées quand le formulaire « Je ne peux pas réaliser ce défi » remplace la carte du défi
  const carteRef = useRef<HTMLDivElement>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const [hauteurCarte, setHauteurCarte] = useState(0);
  const [hauteurColonne, setHauteurColonne] = useState(0);
  const ouvrirFormulaireRefus = () => {
    setHauteurCarte(carteRef.current?.offsetHeight ?? 0);
    setHauteurColonne(colonneRef.current?.offsetHeight ?? 0);
    setChoixUtilisateur('non');
  };

  // Vérification de la persistance du défi (état d'attente infini, ou roue bloquée jusqu'à minuit après validation)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('success') === 'true') {
        localStorage.removeItem('sorea_ws_nutrition_lock');
        // Le serveur vérifie auprès de Stripe que ce paiement a bien été réglé avant de débloquer la roue
        pousserWS("rejouer", { roue: "nutrition", sessionId: params.get('session_id') });
        setAfficherFenetreResultat(false);
        setResultatGagnant(null);
        setChoixUtilisateur('attente');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      // 1. Vérifier s'il y a un état d'attente en cours (bloqué à vie tant qu'on n'a pas validé)
      const savedPending = localStorage.getItem('sorea_ws_nutrition_pending');
      if (savedPending) {
        try {
          const parsedPending = JSON.parse(savedPending);
          if (parsedPending && parsedPending.resultat) {
            setResultatGagnant(parsedPending.resultat);
            setAfficherFenetreResultat(true);
            setChoixUtilisateur('attente');
            return;
          }
        } catch (e) {
          localStorage.removeItem('sorea_ws_nutrition_pending');
        }
      }

      // 2. Sinon, vérifier le blocage du jour (post-validation) : la roue se renouvelle à minuit
      const savedLock = localStorage.getItem('sorea_ws_nutrition_lock');
      if (savedLock) {
        try {
          const parsed = JSON.parse(savedLock);
          const now = Date.now();
          // Roue renouvelée le lendemain, à minuit : bloquée seulement le jour même du tirage
          const memeJour = verrouDuJour(parsed); // au fuseau du compte (même minuit que le serveur)

          if (memeJour && parsed.resultat) {
            setResultatGagnant(parsed.resultat);
            setAfficherFenetreResultat(true);
            setChoixUtilisateur('oui');
          } else {
            localStorage.removeItem('sorea_ws_nutrition_lock');
          }
        } catch (e) {
          localStorage.removeItem('sorea_ws_nutrition_lock');
        }
      }
    }
  }, []);

  // Vérification du blocage du jour pour la Nutrition (la roue se renouvelle à minuit)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('success') === 'true') {
        localStorage.removeItem('sorea_ws_nutrition_lock');
        // Le serveur vérifie auprès de Stripe que ce paiement a bien été réglé avant de débloquer la roue
        pousserWS("rejouer", { roue: "nutrition", sessionId: params.get('session_id') });
        setAfficherFenetreResultat(false);
        setResultatGagnant(null);
        setChoixUtilisateur('attente');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      const savedLock = localStorage.getItem('sorea_ws_nutrition_lock');
      if (savedLock) {
        try {
          const parsed = JSON.parse(savedLock);
          const now = Date.now();
          // Roue renouvelée le lendemain, à minuit : bloquée seulement le jour même du tirage
          const memeJour = verrouDuJour(parsed); // au fuseau du compte (même minuit que le serveur)

          if (memeJour && parsed.resultat) {
            setResultatGagnant(parsed.resultat);
            setAfficherFenetreResultat(true);
            setChoixUtilisateur('oui');
          } else {
            localStorage.removeItem('sorea_ws_nutrition_lock');
          }
        } catch (e) {
          localStorage.removeItem('sorea_ws_nutrition_lock');
        }
      }
    }
  }, []);

  

  const wheelGroupRef = useRef<HTMLDivElement>(null);
  const angleActuel = useRef(0);
  const idleRafRef = useRef<number | null>(null);

  const theme = THEMES[themeActif];

  // Thèmes dessinés sur la roue : ceux du mode choisi (en « Cycles menstruels », ceux de la phase en cours),
  // c'est-à-dire les mêmes que ceux du tirage. La roue a autant de cases que la liste a de thèmes.
  const themesRoue = mode === "cycle" ? getCycleNutritionThemesForPhase(currentPhase) : themesData;
  const nbCases = Math.max(1, themesRoue.length);
  const largeurCase = 360 / nbCases;
  const degradeRoue = Array.from(
    { length: nbCases },
    (_, i) => `${i % 2 === 0 ? theme.conic1 : theme.conic2} ${i * largeurCase}deg ${(i + 1) * largeurCase}deg`
  ).join(", ");

 useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    setIsFavori(getFavoriWheel() === "nutrition");
  }, []);

  const handleToggleFavori = () => {
    setFavoriWheel("nutrition" as WheelCategory);
    setIsFavori(true);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("favoriChange"));
    }
  };

  const basculerTheme = () => {
    const nouveauTheme = themeActif === 'pastel' ? 'pop' : 'pastel';
    setThemeActif(nouveauTheme);

    if (typeof window !== 'undefined') {
      localStorage.setItem('soreaThemeActif_Nutrition', nouveauTheme);
      pousserWS("couleur", { roue: "nutrition", couleur: nouveauTheme });
      window.dispatchEvent(new Event("themeChange_Nutrition"));
    }
  };

  useEffect(() => {
    if (estEnTrainDeTourner || afficherFenetreResultat) return;
    let derniereExecution: number | null = null;
    const rotationDeFond = (tempsActuel: number) => {
      if (!derniereExecution) derniereExecution = tempsActuel;
      const delta = tempsActuel - derniereExecution;
      derniereExecution = tempsActuel;
      angleActuel.current += 0.02 * delta;
      if (wheelGroupRef.current) {
        wheelGroupRef.current.style.transition = 'none';
        wheelGroupRef.current.style.transform = `rotate(${angleActuel.current}deg)`;
      }
      idleRafRef.current = requestAnimationFrame(rotationDeFond);
    };
    idleRafRef.current = requestAnimationFrame(rotationDeFond);
    return () => {
      if (idleRafRef.current) cancelAnimationFrame(idleRafRef.current);
    };
  }, [estEnTrainDeTourner, afficherFenetreResultat]);

  const tournerLaRoue = () => {
    if (estEnTrainDeTourner || afficherFenetreResultat) return;
    // Connexion pas encore vérifiée (la page vient de s'ouvrir) : le clic ne fait rien, plutôt que d'afficher
    // « Connecte-toi pour continuer » à une utilisatrice connectée
    if (estConnecte === null) return;
    // Pas connectée : pas de tirage, on invite à se connecter ou à s'inscrire
    if (!estConnecte) {
      setDemanderConnexion(true);
      return;
    }
    setEstEnTrainDeTourner(true);
    setAfficherFenetreResultat(false);
    setChoixUtilisateur('attente');
    setRaisonSelectionnee("");
    setRaisonPersonnalisee("");
    if (idleRafRef.current) cancelAnimationFrame(idleRafRef.current);

    // 🌟 Sélection dynamique des thèmes (Par défaut ou Cycles menstruels)
    const activeThemes = mode === "cycle" ? getCycleNutritionThemesForPhase(currentPhase) : themesData; // les thèmes dessinés sur la roue
    // Thème tiré au hasard parmi ceux pas encore sortis : aucun thème ne revient tant que tous ne sont pas
    // tombés (même d'un jour à l'autre). Puis un nouveau tour recommence, toujours au hasard, sans redonner
    // tout de suite le dernier thème sorti. Un suivi par mode (« Par défaut » / « Cycles menstruels »).
    const cleThemesSortis = `sorea_ws_nutrition_themes_sortis_${mode}`;
    let themesSortis: string[] = [];
    try {
      themesSortis = JSON.parse(localStorage.getItem(cleThemesSortis) || "[]");
    } catch {
      themesSortis = [];
    }
    const nomsActifs = activeThemes.map((t) => t.name);
    themesSortis = themesSortis.filter((n) => nomsActifs.includes(n)); // thèmes de la phase en cours seulement
    let indicesLibres = nomsActifs.map((_, i) => i).filter((i) => !themesSortis.includes(nomsActifs[i]));
    if (indicesLibres.length === 0) {
      const dernierTheme = themesSortis[themesSortis.length - 1];
      themesSortis = [];
      indicesLibres = nomsActifs.map((_, i) => i);
      if (indicesLibres.length > 1) indicesLibres = indicesLibres.filter((i) => nomsActifs[i] !== dernierTheme);
    }
    const sectorIndex = indicesLibres[Math.floor(Math.random() * indicesLibres.length)];
    localStorage.setItem(cleThemesSortis, JSON.stringify([...themesSortis, nomsActifs[sectorIndex]]));
    const angleSecteur = 360 - (sectorIndex * (360 / activeThemes.length)) - 180 / activeThemes.length; // milieu de la case
    const degresDeDepart = angleActuel.current;
    const moduloDepart = ((degresDeDepart % 360) + 360) % 360;
    let difference = angleSecteur - moduloDepart;
    if (difference <= 0) difference += 360;
    const toursSupplementaires = (5 + Math.floor(Math.random() * 3)) * 360;
    const angleFinal = degresDeDepart + difference + toursSupplementaires;

    if (wheelGroupRef.current) {
      wheelGroupRef.current.style.transition = 'transform 4s cubic-bezier(0.1, 0.8, 0.1, 1)';
      wheelGroupRef.current.style.transform = `rotate(${angleFinal}deg)`;
    }
    setTimeout(() => {
      setEstEnTrainDeTourner(false);
      angleActuel.current = angleFinal % 360;
      if (wheelGroupRef.current) {
        wheelGroupRef.current.style.transition = 'none';
        wheelGroupRef.current.style.transform = `rotate(${angleActuel.current}deg)`;
      }
      const themeGagnant = activeThemes[sectorIndex];

      // Gestion stricte des 10 défis uniques sans doublon
      const storageKey = `sorea_used_defis_nutrition_${themeGagnant.name}`;
      let usedIndices: number[] = [];
      if (typeof window !== 'undefined') {
        const savedUsed = localStorage.getItem(storageKey);
        if (savedUsed) {
          try {
            usedIndices = JSON.parse(savedUsed);
          } catch (e) {
            usedIndices = [];
          }
        }
      }

      // Tous les défis du thème peuvent sortir (chacun une fois par tour, sans doublon)
      const totalAvailable = themeGagnant.defis.length;
      let availableIndices: number[] = [];
      for (let i = 0; i < totalAvailable; i++) {
        if (!usedIndices.includes(i)) {
          availableIndices.push(i);
        }
      }

      if (availableIndices.length === 0) {
        const dernierSorti = usedIndices[usedIndices.length - 1];
        usedIndices = [];
        for (let i = 0; i < totalAvailable; i++) {
          availableIndices.push(i);
        }
        // Nouveau tour, toujours au hasard : le dernier défi du tour précédent ne ressort pas tout de suite
        if (availableIndices.length > 1) availableIndices = availableIndices.filter((i) => i !== dernierSorti);
      }

      const randomIndexInAvailable = Math.floor(Math.random() * availableIndices.length);
      const chosenIndex = availableIndices[randomIndexInAvailable];

      usedIndices.push(chosenIndex);
      if (typeof window !== 'undefined') {
        localStorage.setItem(storageKey, JSON.stringify(usedIndices));
      }

      const randomDefi = themeGagnant.defis[chosenIndex];
      const nouveauResultat = {
        name: themeGagnant.name,
        iconPath: themeGagnant.iconPath,
        objectifs: themeGagnant.objectifs,
        defiDuJour: randomDefi
      };
      setResultatGagnant(nouveauResultat);
      setAfficherFenetreResultat(true);

      // Sauvegarde immédiate de l'état d'attente (bloqué à vie tant qu'il n'y a pas de clic de validation)
      if (typeof window !== 'undefined') {
        localStorage.setItem(
          'sorea_ws_nutrition_pending',
          JSON.stringify({ resultat: nouveauResultat })
        );
        // Défi tiré : enregistré sur le compte (refusé par le serveur si la roue a déjà été jouée aujourd'hui)
        pousserWS("tirage", {
          roue: "nutrition",
          resultat: nouveauResultat,
          mode,
          themesSortis: JSON.parse(localStorage.getItem(cleThemesSortis) || "[]"),
          theme: themeGagnant.name,
          defisSortis: usedIndices,
        });
      }
    }, 4000);
  };

  const reinitialiserJeu = () => {
    if (typeof window !== 'undefined') {
      pousserWS("rejouer", { roue: "nutrition" });
      localStorage.removeItem('sorea_ws_nutrition_lock');
      localStorage.removeItem('sorea_ws_nutrition_pending');
    }
    setAfficherFenetreResultat(false);
    setResultatGagnant(null);
    setChoixUtilisateur('attente');
    setModePasEnParler(false);
  };

  return (
    <div className="w-full flex justify-center items-center relative pt-4 pb-0 gap-[100px]" style={{ fontFamily: "'Inter', sans-serif", opacity: themeCharge ? 1 : 0, transition: 'opacity 150ms ease' }}>

      {/* Sans compte : « Connecte-toi pour continuer » (la même fenêtre que sur /Wheel-Spinner), posée sur la page
          elle-même : la roue est dans un bloc réduit (scale), qui déformerait une fenêtre placée ici */}
      {demanderConnexion &&
        createPortal(<AuthRequiredModal isOpen onClose={() => setDemanderConnexion(false)} />, document.body)}

      {/* COLONNE CENTRALE : ROUE ET SOCLE GROUPÉS */}
      <div className="relative w-[340px] h-[460px] flex flex-col items-center justify-center transform scale-[1.35] origin-top">
        
        {/*MENU DÉROULANT EN HAUT À DROITE DE LA ROUE */}
        <div ref={menuRef} className="absolute top-0 right-[-30px] z-50">
          <div className="relative">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="flex items-center justify-center p-3.5 bg-white/95 backdrop-blur border border-purple-200 rounded-full shadow-lg hover:bg-white hover:scale-105 transition-all cursor-pointer"
            >
              <img 
                src="/image_icone/OutilDéroulant.svg" 
                alt="Outils" 
                className="w-6 h-6 object-contain" 
              />
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 mt-3 w-52 bg-white border border-purple-100 rounded-2xl shadow-xl p-2 flex flex-col gap-2 z-50">
                
                {/* Bouton Favoris */}
                <button
                  onClick={() => {
                    handleToggleFavori();
                  }}
                  className="flex items-center gap-5 w-full px-3.5 py-2.5 rounded-xl hover:bg-purple-50 transition-colors text-left cursor-pointer"
                >
                  <img 
                    src={isFavori ? "/image_icone/FavoritesYes.svg" : "/image_icone/FavoritesNo.svg"} 
                    alt="Favori" 
                    className="w-7 h-7 object-contain" 
                  />
                  <span className="text-sm font-bold text-[#592592]">
                    {isFavori ? "Roue Favorite" : "Mettre en favori"}
                  </span>
                </button>

                {/*Bouton Style / Couleur */}
                <button
                  onClick={() => {
                    basculerTheme();
                  }}
                  className="flex items-center gap-5 w-full px-3.5 py-2.5 rounded-xl hover:bg-purple-50 transition-colors text-left cursor-pointer"
                >
                  <img 
                    src="/image_icone/Palette-peinture_Stroke.svg" 
                    alt="Palette de style" 
                    className="w-7 h-7 object-contain" 
                  />
                  <span className="text-sm font-bold text-[#592592]">
                    {themeActif === 'pop' ? 'Pastel' : 'Pop'}
                  </span>
                </button>

              </div>
            )}
          </div>
        </div>
        {/*FIN DU MENU DÉROULANT */}

        {/* SOCLE INTÉGRÉ DANS LE GROUPE */}
        <div className="absolute top-[135px] left-1/2 -translate-x-1/2 flex flex-col items-center justify-center z-0">
          <div
            className="relative w-[161.93px] h-[311px] flex justify-center items-end pb-[10px] drop-shadow-[0px_38px_26px_rgba(0,0,0,0.25)] transition-colors duration-500"
            style={{ backgroundColor: theme.socle, clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)' }}
          >
            <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-transparent pointer-events-none"></div>
            <span
              className="text-[24px] font-[600] tracking-[10px] indent-[6px] drop-shadow-[0px_4px_4px_rgba(0,0,0,0.25)] transition-colors duration-500"
              style={{ color: theme.socleText, WebkitTextStroke: '2px var(--color-SOREA-R1)', paintOrder: 'stroke fill' }}
            >
              SOREA
            </span>
          </div>
          <div
            className="w-[210px] h-[35px] shadow-[inset_0px_5px_15px_rgba(0,0,0,0.25)] relative transition-colors duration-500"
            style={{ backgroundColor: theme.socle, clipPath: 'polygon(7% 0%, 93% 0%, 100% 100%, 0% 100%)' }}
          ></div>
        </div>

        {/* ROUE QUI TOURNE */}
        <div 
          className={`absolute top-[10px] left-1/2 -translate-x-1/2 w-[340px] h-[340px] flex justify-center items-center z-10 ${afficherFenetreResultat ? 'cursor-default' : 'cursor-pointer'}`} 
          onClick={tournerLaRoue}
        >
          <div className="w-[330px] h-[330px] relative flex justify-center items-center" style={{ transformStyle: 'preserve-3d' }}>
            <div
              className="absolute inset-0 rounded-full drop-shadow-[0px_8px_15px_#000000] pointer-events-none z-[2] transition-colors duration-500"
              style={{ background: `radial-gradient(circle, transparent 65%, ${theme.socle} 65%)`, transform: 'translateZ(2px)' }}
            ></div>

            <div
              ref={wheelGroupRef}
              className="absolute inset-0 flex justify-center items-center z-[3]"
              style={{ transformStyle: 'preserve-3d', willChange: 'transform' }}
            >
              <div
                className="absolute w-[330px] h-[330px] rounded-full flex justify-center items-center z-[1] transition-colors duration-500"
                style={{
                  transform: 'translateZ(1px)',
                  background: `conic-gradient(${degradeRoue})`
                }}
              >
                {themesRoue.map((themeObj, i) => (
                  <div
                    key={`icon-${i}`}
                    className="absolute w-[25px] h-[25px] flex justify-center items-center"
                    style={{ transform: `rotate(${i * largeurCase + largeurCase / 2}deg) translateY(-115px)` }}
                  >
                    <img src={themeObj.iconPath} alt={themeObj.name} className="w-full h-full object-contain" />
                  </div>
                ))}
              </div>

              {Array.from({ length: nbCases }).map((_, i) => {
                const isYellow = i % 2 === 0;
                return (
                  <div
                    key={`dot-${i}`}
                    className="absolute w-[8px] h-[8px] rounded-full z-[3] transition-colors duration-500"
                    style={{
                      background: isYellow ? 'radial-gradient(circle, #FFFFFF 0%, #FDCF5A 100%)' : `radial-gradient(circle, #FFFFFF 0%, ${theme.borderCarte} 100%)`,
                      transform: `rotate(${i * largeurCase}deg) translateY(-159px) translateZ(3px)`,
                      transformOrigin: 'center center'
                    }}
                  ></div>
                );
              })}
            </div>
          </div>

          <div className="absolute inset-0 z-[5] pointer-events-none">
            <div className="absolute top-[-10px] left-1/2 -translate-x-1/2 w-[37px] h-[50px] drop-shadow-[0px_4px_4px_rgba(0,0,0,0.25)] z-[5]">
              <svg className="w-full h-full block" viewBox="0 0 37 50" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="sorea-grad-dyn-nutr" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={theme.conic2} />
                    <stop offset="100%" stopColor={theme.conic1} />
                  </linearGradient>
                </defs>
                <path d="M18.5 0C8.28 0 0 8.28 0 18.5C0 29.5 18.5 50 18.5 50C18.5 50 37 29.5 37 18.5C37 8.28 28.72 0 18.5 0Z" fill="url(#sorea-grad-dyn-nutr)" />
              </svg>
              <div className="absolute top-[14px] left-1/2 -translate-x-1/2 -translate-y-1/2 flex justify-center items-center w-[16px] h-[16px]">
                <div
                  className="w-[16px] h-[16px] rounded-full flex justify-center items-center shadow-[inset_0px_4px_4px_rgba(0,0,0,0.25)] transition-colors duration-500"
                  style={{ backgroundColor: theme.pointerCenter }}
                >
                  <div
                    className="w-[8px] h-[8px] rounded-full transition-colors duration-500"
                    style={{ background: `radial-gradient(circle, #FFFFFF 0%, ${theme.pointerDot} 100%)` }}
                  ></div>
                </div>
              </div>
            </div>
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[21.99px] h-[21.99px] rounded-full z-[10] shadow-[inset_0px_5px_4px_rgba(75,85,99,0.70),_0px_0px_20px_rgba(0,0,0,1)] transition-colors duration-500"
              style={{ backgroundColor: theme.centerDot }}
            ></div>
          </div>
        </div>
      </div>

      {/* COLONNE DROITE : CARTE DÉFI + BOUTONS D'ACTION EN DESSOUS */}
      <div ref={colonneRef} style={choixUtilisateur === 'non' ? { minHeight: hauteurColonne } : undefined} className={`flex flex-col gap-[16px] w-[320px] ml-[130px] mt-[70px] transition-all duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${afficherFenetreResultat ? 'opacity-100 translate-x-0 pointer-events-auto' : 'opacity-0 translate-x-[40px] pointer-events-none'}`}>
        {/* LA CARTE DE DÉFI (composant commun, aussi affiché depuis la Todo-List du calendrier) */}
        <CarteDefi
          categorie="nutrition"
          carteRef={carteRef}
          masquee={choixUtilisateur === 'non'}
          iconPath={resultatGagnant?.iconPath}
          nom={resultatGagnant?.name}
          description={(themesRoue.find((t) => t.name === resultatGagnant?.name) ?? themesData.find((t) => t.name === resultatGagnant?.name))?.desc}
          defiDuJour={resultatGagnant?.defiDuJour}
          objectifs={resultatGagnant?.objectifs ?? []}
          fond={theme.bgCarte}
          bulle={theme.borderCarte}
        />

        {/* LES BOUTONS D'ACTION (PLACÉS JUSTE EN DESSOUS) */}
        <div
          className="flex flex-col gap-[12px] w-full justify-center"
          style={choixUtilisateur === 'non' ? { minHeight: hauteurCarte } : undefined}
        >
          {choixUtilisateur === 'attente' && (
            <>
              <button
                onClick={() => { 
                  if (resultatGagnant?.defiDuJour) {
                    const today = new Date();
                    const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
                    const todayKey = localToday.toISOString().split('T')[0];
                    
                    // Todo-List du compte connecté (celui reconnu par le serveur à l'ouverture de la roue) :
                    // jamais la liste d'un autre compte qui aurait servi sur ce navigateur
                    const compteConnecte = idCompteRef.current ?? compteWS();
                    const targetKey = compteConnecte ? `sorea_todos_${compteConnecte}` : 'sorea_todos_default';

                    const stored = localStorage.getItem(targetKey);
                    let todosObj = stored ? JSON.parse(stored) : {};
                    const currentTodos = todosObj[todayKey] || [];
                    const texteFormaté = `${resultatGagnant.name} : ${resultatGagnant.defiDuJour}`;
                    const exists = currentTodos.some((t: any) => t.text === texteFormaté);
                    if (!exists) {
                      todosObj[todayKey] = [
                        ...currentTodos,
                        { 
                          id: `${todayKey}-${Date.now()}`,
                          themeName: resultatGagnant.name, 
                          text: texteFormaté, 
                          completed: false, 
                          category: 'nutrition' 
                        }
                      ];
                      localStorage.setItem(targetKey, JSON.stringify(todosObj));
                      window.dispatchEvent(new Event('storage'));
                    }
                  }
                  if (typeof window !== 'undefined') {
                    localStorage.removeItem('sorea_ws_nutrition_pending'); // Supprime l'état d'attente infini
                    localStorage.setItem('sorea_has_notification', 'true');
                    localStorage.setItem('sorea_todo_notification', 'true');
                    window.dispatchEvent(new Event('sorea_notification_update'));

                    if (resultatGagnant) {
                      localStorage.setItem(
                        'sorea_ws_nutrition_lock',
                        JSON.stringify({
                          jour: jourWS(),
                          timestamp: Date.now(),
                          resultat: resultatGagnant,
                        })
                      );
                    }
                  }
                  setChoixUtilisateur('oui');
                  pousserWS("choix", { roue: "nutrition" }); // roue bloquée jusqu'à minuit sur le compte
                }}
                className="p-[16px] text-white rounded-[8px] text-[15px] font-[600] shadow-[0px_4px_10px_rgba(0,0,0,0.05)] transition-all border-none cursor-pointer w-full text-center"
                style={{ backgroundColor: theme.btnPrimary }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = theme.btnPrimaryHover}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = theme.btnPrimary}
              >
                C'est parti !
              </button>
              <button
                onClick={ouvrirFormulaireRefus}
                className="p-[16px] bg-[#B9B2B9] text-[#333] rounded-[8px] text-[15px] font-[600] shadow-[0px_4px_10px_rgba(0,0,0,0.05)] hover:bg-[#a59fa5] hover:-translate-y-[2px] transition-all border-none cursor-pointer w-full text-center"
              >
                Je ne peux pas le faire
              </button>
            </>
          )}

          {choixUtilisateur === 'oui' && (
            <button
              onClick={async () => {
                if (onOpenPayment) {
                  onOpenPayment();
                  return;
                }
                try {
                  const res = await fetch("/api/stripe", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      title: "Wheel-Spinner Nutrition",
                      price: "0.95",
                      type: "nutrition"
                    }),
                  });
                  const data = await res.json();
                  if (data.url) {
                    window.location.href = data.url;
                  }
                } catch (e) {
                  console.error("Erreur de redirection Stripe", e);
                }
              }}
              className="p-[16px] text-white rounded-[8px] text-[15px] font-[600] shadow-[0px_4px_10px_rgba(0,0,0,0.05)] transition-all border-none cursor-pointer w-full text-center"
              style={{ backgroundColor: theme.btnPrimary }}
              onMouseOver={(e) => e.currentTarget.style.backgroundColor = theme.btnPrimaryHover}
              onMouseOut={(e) => e.currentTarget.style.backgroundColor = theme.btnPrimary}
            >
              Rejouer
            </button>
          )}

          {choixUtilisateur === 'non' && (
            <div className="flex flex-col gap-3 text-left bg-white p-5 rounded-2xl shadow-sm border w-full" style={{ borderColor: theme.borderBulle }}>
              <label className="text-[#4b3b5c] text-[13px] font-semibold mb-1">Je ne peux pas réaliser ce défis parce que...</label>
              
              <textarea
                value={raisonPersonnalisee}
                onChange={(e) => {
                  setRaisonPersonnalisee(e.target.value);
                  if (e.target.value.trim().length > 0) {
                    setModePasEnParler(false);
                  }
                }}
                className="w-full border rounded-xl p-3 text-[13px] focus:outline-none resize-none mt-2"
                style={{ borderColor: theme.borderBulle }}
                rows={3}
                placeholder="Écris ici pourquoi tu ne peux pas le faire..."
              />

              <button
                onClick={() => {
                  if (modePasEnParler) {
                    setModePasEnParler(false);
                  } else {
                    setModePasEnParler(true);
                    setRaisonPersonnalisee("");
                  }
                }}
                type="button"
                className="w-full rounded-xl px-4 py-2.5 text-center text-[13px] font-semibold transition-all cursor-pointer shadow-sm"
                style={{
                  backgroundColor: modePasEnParler ? theme.bgBulle : 'white',
                  border: `1.5px solid ${modePasEnParler ? theme.borderCarte : theme.borderBulle}`,
                  color: '#4b3b5c'
                }}
              >
                Je ne souhaite pas en parler...
              </button>

              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => { setRaisonSelectionnee(""); setRaisonPersonnalisee(""); setModePasEnParler(false); setChoixUtilisateur('attente'); }}
                  className="flex-1 bg-gray-200 text-[#333] border-none rounded-full p-2 text-[14px] font-bold cursor-pointer hover:bg-gray-300 transition-colors text-center"
                >
                  Annuler
                </button>
                <button
                  onClick={() => { 
                    if (resultatGagnant?.defiDuJour) {
                      const today = new Date();
                      const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
                      const todayKey = localToday.toISOString().split('T')[0];
                      
                      const raisonTexte = modePasEnParler 
                        ? "Je ne peux pas réaliser ce défi" 
                        : raisonPersonnalisee.trim();
                      const texteFormaté = `${resultatGagnant.name} : ${raisonTexte}`;

                      // Todo-List du compte connecté (celui reconnu par le serveur à l'ouverture de la roue) :
                      // jamais la liste d'un autre compte qui aurait servi sur ce navigateur
                      const compteConnecte = idCompteRef.current ?? compteWS();
                      const targetKey = compteConnecte ? `sorea_todos_${compteConnecte}` : 'sorea_todos_default';

                      const stored = localStorage.getItem(targetKey);
                      let todosObj = stored ? JSON.parse(stored) : {};
                      const currentTodos = todosObj[todayKey] || [];
                      
                      const exists = currentTodos.some((t: any) => t.text === texteFormaté);
                      if (!exists) {
                        todosObj[todayKey] = [
                          ...currentTodos,
                          { 
                            id: `${todayKey}-${Date.now()}`,
                            themeName: resultatGagnant.name, 
                            text: texteFormaté, 
                            completed: false, 
                            category: 'nutrition', impossible: true /* « Je ne peux pas le faire » : reste dans la Todo-List, non cochable */, defi: resultatGagnant.defiDuJour /* défi d'origine, montré dans la card */ 
                          }
                        ];
                        localStorage.setItem(targetKey, JSON.stringify(todosObj));
                        window.dispatchEvent(new Event('storage'));
                        window.dispatchEvent(new Event('sorea_notification_update'));
                      }
                    }

                    if (typeof window !== 'undefined') {
                      localStorage.removeItem('sorea_ws_nutrition_pending'); // Supprime l'état d'attente infini
                      localStorage.setItem('sorea_has_notification', 'true');
                      localStorage.setItem('sorea_todo_notification', 'true');
                      window.dispatchEvent(new Event('sorea_notification_update'));

                      if (resultatGagnant) {
                        localStorage.setItem(
                          'sorea_ws_nutrition_lock',
                          JSON.stringify({
                            jour: jourWS(),
                            timestamp: Date.now(),
                            resultat: resultatGagnant,
                          })
                        );
                      }
                    }

                    setRaisonSelectionnee(""); 
                    setRaisonPersonnalisee(""); 
                    setModePasEnParler(false); 
                    setChoixUtilisateur('oui');
                    pousserWS("choix", { roue: "nutrition" }); // roue bloquée jusqu'à minuit sur le compte
                  }}
                  disabled={!modePasEnParler && raisonPersonnalisee.trim() === ""}
                  className={`flex-1 border-none rounded-full p-2 text-[14px] font-bold text-center transition-colors ${
                    !modePasEnParler && raisonPersonnalisee.trim() === ""
                      ? "bg-gray-300 text-gray-500 cursor-not-allowed opacity-60"
                      : "bg-[#4b3b5c] text-white cursor-pointer hover:bg-[#32273e]"
                  }`}
                >
                  Valider
                </button>
              </div>
            </div>
          )}
        </div>

      </div>

    </div>
  );
}