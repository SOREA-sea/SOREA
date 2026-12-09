"use client";

import React, { useRef, useState, useEffect } from "react";
import { getFavoriWheel, setFavoriWheel, WheelCategory } from "../lib/favorites-store";
import { fetchCurrentPhase } from "../lib/cyclePhase";
import { getCycleSportThemesForPhase } from "../lib/WheelCycleSport";
import { Phase } from "../lib/affirmations";
import CarteDefi from "./CarteDefi";
import AuthRequiredModal from "./AuthRequiredModal";
import { createPortal } from "react-dom";
import { compteWS, jourWS, pousserWS, verrouDuJour } from "../lib/wheelSpinnerServeur";

interface WheelSpinnerSportProps {
  mode?: "default" | "cycle";
  onOpenPayment?: () => void;
}

// Thèmes de la roue (aussi lus par le calendrier pour afficher la card d'un défi de la Todo-List)
export const themesData = [
  {
    name: "Ma force intérieure",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Force_intérieure.svg",
    desc: "Plongez au plus profond de vos pensées pour mieux vous comprendre.",
    objectifs: [
      "Évite de t'éparpiller, concentre-toi sur tes réponses.",
    ],
    defis: [
      "Ma force intérieure 1",
      "Ma force intérieure 2",
      "Ma force intérieure 3",
      "Ma force intérieure 4",
      "Ma force intérieure 5",
      "Ma force intérieure 6",
      "Ma force intérieure 7",
      "Ma force intérieure 8",
      "Ma force intérieure 9",
      "Ma force intérieure 10",
      "Ma force intérieure 11",
      "Ma force intérieure 12",
      "Ma force intérieure 13",
      "Ma force intérieure 14",
      "Ma force intérieure 15",
      "Ma force intérieure 16",
      "Ma force intérieure 17",
      "Ma force intérieure 18",
      "Ma force intérieure 19",
      "Ma force intérieure 20",
      "Ma force intérieure 21",
      "Ma force intérieure 22",
      "Ma force intérieure 23",
      "Ma force intérieure 24",
      "Ma force intérieure 25",
      "Ma force intérieure 26",
      "Ma force intérieure 27",
      "Ma force intérieure 28",
      "Ma force intérieure 29",
      "Ma force intérieure 30",
      "Ma force intérieure 31",
      "Ma force intérieure 32",
      "Ma force intérieure 33",
      "Ma force intérieure 34",
      "Ma force intérieure 35",
      "Ma force intérieure 36",
      "Ma force intérieure 37"
    ]
  },
  {
    name: "Équilibre corporel",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Équilibre_corporel.svg",
    desc: "Célébrez les petites victoires et les bonheurs quotidiens.",
    objectifs: [
      "Ouvre ton cœur aux cadeaux simples de la vie.",
    ],
    defis: [
      "Équilibre corporel 1",
      "Équilibre corporel 2",
      "Équilibre corporel 3",
      "Équilibre corporel 4",
      "Équilibre corporel 5",
      "Équilibre corporel 6",
      "Équilibre corporel 7",
      "Équilibre corporel 8",
      "Équilibre corporel 9",
      "Équilibre corporel 10",
      "Équilibre corporel 11",
      "Équilibre corporel 12",
      "Équilibre corporel 13",
      "Équilibre corporel 14",
      "Équilibre corporel 15",
      "Équilibre corporel 16",
      "Équilibre corporel 17",
      "Équilibre corporel 18",
      "Équilibre corporel 19",
      "Équilibre corporel 20",
      "Équilibre corporel 21",
      "Équilibre corporel 22",
      "Équilibre corporel 23",
      "Équilibre corporel 24",
      "Équilibre corporel 25",
      "Équilibre corporel 26",
      "Équilibre corporel 27",
      "Équilibre corporel 28",
      "Équilibre corporel 29",
      "Équilibre corporel 30",
      "Équilibre corporel 31",
      "Équilibre corporel 32",
      "Équilibre corporel 33",
      "Équilibre corporel 34",
      "Équilibre corporel 35",
      "Équilibre corporel 36",
      "Équilibre corporel 37"
    ]
  },
  {
    name: "Fluidité du corps",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Fluidité_du_corps.svg",
    desc: "Vivez l'instant présent sans jugement.",
    objectifs: [
      "Reste ancré ici et maintenant.",
    ],
    defis: [
      "Fluidité du corps 1",
      "Fluidité du corps 2",
      "Fluidité du corps 3",
      "Fluidité du corps 4",
      "Fluidité du corps 5",
      "Fluidité du corps 6",
      "Fluidité du corps 7",
      "Fluidité du corps 8",
      "Fluidité du corps 9",
      "Fluidité du corps 10",
      "Fluidité du corps 11",
      "Fluidité du corps 12",
      "Fluidité du corps 13",
      "Fluidité du corps 14",
      "Fluidité du corps 15",
      "Fluidité du corps 16",
      "Fluidité du corps 17",
      "Fluidité du corps 18",
      "Fluidité du corps 19",
      "Fluidité du corps 20",
      "Fluidité du corps 21",
      "Fluidité du corps 22",
      "Fluidité du corps 23",
      "Fluidité du corps 24",
      "Fluidité du corps 25",
      "Fluidité du corps 26",
      "Fluidité du corps 27",
      "Fluidité du corps 28",
      "Fluidité du corps 29",
      "Fluidité du corps 30",
      "Fluidité du corps 31",
      "Fluidité du corps 32",
      "Fluidité du corps 33",
      "Fluidité du corps 34",
      "Fluidité du corps 35",
      "Fluidité du corps 36",
      "Fluidité du corps 37"
    ]
  },
  {
    name: "Énergie & Motivation",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Énergie_&_Motivation.svg",
    desc: "Accueillez et comprenez le message derrière chaque émotion.",
    objectifs: [
      "Nomme précisément ce que tu ressens.",
    ],
    defis: [
      "Énergie & Motivation 1",
      "Énergie & Motivation 2",
      "Énergie & Motivation 3",
      "Énergie & Motivation 4",
      "Énergie & Motivation 5",
      "Énergie & Motivation 6",
      "Énergie & Motivation 7",
      "Énergie & Motivation 8",
      "Énergie & Motivation 9",
      "Énergie & Motivation 10",
      "Énergie & Motivation 11",
      "Énergie & Motivation 12",
      "Énergie & Motivation 13",
      "Énergie & Motivation 14",
      "Énergie & Motivation 15",
      "Énergie & Motivation 16",
      "Énergie & Motivation 17",
      "Énergie & Motivation 18",
      "Énergie & Motivation 19",
      "Énergie & Motivation 20",
      "Énergie & Motivation 21",
      "Énergie & Motivation 22",
      "Énergie & Motivation 23",
      "Énergie & Motivation 24",
      "Énergie & Motivation 25",
      "Énergie & Motivation 26",
      "Énergie & Motivation 27",
      "Énergie & Motivation 28",
      "Énergie & Motivation 29",
      "Énergie & Motivation 30",
      "Énergie & Motivation 31",
      "Énergie & Motivation 32",
      "Énergie & Motivation 33",
      "Énergie & Motivation 34",
      "Énergie & Motivation 35",
      "Énergie & Motivation 36",
      "Énergie & Motivation 37"
    ]
  },
  {
    name: "Écoute corporelle",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Écoute_corporelle.svg",
    desc: "Osez sortir de votre zone de confort pas à pas.",
    objectifs: [
      "Passe à l'action sans chercher la perfection.",
    ],
    defis: [
      "Écoute corporelle 1",
      "Écoute corporelle 2",
      "Écoute corporelle 3",
      "Écoute corporelle 4",
      "Écoute corporelle 5",
      "Écoute corporelle 6",
      "Écoute corporelle 7",
      "Écoute corporelle 8",
      "Écoute corporelle 9",
      "Écoute corporelle 10",
      "Écoute corporelle 11",
      "Écoute corporelle 12",
      "Écoute corporelle 13",
      "Écoute corporelle 14",
      "Écoute corporelle 15",
      "Écoute corporelle 16",
      "Écoute corporelle 17",
      "Écoute corporelle 18",
      "Écoute corporelle 19",
      "Écoute corporelle 20",
      "Écoute corporelle 21",
      "Écoute corporelle 22",
      "Écoute corporelle 23",
      "Écoute corporelle 24",
      "Écoute corporelle 25",
      "Écoute corporelle 26",
      "Écoute corporelle 27",
      "Écoute corporelle 28",
      "Écoute corporelle 29",
      "Écoute corporelle 30",
      "Écoute corporelle 31",
      "Écoute corporelle 32",
      "Écoute corporelle 33",
      "Écoute corporelle 34",
      "Écoute corporelle 35",
      "Écoute corporelle 36",
      "Écoute corporelle 37"
    ]
  },
  {
    name: "Récupération active",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Récupération_active.svg",
    desc: "Canalisez votre énergie et gérez vos impulsions.",
    objectifs: [
      "Garde ton calme face aux imprévus.",
    ],
    defis: [
      "Récupération active 1",
      "Récupération active 2",
      "Récupération active 3",
      "Récupération active 4",
      "Récupération active 5",
      "Récupération active 6",
      "Récupération active 7",
      "Récupération active 8",
      "Récupération active 9",
      "Récupération active 10",
      "Récupération active 11",
      "Récupération active 12",
      "Récupération active 13",
      "Récupération active 14",
      "Récupération active 15",
      "Récupération active 16",
      "Récupération active 17",
      "Récupération active 18",
      "Récupération active 19",
      "Récupération active 20",
      "Récupération active 21",
      "Récupération active 22",
      "Récupération active 23",
      "Récupération active 24",
      "Récupération active 25",
      "Récupération active 26",
      "Récupération active 27",
      "Récupération active 28",
      "Récupération active 29",
      "Récupération active 30",
      "Récupération active 31",
      "Récupération active 32",
      "Récupération active 33",
      "Récupération active 34",
      "Récupération active 35",
      "Récupération active 36",
      "Récupération active 37"
    ]
  },
  {
    name: "Le plaisir de bouger",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Le_plaisir_de_bouger.svg",
    desc: "Nourrissez votre esprit de positif et de créativité.",
    objectifs: [
      "Laisse libre cours à ton imagination.",
    ],
    defis: [
      "Le plaisir de bouger 1",
      "Le plaisir de bouger 2",
      "Le plaisir de bouger 3",
      "Le plaisir de bouger 4",
      "Le plaisir de bouger 5",
      "Le plaisir de bouger 6",
      "Le plaisir de bouger 7",
      "Le plaisir de bouger 8",
      "Le plaisir de bouger 9",
      "Le plaisir de bouger 10",
      "Le plaisir de bouger 11",
      "Le plaisir de bouger 12",
      "Le plaisir de bouger 13",
      "Le plaisir de bouger 14",
      "Le plaisir de bouger 15",
      "Le plaisir de bouger 16",
      "Le plaisir de bouger 17",
      "Le plaisir de bouger 18",
      "Le plaisir de bouger 19",
      "Le plaisir de bouger 20",
      "Le plaisir de bouger 21",
      "Le plaisir de bouger 22",
      "Le plaisir de bouger 23",
      "Le plaisir de bouger 24",
      "Le plaisir de bouger 25",
      "Le plaisir de bouger 26",
      "Le plaisir de bouger 27",
      "Le plaisir de bouger 28",
      "Le plaisir de bouger 29",
      "Le plaisir de bouger 30",
      "Le plaisir de bouger 31",
      "Le plaisir de bouger 32",
      "Le plaisir de bouger 33",
      "Le plaisir de bouger 34",
      "Le plaisir de bouger 35",
      "Le plaisir de bouger 36",
      "Le plaisir de bouger 37"
    ]
  },
  {
    name: "Oser se dépasser",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Oser_se_dépasser.svg",
    desc: "Prenez du temps pour écouter vos besoins fondamentaux.",
    objectifs: [
      "Accorde-toi un moment de douceur mérité.",
    ],
    defis: [
      "Oser se dépasser 1",
      "Oser se dépasser 2",
      "Oser se dépasser 3",
      "Oser se dépasser 4",
      "Oser se dépasser 5",
      "Oser se dépasser 6",
      "Oser se dépasser 7",
      "Oser se dépasser 8",
      "Oser se dépasser 9",
      "Oser se dépasser 10",
      "Oser se dépasser 11",
      "Oser se dépasser 12",
      "Oser se dépasser 13",
      "Oser se dépasser 14",
      "Oser se dépasser 15",
      "Oser se dépasser 16",
      "Oser se dépasser 17",
      "Oser se dépasser 18",
      "Oser se dépasser 19",
      "Oser se dépasser 20",
      "Oser se dépasser 21",
      "Oser se dépasser 22",
      "Oser se dépasser 23",
      "Oser se dépasser 24",
      "Oser se dépasser 25",
      "Oser se dépasser 26",
      "Oser se dépasser 27",
      "Oser se dépasser 28",
      "Oser se dépasser 29",
      "Oser se dépasser 30",
      "Oser se dépasser 31",
      "Oser se dépasser 32",
      "Oser se dépasser 33",
      "Oser se dépasser 34",
      "Oser se dépasser 35",
      "Oser se dépasser 36",
      "Oser se dépasser 37"
    ]
  },
  {
    name: "Mouvement & Régularité",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Mouvement_&_Régularité.svg",
    desc: "Clarifiez vos rêves et planifiez l'avenir en toute sérénité.",
    objectifs: [
      "Évite de t'éparpiller et choisis la priorité absolue du moment.",
    ],
    defis: [
      "Mouvement & Régularité 1",
      "Mouvement & Régularité 2",
      "Mouvement & Régularité 3",
      "Mouvement & Régularité 4",
      "Mouvement & Régularité 5",
      "Mouvement & Régularité 6",
      "Mouvement & Régularité 7",
      "Mouvement & Régularité 8",
      "Mouvement & Régularité 9",
      "Mouvement & Régularité 10",
      "Mouvement & Régularité 11",
      "Mouvement & Régularité 12",
      "Mouvement & Régularité 13",
      "Mouvement & Régularité 14",
      "Mouvement & Régularité 15",
      "Mouvement & Régularité 16",
      "Mouvement & Régularité 17",
      "Mouvement & Régularité 18",
      "Mouvement & Régularité 19",
      "Mouvement & Régularité 20",
      "Mouvement & Régularité 21",
      "Mouvement & Régularité 22",
      "Mouvement & Régularité 23",
      "Mouvement & Régularité 24",
      "Mouvement & Régularité 25",
      "Mouvement & Régularité 26",
      "Mouvement & Régularité 27",
      "Mouvement & Régularité 28",
      "Mouvement & Régularité 29",
      "Mouvement & Régularité 30",
      "Mouvement & Régularité 31",
      "Mouvement & Régularité 32",
      "Mouvement & Régularité 33",
      "Mouvement & Régularité 34",
      "Mouvement & Régularité 35",
      "Mouvement & Régularité 36",
      "Mouvement & Régularité 37"
    ]
  },
  {
    name: "Bien dans son corps",
    iconPath: "/image_Design-SOREA/image_Wheel-Spinner/Bien_dans_son_corps.svg",
    desc: "Libérez-vous du contrôle et acceptez le flux de la vie.",
    objectifs: [
      "Accepte ce que tu ne peux pas changer.",
    ],
    defis: [
      "Bien dans son corps 1",
      "Bien dans son corps 2",
      "Bien dans son corps 3",
      "Bien dans son corps 4",
      "Bien dans son corps 5",
      "Bien dans son corps 6",
      "Bien dans son corps 7",
      "Bien dans son corps 8",
      "Bien dans son corps 9",
      "Bien dans son corps 10",
      "Bien dans son corps 11",
      "Bien dans son corps 12",
      "Bien dans son corps 13",
      "Bien dans son corps 14",
      "Bien dans son corps 15",
      "Bien dans son corps 16",
      "Bien dans son corps 17",
      "Bien dans son corps 18",
      "Bien dans son corps 19",
      "Bien dans son corps 20",
      "Bien dans son corps 21",
      "Bien dans son corps 22",
      "Bien dans son corps 23",
      "Bien dans son corps 24",
      "Bien dans son corps 25",
      "Bien dans son corps 26",
      "Bien dans son corps 27",
      "Bien dans son corps 28",
      "Bien dans son corps 29",
      "Bien dans son corps 30",
      "Bien dans son corps 31",
      "Bien dans son corps 32",
      "Bien dans son corps 33",
      "Bien dans son corps 34",
      "Bien dans son corps 35",
      "Bien dans son corps 36",
      "Bien dans son corps 37"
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
    bgCarte: "var(--color-Blanc-Violet)",
    borderCarte: "var(--color-SOREA-B1)", //LED 
    bgBulle: "var(--color-Blanc-Violet)", // Cercle indicatif
    borderBulle: "var(--color-SOREA-B2)", //Bordure du cercle indicatif
    textAccent: "var(--color-SOREA-B1)",
    socle: "var(--color-SOREA-B2)",
    socleText: "var(--color-SOREA-B2)",
    conic1: "var(--color-Blanc-Violet)",
    conic2: "var(--color-SOREA-B2)",
    pointerCenter: "var(--color-SOREA-B2)",
    pointerDot: "var(--color-SOREA-B1)",
    centerDot: "var(--color-SOREA-B2)",
    btnPrimary: "var(--color-Gris1-SOREA)",
    btnPrimaryHover: "#5d4b5a",
  },
  pop: {
    bgCarte: "var(--color-Blanc-Violet)",
    borderCarte: "var(--color-SOREA-B1)", //LED
    bgBulle: "var(--color-Blanc-Violet)", // Cercle indicatif
    borderBulle: "var(--color-SOREA-B2)", //Bordure du cercle indicatif
    textAccent: "var(--color-SOREA-B1)",
    socle: "var(--color-Bleu-UX)",
    socleText: "var(--color-Bleu-UX)",
    conic1: "var(--color-Blanc-Violet)",
    conic2: "var(--color-SOREA-B1)",
    pointerCenter: "var(--color-SOREA-B1)",
    pointerDot: "var(--color-SOREA-B1)",
    centerDot: "var(--color-SOREA-B2)",
    btnPrimary: "var(--color-Gris1-SOREA)",
    btnPrimaryHover: "var(--color-Gris2-SOREA)",
  }
};

// ============================================================================
// COMPOSANT
// ============================================================================

export default function WheelSpinnerSport({ mode = "default", onOpenPayment }: WheelSpinnerSportProps) {
  const [isFavori, setIsFavori] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  
  // État de la phase du cycle
  const [currentPhase, setCurrentPhase] = useState<Phase>("Printemps");

  useEffect(() => {
    fetchCurrentPhase().then(setCurrentPhase);
  }, []);

    const [themeActif, setThemeActif] = useState<'pastel' | 'pop'>('pastel');
    const [themeCharge, setThemeCharge] = useState(false);

    // Lecture du thème sauvegardé APRÈS le montage (évite le décalage serveur/navigateur)
    useEffect(() => {
      const themeSauvegarde = localStorage.getItem('soreaThemeActif_Sport');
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
        localStorage.removeItem('sorea_ws_sport_lock');
        // Le serveur vérifie auprès de Stripe que ce paiement a bien été réglé avant de débloquer la roue
        pousserWS("rejouer", { roue: "sport", sessionId: params.get('session_id') });
        setAfficherFenetreResultat(false);
        setResultatGagnant(null);
        setChoixUtilisateur('attente');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      // 1. Vérifier s'il y a un état d'attente en cours (bloqué à vie tant qu'on n'a pas validé)
      const savedPending = localStorage.getItem('sorea_ws_sport_pending');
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
          localStorage.removeItem('sorea_ws_sport_pending');
        }
      }

      // 2. Sinon, vérifier le blocage du jour (post-validation) : la roue se renouvelle à minuit
      const savedLock = localStorage.getItem('sorea_ws_sport_lock');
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
            localStorage.removeItem('sorea_ws_sport_lock');
          }
        } catch (e) {
          localStorage.removeItem('sorea_ws_sport_lock');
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
  const themesRoue = mode === "cycle" ? getCycleSportThemesForPhase(currentPhase) : themesData;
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
    setIsFavori(getFavoriWheel() === "sport");
  }, []);

  const handleToggleFavori = () => {
    setFavoriWheel("sport" as WheelCategory);
    setIsFavori(true);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("favoriChange"));
    }
  };

  const basculerTheme = () => {
    const nouveauTheme = themeActif === 'pastel' ? 'pop' : 'pastel';
    setThemeActif(nouveauTheme);

    if (typeof window !== 'undefined') {
      localStorage.setItem('soreaThemeActif_Sport', nouveauTheme);
      pousserWS("couleur", { roue: "sport", couleur: nouveauTheme });
      window.dispatchEvent(new Event("themeChange_Sport"));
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

    // 🌟 Sélection dynamique selon le mode actif
    const activeThemes = mode === "cycle" ? getCycleSportThemesForPhase(currentPhase) : themesData; // les thèmes dessinés sur la roue

    // Thème tiré au hasard parmi ceux pas encore sortis : aucun thème ne revient tant que tous ne sont pas
    // tombés (même d'un jour à l'autre). Puis un nouveau tour recommence, toujours au hasard, sans redonner
    // tout de suite le dernier thème sorti. Un suivi par mode (« Par défaut » / « Cycles menstruels »).
    const cleThemesSortis = `sorea_ws_sport_themes_sortis_${mode}`;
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
      const storageKey = `sorea_used_defis_sport_${themeGagnant.name}`;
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
          'sorea_ws_sport_pending',
          JSON.stringify({ resultat: nouveauResultat })
        );
        // Défi tiré : enregistré sur le compte (refusé par le serveur si la roue a déjà été jouée aujourd'hui)
        pousserWS("tirage", {
          roue: "sport",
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
      pousserWS("rejouer", { roue: "sport" });
      localStorage.removeItem('sorea_ws_sport_lock');
      localStorage.removeItem('sorea_ws_sport_pending');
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
                
                {/*Bouton Favoris */}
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

                {/* Bouton Style / Couleur */}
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
              style={{ color: theme.socleText, WebkitTextStroke: '2px var(--color-SOREA-B1)', paintOrder: 'stroke fill' }}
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
                  <linearGradient id="sorea-grad-dyn-sport" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={theme.conic2} />
                    <stop offset="100%" stopColor={theme.conic1} />
                  </linearGradient>
                </defs>
                <path d="M18.5 0C8.28 0 0 8.28 0 18.5C0 29.5 18.5 50 18.5 50C18.5 50 37 29.5 37 18.5C37 8.28 28.72 0 18.5 0Z" fill="url(#sorea-grad-dyn-sport)" />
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
          categorie="sport"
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
                          category: 'sport' 
                        }
                      ];
                      localStorage.setItem(targetKey, JSON.stringify(todosObj));
                      window.dispatchEvent(new Event('storage'));
                    }
                  }
                  if (typeof window !== 'undefined') {
                    localStorage.removeItem('sorea_ws_sport_pending'); // Supprime l'état d'attente infini
                    localStorage.setItem('sorea_has_notification', 'true');
                    localStorage.setItem('sorea_todo_notification', 'true');
                    window.dispatchEvent(new Event('sorea_notification_update'));

                    if (resultatGagnant) {
                      localStorage.setItem(
                        'sorea_ws_sport_lock',
                        JSON.stringify({
                          jour: jourWS(),
                          timestamp: Date.now(),
                          resultat: resultatGagnant,
                        })
                      );
                    }
                  }
                  setChoixUtilisateur('oui');
                  pousserWS("choix", { roue: "sport" }); // roue bloquée jusqu'à minuit sur le compte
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
              onClick={onOpenPayment ? onOpenPayment : reinitialiserJeu}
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
                            category: 'sport', impossible: true /* « Je ne peux pas le faire » : reste dans la Todo-List, non cochable */, defi: resultatGagnant.defiDuJour /* défi d'origine, montré dans la card */ 
                          }
                        ];
                        localStorage.setItem(targetKey, JSON.stringify(todosObj));
                        window.dispatchEvent(new Event('storage'));
                        window.dispatchEvent(new Event('sorea_notification_update'));
                      }
                    }

                    if (typeof window !== 'undefined') {
                      localStorage.removeItem('sorea_ws_sport_pending'); // Supprime l'état d'attente infini
                      localStorage.setItem('sorea_has_notification', 'true');
                      localStorage.setItem('sorea_todo_notification', 'true');
                      window.dispatchEvent(new Event('sorea_notification_update'));

                      if (resultatGagnant) {
                        localStorage.setItem(
                          'sorea_ws_sport_lock',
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
                    pousserWS("choix", { roue: "sport" }); // roue bloquée jusqu'à minuit sur le compte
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