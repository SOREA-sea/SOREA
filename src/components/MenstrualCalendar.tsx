"use client";

import { useState, useEffect, useRef } from "react";
import { signalerSyntheseEnregistree } from "@/lib/notificationSuivi";
import { humeurActuelle } from "@/lib/humeurs";
import { demanderProjection } from "@/lib/pelliculeActive";
import { signalerChoix } from "@/lib/galeriesServeur";
import MessageSorea, { type Message } from "@/components/MessageSorea";
import {
  avecRetard as avecRetardPartage,
  donneesPerimenopause,
  perimenopausePourJour,
  phasePourJour,
  retardEnCours,
  type DonneesPhases,
} from "@/lib/phasesCalendrier"; // anciens noms d'humeur relus sous leur nouvelle forme
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, X, Trash2, MoreHorizontal, Pencil, ListPlus, CalendarRange, Copy, Layers, LayoutGrid } from "lucide-react";
import MenstrualFlux from "./MenstrualFlux";
import MesAffirmations from "./MesAffirmations";
import { AFFIRMATIONS_PAR_DEFAUT, type AffirmationCard } from "./AffirmationGallery";
import { PELLICULES_PAR_DEFAUT, type VisualisationCard } from "./VisualisationGallery";
import MesVisualisations from "./MesVisualisations";
import MesFilsRouges from "./MesFilsRouges";
import { createPortal } from "react-dom";
import { getAllFilRouges } from "@/lib/favorites-store";
import {
  EVENEMENT_PARCOURS,
  JOURS_ENGAGEMENT,
  lancerDepuisTache,
  etatEngagement,
  lireMedailles,
  lireParcours,
  type ParcoursFilRouge,
  aujourdhuiTexte,
  annulerJeuTermine,
  signalerJeuTermine,
  type EtatEngagement,
} from "@/lib/parcoursFilRouge";
import { EVENEMENT_FUSEAU } from "@/lib/fuseauCompte";
import {
  EVENEMENT_TODOS,
  cleQuotidien,
  cleTodos,
  ecrireAgendaLocal,
  lireAgendaLocal,
  pousserTodos,
  synchroniserTodos,
  type Agenda,
  type Taches,
} from "@/lib/todoServeur";
import CarteDefiRoue from "./CarteDefiRoue";
import MesDefisRoue, { type CategorieRoue, type DefiRoue, type RubriqueTache } from "./MesDefisRoue";
import { getCyclePositionForDay, localDay, dayDiff, clampCycleLength, type PeriodEntry } from "@/lib/cycleCalc";
import { lireModeDiscret, enregistrerModeDiscret } from "@/lib/modeDiscret";

interface Profile {
  isActive: boolean;
  cycleLength: number;
  periodLength: number;
  lastPeriodStartDate: string | null;
  // Situation « Vous êtes... », enregistrée en base (null = jamais enregistrée)
  situation?: string | null;
  pregnancyStartDate?: string | null;
  deliveryDate?: string | null;
  breastfeeding?: boolean;
  discreetMode?: boolean | null; // mode discret (flocon), null = jamais enregistré
}

interface CycleInfo {
  currentDay: number;
  daysUntilNext: number;
  phase: string;
  refDate: string;
}

interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  category?: 'bien-etre' | 'sport' | 'nutrition';
  // Tâche ajoutée depuis l'onglet Bien-être (Miroir ou Visualisation) : titre de l'affirmation ou de la pellicule
  jeu?: { type: TypeJeu; titre: string; objectif?: string };
  // Défi d'une roue placé dans le Quotidien : jour où il y a été placé (il s'en retire seul au bout de 7 jours)
  quotidienDepuis?: string;
  // Défi refusé avec « Je ne peux pas le faire » : reste dans la Todo-List, ne se coche pas, ne va pas au Quotidien
  impossible?: boolean;
  // Tâche du Quotidien : périodes où son « + » l'ajoute à la Todo-List (au absent = sans fin),
  // et jours où elle a été supprimée de la Todo-List de ce jour-là seulement
  periodes?: { du: string; au?: string }[];
  exclus?: string[];
  // Défi de roue : nom du thème et, pour un « Je ne peux pas le faire », le défi d'origine (montrés dans la card)
  themeName?: string;
  defi?: string;
  // Tâche du Quotidien ajoutée par l'engagement Fil Rouge (id du Fil Rouge) : ni supprimée ni retirée pendant 7 jours
  engagementFilRouge?: string;
  // Défi accepté (« C'est parti ! ») de la roue Bien-être : dans un Fil Rouge, le jeu de la roue compte comme terminé
  // tant que cette tâche est cochée, le jour du tirage seulement (id : « AAAA-MM-JJ-… »)
  defiRoueFilRouge?: boolean;
  // Jour du tirage de ce défi, gardé quand il passe au Quotidien (sinon : début de son id)
  jourDefiRoue?: string;
  // Sous-tâches (menu « … » de la tâche). Tâche du Quotidien : la liste se règle dans le Quotidien, et chaque jour de
  // la Todo-List coche les siennes (cochées gardées dans la copie du jour de la tâche)
  sousTaches?: SousTache[];
  // Défi de la roue tiré pendant la routine d'un Fil Rouge (en série ou non) : sous-tâche de ce Fil Rouge dans la
  // Todo-List du jour, jamais placé au Quotidien (il se fait le jour même)
  filRougeDefi?: { filRougeId: string; titre: string; mode: 'engage' | 'libre' };
  // Tâche du Quotidien créée avec des dates : elle n'est dans la Todo-List qu'entre ces dates (au absent = sans fin).
  // Se règlent dans le Quotidien ; la Todo-List les montre sans pouvoir les changer
  bornes?: { du: string; au?: string };
}

interface SousTache {
  id: string;
  text: string;
  completed?: boolean;
}

// Sous-tâches d'une tâche du Quotidien, ce jour-là : la liste du Quotidien, cochées selon la copie du jour
const sousTachesDuJour = (q: TodoItem, copieDuJour?: TodoItem): SousTache[] | undefined =>
  q.sousTaches?.map((s) => ({ ...s, completed: !!copieDuJour?.sousTaches?.find((x) => x.id === s.id)?.completed }));

// Jour du tirage d'un défi de roue accepté (null : pas un défi qui compte pour le Fil Rouge)
const jourDuDefiRoue = (t: { id: string; defiRoueFilRouge?: boolean; jourDefiRoue?: string }) =>
  !t.defiRoueFilRouge ? null : t.jourDefiRoue ?? (/^\d{4}-\d{2}-\d{2}-/.test(t.id) ? t.id.slice(0, 10) : null);

// Défi refusé avec « Je ne peux pas le faire » (les plus anciens n'ont pas la marque : reconnus à leur texte par défaut)
const estDefiImpossible = (t: TodoItem) =>
  !!t.impossible || (!!t.category && t.text.endsWith(" : Je ne peux pas réaliser ce défi"));

// Couleur des tâches du Quotidien, choisie avec la palette (rubrique Quotidien) : violet par défaut, jamais aucune.
// fond : tâche quotidienne sélectionnée (ou ajoutée à la Todo-List) ; trait : contour, bouton « + / - » et numéro du jour
type CouleurQuotidien = 'violet' | 'rose' | 'bleu';
// chiffre : couleur du numéro du jour dans le calendrier (plus foncée que le trait, pour bien se voir)
// fete : couleur du gâteau et du feu d'artifice le jour de son anniversaire (Birthday…/Fireworks….svg)
const COULEURS_QUOTIDIEN: Record<CouleurQuotidien, { nom: string; fond: string; trait: string; chiffre: string; image: string; fete: string }> = {
  // Fond violet pâle : le même que les anciens défis Bien-être de la Todo-List
  violet: { nom: "Violet", fond: "rgba(139, 71, 255, 0.15)", trait: "#C0ACFF", chiffre: "#8B47FF", image: "/image_icone/ColorPurple.svg", fete: "Purple" },
  // Fonds pâles : les mêmes que les anciens défis Nutrition (rose) et Sport (bleu) de la Todo-List
  rose: { nom: "Rose", fond: "#FFE8F7", trait: "#F2A7D6", chiffre: "var(--color-SOREA-R1)", image: "/image_icone/ColorPink.svg", fete: "Pink" },
  bleu: { nom: "Bleu", fond: "#CEFFFD", trait: "var(--color-SOREA-B1)", chiffre: "#2A9D99", image: "/image_icone/ColorBlue.svg", fete: "Blue" },
};
const estCouleurQuotidien = (v: unknown): v is CouleurQuotidien => v === 'violet' || v === 'rose' || v === 'bleu';

// Un défi de roue reste au plus 7 jours dans le Quotidien, et son « + » ne couvre que 7 jours
const JOURS_MAX_DEFI_QUOTIDIEN = 7;

// Tâche du Quotidien visible le jour ouvert : toujours pour une tâche créée à la main ;
// pour un défi de roue, seulement pendant ses 7 jours (du jour où il a été placé au 7e jour inclus)
// ── Tâches du Quotidien ajoutées à la Todo-List par leur « + » ──────────────────
// Une tâche n'est plus recopiée dans chaque jour (limite de 2 ans) : elle garde des périodes « à partir du … »,
// sans fin pour une tâche faite main, 7 jours pour un défi de roue. Seuls les jours cochés sont enregistrés.
const jourPlus = (jour: string, n: number) => {
  const [a, m, j] = jour.split('-').map(Number);
  return localDay(new Date(a, m - 1, j + n));
};

// Jour compris dans les dates de début et de fin de la tâche du Quotidien (pas de dates : toujours)
// (jours passés d'avant ses dates : son historique, gardé dans ses périodes)
const dansSesDates = (tache: TodoItem, jour: string) =>
  !tache.bornes ||
  (jour >= tache.bornes.du ? !tache.bornes.au || jour <= tache.bornes.au : jour < aujourdhuiTexte());

// La tâche du Quotidien est-elle dans la Todo-List de ce jour ?
const estActifLe = (tache: TodoItem, jour: string) =>
  dansSesDates(tache, jour) &&
  !(tache.exclus ?? []).includes(jour) &&
  (tache.periodes ?? []).some((p) => jour >= p.du && (!p.au || jour <= p.au));

// « + » sur une tâche du Quotidien : nouvelle période à partir de ce jour
const activerDepuis = (tache: TodoItem, jour: string): TodoItem => ({
  ...tache,
  periodes: [
    ...(tache.periodes ?? []).filter((p) => p.du < jour),
    // Défi de roue : jusqu'au 7e jour après son arrivée dans le Quotidien ; tâche avec des dates : jusqu'à sa date
    // de fin ; tâche faite main : sans fin
    {
      du: jour,
      au: tache.category ? jourPlus(tache.quotidienDepuis ?? jour, JOURS_MAX_DEFI_QUOTIDIEN - 1) : tache.bornes?.au,
    },
  ],
  exclus: (tache.exclus ?? []).filter((d) => d < jour),
});

// Dates de début et de fin d'une tâche du Quotidien (création ou changement dans le Quotidien) : elle est dans la
// Todo-List chaque jour de cet intervalle (le « - » puis le « + » d'un jour la retirent puis la remettent).
// Sans date de début : plus de dates, la tâche garde ses jours actuels.
// Les jours passés (avant ses dates) gardent leur historique : périodes et jours retirés d'avant sont conservés.
const avecSesDates = (tache: TodoItem, du: string, au?: string): TodoItem => {
  if (!du) return { ...tache, bornes: undefined };
  const aujourdhui = aujourdhuiTexte();
  const limite = du < aujourdhui ? du : aujourdhui; // historique : jours d'avant cette limite
  const historique = (tache.periodes ?? [])
    .filter((p) => p.du < limite)
    .map((p) => (!p.au || p.au >= limite ? { ...p, au: jourPlus(limite, -1) } : p));
  return {
    ...tache,
    bornes: { du, au: au || undefined },
    periodes: [...historique, { du, au: au || undefined }],
    exclus: (tache.exclus ?? []).filter((d) => d < limite),
  };
};

// « Du 10/12/2026 au 20/12/2026 », « À partir du … »
const texteDates = (b: { du: string; au?: string }) => {
  const f = (j: string) => j.split('-').reverse().join('/');
  return b.au ? (b.du === b.au ? `Le ${f(b.du)}` : `Du ${f(b.du)} au ${f(b.au)}`) : `À partir du ${f(b.du)}`;
};

// « - » sur une tâche du Quotidien : plus dans la Todo-List à partir de ce jour (les jours d'avant gardent leur historique)
const desactiverDepuis = (tache: TodoItem, jour: string): TodoItem => ({
  ...tache,
  periodes: (tache.periodes ?? [])
    .filter((p) => p.du < jour)
    .map((p) => (!p.au || p.au >= jour ? { ...p, au: jourPlus(jour, -1) } : p)),
});

const visibleAuQuotidien = (tache: TodoItem, jour: string | null) => {
  if (!tache.category || !tache.quotidienDepuis || !jour) return true;
  const ecart = dayDiff(tache.quotidienDepuis, jour);
  return ecart >= 0 && ecart < JOURS_MAX_DEFI_QUOTIDIEN;
};

// Outils de l'onglet Bien-être, dans l'ordre du carrousel (3 affichés à la fois, en boucle)
const OUTILS_BIEN_ETRE = [
  { nom: "Miroir", src: "/image_Design-SOREA/miroir.svg", taille: 100 },
  { nom: "Wheel-Spinner", src: "/image_Design-SOREA/image_Wheel-Spinner/WS_BienEtre_Pastel.svg", taille: 115 },
  { nom: "Visualisation", src: "/image_Design-SOREA/Appareil_photo.svg", taille: 75 },
  { nom: "Fil Rouge", src: "/image_icone/FilRouge123.svg", taille: 95 }, // cliquable, lien à brancher plus tard
];

// Roues verrouillées dans le panneau du Wheel-Spinner (onglet Bien-être), comme sur la page /Wheel-Spinner
const isNutritionLocked = false; // Mets à false si tu souhaites déverrouiller la roue
const isSportLocked = false; // Pareil, Mets à false si tu souhaites déverrouiller la roue

// Couleur d'une roue choisie sur /Wheel-Spinner (enregistrée dans le navigateur) : 'pastel' par défaut ou 'pop'
const themeRoue = (roue: 'BienEtre' | 'Nutrition' | 'Sport') =>
  typeof window !== 'undefined' && localStorage.getItem(`soreaThemeActif_${roue}`) === 'pop' ? 'pop' : 'pastel';

// Clic sur une tâche « Affirmation : Me répéter … » : lance le Miroir avec cette affirmation,
// comme « M'affirmer » dans la galerie (affirmation retrouvée par son titre, dans la galerie puis la boutique)
const lancerAffirmation = (titre: string) => {
  const galerie: AffirmationCard[] = JSON.parse(localStorage.getItem("sorea_affirmations") || "null") ?? AFFIRMATIONS_PAR_DEFAUT;
  const boutique: AffirmationCard[] = JSON.parse(localStorage.getItem("sorea_affirmations_boutique") || "[]");
  const carte = [...galerie, ...boutique].find((c) => c.title === titre);
  if (!carte) return; // affirmation supprimée ou renommée : le Miroir s'ouvre simplement
  localStorage.setItem("sorea_active_custom_affirmation", JSON.stringify(carte));
  localStorage.setItem("sorea_active_mode", "custom");
  localStorage.setItem("sorea_custom_index", "0");
  window.dispatchEvent(new Event("customAffirmationChanged"));
};

// Clic sur une tâche « Visualisation : Un petit pas vers … » : projette cette pellicule dans le jeu de la Visualisation,
// comme « Me projeter » dans l'album (pellicule retrouvée par son titre, dans l'album puis la boutique)
const lancerVisualisation = (titre: string) => {
  const album: VisualisationCard[] = JSON.parse(localStorage.getItem("sorea_visualisation_pellicules") || "null") ?? PELLICULES_PAR_DEFAUT;
  const boutique: VisualisationCard[] = JSON.parse(localStorage.getItem("sorea_visualisation_boutique") || "[]");
  const pellicule = [...album, ...boutique].find((c) => c.title === titre);
  if (!pellicule) return; // pellicule supprimée ou renommée : la Visualisation s'ouvre simplement
  localStorage.setItem("sorea_active_visualisation_pellicule", JSON.stringify(pellicule));
  demanderProjection(); // la Visualisation s'ouvre sur cette pellicule (pas sur les Favoris)
  signalerChoix("visualisation"); // part en base avant que la Visualisation ne la relise
  window.dispatchEvent(new Event("visualisationPelliculeChanged"));
};

// Jeux qui ajoutent une tâche depuis l'onglet Bien-être (Miroir, Visualisation, Fil Rouge)
type TypeJeu = 'affirmation' | 'visualisation' | 'filrouge';

// Début du texte d'une tâche de jeu, suivi du titre de l'affirmation ou de la pellicule (affiché en var(--color-SOREA-V1))
const DEBUT_TACHE_JEU: Record<'affirmation' | 'visualisation', string> = {
  affirmation: "Affirmation : Me répéter",
  visualisation: "Visualisation : Un petit pas vers",
};

// Texte complet d'une tâche de jeu (sert aussi à la retrouver) ; Fil Rouge : « Titre pour Objectif »
const texteTacheJeu = (type: TypeJeu, titre: string, objectif?: string) =>
  type === 'filrouge' ? `${titre} pour ${objectif || "…"}` : `${DEBUT_TACHE_JEU[type]} ${titre}`;

// Image devant une tâche de jeu, et sa taille (la tâche garde sa hauteur)
const IMAGE_TACHE_JEU: Record<TypeJeu, { src: string; largeur: number; hauteur: number }> = {
  affirmation: { src: "/image_Design-SOREA/miroir.svg", largeur: 25, hauteur: 32 }, // taille du miroir
  visualisation: { src: "/image_Design-SOREA/Appareil_photo.svg", largeur: 32, hauteur: 28 }, // taille de l'appareil photo
  filrouge: { src: "/image_icone/FilRouge123Bold.svg", largeur: 40, hauteur: 28 }, // taille du Fil Rouge
};

// --- ENGAGEMENT FIL ROUGE ---
// Pendant l'engagement (7 jours), le Fil Rouge est une tâche du Quotidien, dans la Todo-List de chacun des 7 jours.
// Elle ne se supprime pas, ne se retire pas et ne s'ajoute pas à la main (doublon) : seul le témoin l'arrête.
const engagementActif = (e: EtatEngagement | null) => (e?.statut === 'actif' ? e : null);
const texteEngagement = (e: EtatEngagement) => texteTacheJeu('filrouge', e.titre, e.objectif);

// Quotidien : la tâche verrouillée de l'engagement en cours (créée, ou reprise si elle y était déjà) ;
// celle d'un engagement fini, abandonné ou rompu en est retirée
const synchroQuotidienEngagement = (prev: TodoItem[], etat: EtatEngagement | null): TodoItem[] => {
  const e = engagementActif(etat);
  const texte = e ? texteEngagement(e) : null;
  let next = prev.filter((t) => !t.engagementFilRouge || (e && t.engagementFilRouge === e.filRougeId && t.text === texte));
  if (e && texte) {
    const periode = { du: e.debut, au: e.fin };
    const jeu = { type: 'filrouge' as TypeJeu, titre: e.titre, objectif: e.objectif };
    const existante = next.find((t) => t.text === texte);
    next = existante
      ? next.map((t) =>
          t === existante
            ? { ...t, jeu, engagementFilRouge: e.filRougeId, periodes: [...(t.periodes ?? []).filter((x) => x.au && x.au < e.debut), periode], exclus: [] }
            : t
        )
      : [...next, { id: `q-fr-${e.filRougeId}-${e.debut}`, text: texte, completed: false, jeu, engagementFilRouge: e.filRougeId, periodes: [periode], exclus: [] }];
  }
  return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
};

// Todo-List : à partir d'aujourd'hui, plus de copie d'une tâche d'engagement terminé ou abandonné ;
// pendant l'engagement, pas de doublon (même Fil Rouge ajouté à la main, pas encore coché)
const synchroTodosEngagement = (prev: Record<string, TodoItem[]>, etat: EtatEngagement | null) => {
  const e = engagementActif(etat);
  const texte = e ? texteEngagement(e) : null;
  const aujourdhui = aujourdhuiTexte();
  let change = false;
  const next: Record<string, TodoItem[]> = {};
  Object.entries(prev).forEach(([jour, liste]) => {
    const gardes = liste.filter((t) => {
      if (t.engagementFilRouge && jour >= aujourdhui && t.engagementFilRouge !== e?.filRougeId) return false;
      if (e && t.text === texte && !t.id.startsWith('q-') && !t.completed && jour >= e.debut && jour <= e.fin) return false;
      return true;
    });
    if (gardes.length !== liste.length) change = true;
    if (gardes.length > 0) next[jour] = gardes;
  });
  return change ? next : prev;
};

interface SymptomLog {
  flow: string | null;
  mood: string | null;
  physicalSymptoms: string | null;
  note?: string | null; // ressenti libre de l'onglet Résultat
}

const phaseIcons: { [key: string]: string } = {
  Hiver: "/image_Design-SOREA/Hiver.svg",
  Printemps: "/image_icone/Printemps.svg",
  Été: "/image_icone/Ete.svg",
  Automne: "/image_icone/Automne.svg",
};

const POSITIVE_MOODS = [
  "Calme", "Confiante", "Dynamique", "Enthousiaste", "Épanouie",
  "Euphorique", "Extravertie", "Heureuse", "Joyeuse",
  "Mélancolique", "Motivée", "Optimiste", "Paisible", "Pleine de vitalité",
  "Réservée", "Sereine", "Sociable"
];

const NEGATIVE_MOODS = [
  "Anxieuse", "Apathique", "Déprimée", "Émotive", "Énervée",
  "Épuisée", "Fatiguée", "Inquiète", "Insomniaque", "Irritable",
  "Léthargique", "Somnolente", "Stressée", "Triste"
];


// Humeur déjà proposée dans les listes (sans tenir compte des majuscules) : pas de doublon en humeur personnalisée
const estHumeurDeBase = (humeur: string) =>
  [...POSITIVE_MOODS, ...NEGATIVE_MOODS].some((m) => m.toLocaleLowerCase("fr") === humeur.toLocaleLowerCase("fr"));

// Symptômes propres à chaque situation (ajoutés aux catégories habituelles)
const CATEGORIE_MENOPAUSE = {
  category: "Ménopause",
  items: ["Bouffées de chaleur", "Sueurs nocturnes", "Troubles du sommeil", "Palpitations", "Sécheresse vaginale", "Baisse de libido", "Brouillard mental", "Douleurs articulaires", "Prise de poids", "Irritabilité"]
};
const CATEGORIE_GROSSESSE = {
  category: "Grossesse",
  items: ["Nausées matinales", "Fatigue intense", "Mouvements du bébé", "Contractions", "Reflux gastrique", "Jambes lourdes", "Douleurs ligamentaires", "Vergetures", "Essoufflement", "Envies alimentaires", "Crampes aux mollets"]
};

const CATEGORIE_POSTPARTUM = {
  category: "Post-partum",
  items: ["Saignements (lochies)", "Douleurs périnéales", "Douleurs de cicatrice", "Fatigue intense", "Manque de sommeil", "Sueurs nocturnes", "Perte de cheveux", "Baby blues", "Maux de dos", "Baisse de libido"]
};
const CATEGORIE_ALLAITEMENT = {
  category: "Allaitement",
  items: ["Montée de lait", "Engorgement", "Crevasses", "Seins douloureux", "Baisse de lait"]
};

export default function MenstrualCalendar() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cycleInfo, setCycleInfo] = useState<CycleInfo | null>(null);
  const [history, setHistory] = useState<PeriodEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  // Mode discret (flocon) : lu en base au premier chargement du profil, enregistré en base à chaque bascule
  const [isSnowflakeMode, setIsSnowflakeMode] = useState(false);
  const modeDiscretChargeRef = useRef(false);
  const [showCalendarHelpModal, setShowCalendarHelpModal] = useState(false);

  const basculerModeDiscret = () => {
    const nouveau = !isSnowflakeMode;
    setIsSnowflakeMode(nouveau);
    void enregistrerModeDiscret(nouveau);
  };

  const [isActiveForm, setIsActiveForm] = useState(false);
  const [cycleLengthForm, setCycleLengthForm] = useState(28);
  const [periodLengthForm, setPeriodLengthForm] = useState(5);
  const [periodMode, setPeriodMode] = useState<"exact" | "unknown" | "variable">("exact");
  const [lastPeriodStartForm, setLastPeriodStartForm] = useState("");
  const [showSurveyModal, setShowSurveyModal] = useState(false); // État pour afficher la modale "Vous êtes..."

  const [currentMonth, setCurrentMonth] = useState(new Date());

  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [symptomLog, setSymptomLog] = useState<SymptomLog>({ flow: null, mood: null, physicalSymptoms: null });
  const [isSavingSymptom, setIsSavingSymptom] = useState(false);
  // « Enregistrer les symptômes » a échoué : la fenêtre reste ouverte avec ce message (rien n'est perdu)
  const [erreurSynthese, setErreurSynthese] = useState(false);
  // Message du calendrier dans le style SOREA (ex. règles de plus de 10 jours), avec un lien éventuel
  const [messageCalendrier, setMessageCalendrier] = useState<Message | null>(null);
  // Autre jour ouvert, ou fenêtre fermée : le message d'échec ne concerne plus ce jour-là
  useEffect(() => setErreurSynthese(false), [selectedDate]);
  // Synthèse du jour telle qu'enregistrée en base (comparée au bouton « Enregistrer les symptômes »)
  const [logEnregistre, setLogEnregistre] = useState<SymptomLog>({ flow: null, mood: null, physicalSymptoms: null, note: null });

  const [symptomTab, setSymptomTab] = useState<'humeur' | 'symptome' | 'rectifier' | 'flux' | 'resultat'>('humeur');
  // Vue du calendrier : la grille classique par défaut ; la vue empilée reste disponible, et le choix est mémorisé par compte
  const [vueEmpilee, setVueEmpilee] = useState(false);
  const [copieFaite, setCopieFaite] = useState(false); // petit retour visuel « Tâche copiée »
  // Dernière tâche copiée : « Copier » reste désactivé pour elle jusqu'à ce qu'on copie une autre tâche
  const [tacheCopieeId, setTacheCopieeId] = useState<string | null>(null);
  // Vue empilée : index de la semaine affichée (null = auto, semaine du jour sur le mois courant)
  const [semaineEmpilee, setSemaineEmpilee] = useState<number | null>(null);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [tempSelectedMoods, setTempSelectedMoods] = useState<string[]>([]);
  const [isMoodValidated, setIsMoodValidated] = useState(false); // État visuel Valider Humeur
  const [customMood, setCustomMood] = useState("");
  const [customMoodsList, setCustomMoodsList] = useState<string[]>([]); // Liste des mots personnalisés ajoutés

  const [selectedPhysicalSymptoms, setSelectedPhysicalSymptoms] = useState<string[]>([]);
  const [tempSelectedPhysicalSymptoms, setTempSelectedPhysicalSymptoms] = useState<string[]>([]);
  const [isPhysicalValidated, setIsPhysicalValidated] = useState(false); // État visuel Valider Symptôme
  const [customPhysical, setCustomPhysical] = useState("");
  const [customPhysicalsList, setCustomPhysicalsList] = useState<string[]>([]); // Liste des symptômes physiques personnalisés ajoutés
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [fluxValue, setFluxValue] = useState<number>(1); 
  const [fluxCustom, setFluxCustom] = useState("");
  const [confirmedFlux, setConfirmedFlux] = useState<string | null>(null); // Flux validé pour le Résultat
  const [fluxTime, setFluxTime] = useState<string>(""); // Heure réelle validée
  const [resultatSummary, setResultatSummary] = useState("");

  // Onglet « Paramètre » : « Mes règles sont en retard » (absent) + « Plus de précisions », par jour.
  // Modifiés ici, enregistrés en base au clic sur « Valider » (/api/cycle-days)
  const [rectifierByDay, setRectifierByDay] = useState<Record<string, { absent: boolean; note: string }>>({});

  const majParametreJour = (jour: string, patch: Partial<{ absent: boolean; note: string }>) => {
    setRectifierByDay((prev) => ({ ...prev, [jour]: { absent: false, note: "", ...prev[jour], ...patch } }));
  };

  // Situation de l'utilisatrice (modale « Vous êtes... ») + grossesse
  const [situation, setSituation] = useState<'reglee' | 'enceinte' | 'menopausee' | 'autres' | 'projet' | 'perimenopause' | 'postpartum'>('reglee');
  const [ddrGrossesse, setDdrGrossesse] = useState("");
  const [situationLoaded, setSituationLoaded] = useState(false);
  const [showPregnancyModal, setShowPregnancyModal] = useState(false);
  const [ddrForm, setDdrForm] = useState("");
  const [dpaForm, setDpaForm] = useState("");
  const [pregnancyError, setPregnancyError] = useState("");
  // Date des dernières règles reprise du calendrier à l'ouverture de « Ma grossesse » ("" si saisie à la main)
  const [ddrPreRemplie, setDdrPreRemplie] = useState("");
  // Dernier début de règles de l'historique en base, connu même suivi désactivé (OFF, grossesse...) : sert au pré-remplissage
  const [derniereRegleConnue, setDerniereRegleConnue] = useState("");
  // Grossesse, ménopause, post-partum : pas de cycle (isActive à false en base), mais un suivi bien en cours, donc interrupteur sur ON
  const situationSansCycle = situation === 'enceinte' || situation === 'menopausee' || situation === 'postpartum';
  const suiviAllume = isActiveForm || situationSansCycle;
  const [debutPreRempli, setDebutPreRempli] = useState(""); // « Début des dernières règles » repris de l'historique

  // Post-partum / Allaitante
  const [dateAccouchement, setDateAccouchement] = useState("");
  const [allaitement, setAllaitement] = useState<'oui' | 'non'>('non');
  const [showPostpartumModal, setShowPostpartumModal] = useState(false);
  const [accouchementForm, setAccouchementForm] = useState("");
  const [allaitementForm, setAllaitementForm] = useState<'oui' | 'non'>('non');
  const [postpartumError, setPostpartumError] = useState("");

  // Modale « Vous êtes... » : 'principal' (Réglée, Enceinte...) ou 'autres' (En projet de grossesse...)
  const [surveyView, setSurveyView] = useState<'principal' | 'autres'>('principal');
  useEffect(() => {
    if (!showSurveyModal) setSurveyView('principal');
  }, [showSurveyModal]);

  // « En projet de grossesse » : tests d'ovulation positifs et rapports, par jour (enregistrés avec « Valider »)
  const [projetByDay, setProjetByDay] = useState<Record<string, { test: boolean; rapport: boolean }>>({});

  const majProjetJour = (jour: string, patch: Partial<{ test: boolean; rapport: boolean }>) => {
    setProjetByDay((prev) => ({ ...prev, [jour]: { test: false, rapport: false, ...prev[jour], ...patch } }));
  };

  // Situation : enregistrée en base (profil menstruel), propre au compte. Lue une seule fois au premier
  // chargement du profil (appliquerSituation), puis renvoyée au serveur à chaque changement.
  const situationChargeeRef = useRef(false);
  const situationEnvoyeeRef = useRef("");
  const corpsSituation = (sit: string, ddr: string, acc: string, all: boolean) =>
    JSON.stringify({ situation: sit, pregnancyStartDate: ddr || null, deliveryDate: acc || null, breastfeeding: all });

  useEffect(() => {
    if (!situationLoaded) return;
    const corps = corpsSituation(situation, ddrGrossesse, dateAccouchement, allaitement === 'oui');
    if (corps === situationEnvoyeeRef.current) return;
    situationEnvoyeeRef.current = corps;
    fetch("/api/menstrual-profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: corps,
    }).catch((e) => console.error(e));
  }, [situation, ddrGrossesse, dateAccouchement, allaitement, situationLoaded]);

  // Accès direct à « Vous êtes... » depuis les paramètres du compte (/suivi?vous-etes=1) : appelé une fois la
  // situation chargée (fetchProfile). La modale s'ouvre sans modifier la situation (si on la referme, rien ne
  // change), puis le lien est nettoyé pour ne pas la rouvrir au rechargement
  const ouvrirVousEtesSiDemande = () => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('vous-etes')) return;
    params.delete('vous-etes');
    const reste = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (reste ? `?${reste}` : '') + window.location.hash);
    setSelectedDate(null);
    setSurveyView('principal');
    setShowSurveyModal(true);
  };

  // Situation et ses dates : lues en base (jamais enregistrée : « Réglée »)
  const appliquerSituation = (p: Profile | null) => {
    const sit: string | null = p?.situation ?? null;
    const ddr = p?.pregnancyStartDate ? String(p.pregnancyStartDate).slice(0, 10) : "";
    const acc = p?.deliveryDate ? String(p.deliveryDate).slice(0, 10) : "";
    const all = !!p?.breastfeeding;
    const valide: typeof situation =
      sit === 'enceinte' || sit === 'menopausee' || sit === 'autres' || sit === 'projet' || sit === 'perimenopause' || sit === 'postpartum'
        ? sit
        : 'reglee';
    setSituation(valide);
    setDdrGrossesse(ddr);
    setDateAccouchement(acc);
    setAllaitement(all ? 'oui' : 'non');
    // Déjà en base à l'identique : rien à renvoyer
    if (p?.situation) situationEnvoyeeRef.current = corpsSituation(valide, ddr, acc, all);
    setSituationLoaded(true);
    return valide;
  };

  // Ajoute n jours à une date « AAAA-MM-JJ » (sans décalage de fuseau)
  const ajouterJours = (jourStr: string, n: number) => {
    const [y, m, d] = jourStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  };

  // ── Réglages par jour (onglet Paramètre), enregistrés en base avec « Valider » ──
  type ParametresJour = { absent: boolean; note: string; test: boolean; rapport: boolean };
  type JourServeur = { day: string; late: boolean; note: string; ovulationTest: boolean; intercourse: boolean };
  const [joursEnregistres, setJoursEnregistres] = useState<Record<string, ParametresJour>>({});
  const [statutValider, setStatutValider] = useState<{ jour: string; etat: 'enCours' | 'ok' | 'erreur' } | null>(null);

  const parametresDuJour = (jour: string): ParametresJour => ({
    absent: !!rectifierByDay[jour]?.absent,
    note: rectifierByDay[jour]?.note ?? "",
    test: !!projetByDay[jour]?.test,
    rapport: !!projetByDay[jour]?.rapport,
  });

  const reglagesDuJourModifies = (jour: string) => {
    const a = parametresDuJour(jour);
    const b = joursEnregistres[jour] ?? { absent: false, note: "", test: false, rapport: false };
    return a.absent !== b.absent || a.note.trim() !== b.note.trim() || a.test !== b.test || a.rapport !== b.rapport;
  };

  // Choix de l'onglet Paramètre qui ne s'appliquent qu'au clic sur « Valider » :
  // - action sur les règles du jour (un seul choix à la fois ; un 2e clic l'annule) ;
  // - retard signalé après coup (posé ou retiré à la date prévue des règles) ;
  // - allaitement (post-partum).
  type ActionRegles = 'debut' | 'continuent' | 'finies' | 'revenues';
  const [actionEnAttente, setActionEnAttente] = useState<{ jour: string; action: ActionRegles } | null>(null);
  const [retardEnAttente, setRetardEnAttente] = useState<string | null>(null); // date prévue des règles
  const [allaitementEnAttente, setAllaitementEnAttente] = useState<'oui' | 'non' | null>(null);
  const basculerActionRegles = (jour: string, action: ActionRegles) => {
    setActionEnAttente((prev) => (prev?.jour === jour && prev.action === action ? null : { jour, action }));
    setStatutValider(null);
  };
  const actionChoisie = (jour: string, action: ActionRegles) =>
    actionEnAttente?.jour === jour && actionEnAttente.action === action;

  // Fenêtre du jour fermée (ou autre jour ouvert) sans « Valider » : les choix non validés sont abandonnés
  useEffect(() => {
    setActionEnAttente(null);
    setRetardEnAttente(null);
    setAllaitementEnAttente(null);
    setStatutValider(null);
    setRectifierByDay(() => {
      const r: Record<string, { absent: boolean; note: string }> = {};
      for (const [j, p] of Object.entries(joursEnregistres)) r[j] = { absent: p.absent, note: p.note };
      return r;
    });
    setProjetByDay(() => {
      const r: Record<string, { test: boolean; rapport: boolean }> = {};
      for (const [j, p] of Object.entries(joursEnregistres)) r[j] = { test: p.test, rapport: p.rapport };
      return r;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  const jourModifie = (jour: string) =>
    reglagesDuJourModifies(jour) ||
    actionEnAttente?.jour === jour ||
    retardEnAttente !== null ||
    allaitementEnAttente !== null;

  const envoyerJour = async (jour: string, p: ParametresJour): Promise<JourServeur> => {
    const res = await fetch("/api/cycle-days", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ day: jour, late: p.absent, note: p.note, ovulationTest: p.test, intercourse: p.rapport }),
    });
    if (!res.ok) throw new Error("Enregistrement du jour impossible");
    return (await res.json()).day;
  };

  // « Valider » : enregistre tous les choix de l'onglet Paramètre pour ce jour.
  // Ce qui a réussi est retiré de l'attente ; en cas d'échec, le reste peut être revalidé.
  const enregistrerParametresJour = async (jour: string) => {
    setStatutValider({ jour, etat: 'enCours' });
    let ok = true;
    let refuse = false; // choix refusé par le serveur avec une explication (fenêtre SOREA)
    try {
      if (reglagesDuJourModifies(jour)) {
        const d = await envoyerJour(jour, parametresDuJour(jour));
        setJoursEnregistres((prev) => ({
          ...prev,
          [jour]: { absent: d.late, note: d.note, test: d.ovulationTest, rapport: d.intercourse },
        }));
      }
      if (retardEnAttente) {
        if (await basculerRetardApresCoup(retardEnAttente)) setRetardEnAttente(null);
        else ok = false;
      }
      if (allaitementEnAttente) {
        setAllaitement(allaitementEnAttente);
        setAllaitementEnAttente(null);
      }
      if (ok && actionEnAttente?.jour === jour) {
        const { action } = actionEnAttente;
        const reussi =
          action === 'debut' ? await startNewCycle(jour)
          : action === 'continuent' ? await updatePeriod('continues', jour)
          : action === 'finies' ? await updatePeriod('ended', jour)
          : await reglesRevenues(jour); // ferme la fenêtre : retour au cycle habituel
        if (reussi === 'refus') {
          // Choix impossible, déjà expliqué dans la fenêtre SOREA : il n'est plus en attente, sans « réessaie »
          setActionEnAttente(null);
          refuse = true;
        } else if (reussi) setActionEnAttente(null);
        else ok = false;
      }
    } catch (e) {
      console.error(e);
      ok = false;
    }
    setStatutValider(refuse && ok ? null : { jour, etat: ok ? 'ok' : 'erreur' });
  };

  // « Mes règles sont en retard » choisi après le jour prévu : au clic sur « Valider », le retard est posé
  // (ou retiré) sur la date prévue, sans toucher aux autres réglages de ce jour-là
  const basculerRetardApresCoup = async (jourPrevu: string): Promise<boolean> => {
    const base = joursEnregistres[jourPrevu] ?? { absent: false, note: "", test: false, rapport: false };
    try {
      const d = await envoyerJour(jourPrevu, { ...base, absent: !base.absent });
      const enregistre = { absent: d.late, note: d.note, test: d.ovulationTest, rapport: d.intercourse };
      setJoursEnregistres((prev) => ({ ...prev, [jourPrevu]: enregistre }));
      majParametreJour(jourPrevu, { absent: d.late });
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  };
  const formatJourFr = (jour: string) =>
    new Date(jour + 'T00:00:00').toLocaleDateString("fr-FR", { day: 'numeric', month: 'long' });

  // Chargement des réglages du jour depuis la base
  useEffect(() => {
    let actif = true;
    fetch("/api/cycle-days")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!actif || !data) return;
        const days: JourServeur[] = data.days ?? [];
        const rect: Record<string, { absent: boolean; note: string }> = {};
        const proj: Record<string, { test: boolean; rapport: boolean }> = {};
        const enr: Record<string, ParametresJour> = {};
        for (const d of days) {
          rect[d.day] = { absent: d.late, note: d.note };
          proj[d.day] = { test: d.ovulationTest, rapport: d.intercourse };
          enr[d.day] = { absent: d.late, note: d.note, test: d.ovulationTest, rapport: d.intercourse };
        }
        setRectifierByDay(rect);
        setProjetByDay(proj);
        setJoursEnregistres(enr);
      })
      .catch((e) => console.error(e));
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // « Mes règles sont en retard » validé un 1er jour prévu des règles, sans nouveau début depuis : retard en cours.
  // Les jours de règles prévus ne s'affichent plus et les prévisions repartent de demain.
  // Calcul partagé avec la page Suivi de l'espace personnel (src/lib/phasesCalendrier.ts) : même phase partout
  const donneesPhases: DonneesPhases = {
    situation,
    isActive: !!profile?.isActive,
    cycleLength: profile?.cycleLength ?? 28,
    periodLength: profile?.periodLength ?? 5,
    lastPeriodStartDate: profile?.lastPeriodStartDate ? String(profile.lastPeriodStartDate) : null,
    refDate: cycleInfo?.refDate ? String(cycleInfo.refDate) : null,
    history,
    joursRetard: Object.keys(joursEnregistres).filter((j) => joursEnregistres[j].absent),
    aujourdhui: localDay(new Date()),
  };
  const retardRegles = retardEnCours(donneesPhases);
  const avecRetard = (entries: PeriodEntry[]): PeriodEntry[] => avecRetardPartage(entries, donneesPhases);

  // Champ « Plus de précisions » + bouton « Valider » (enregistre tous les réglages du jour en base)
  const blocPrecisionsValider = (jour: string) => {
    const modifie = jourModifie(jour);
    const statut = statutValider?.jour === jour ? statutValider.etat : null;
    return (
      <>
        <div className="p-4 rounded-2xl border border-gray-300 bg-white">
          <input
            type="text"
            placeholder="Plus de précisions..."
            value={rectifierByDay[jour]?.note ?? ""}
            onChange={(e) => {
              majParametreJour(jour, { note: e.target.value });
              setStatutValider(null);
            }}
            className="w-full text-sm outline-none text-gray-800 placeholder-gray-400 bg-transparent"
          />
        </div>
        <div className="flex flex-col items-center gap-2 pt-2 pb-2">
          <button
            type="button"
            disabled={!modifie || statut === 'enCours'}
            onClick={() => enregistrerParametresJour(jour)}
            className={`px-8 py-2 text-sm font-bold rounded-2xl shadow-lg transition-all ${
              modifie && statut !== 'enCours'
                ? 'bg-SOREA-V1 hover:bg-[#7535e6] text-white cursor-pointer'
                : 'bg-gray-100 text-gray-400 cursor-default'
            }`}
          >
            {statut === 'enCours' ? 'Enregistrement...' : 'Valider'}
          </button>
          {statut === 'erreur' ? (
            <p className="text-xs font-semibold text-[var(--color-SOREA-Red)]">L&apos;enregistrement a échoué, réessaie.</p>
          ) : modifie ? (
            <p className="text-xs text-[var(--color-Gris1-SOREA)]">Modifications non enregistrées : clique sur « Valider ».</p>
          ) : statut === 'ok' ? (
            <p className="text-xs text-[var(--color-Gris1-SOREA)]">Enregistré.</p>
          ) : null}
        </div>
      </>
    );
  };

  // Semaine d'aménorrhée (SA), trimestre et jours restants pour un jour donné (null si hors grossesse)
  const infosGrossesse = (jourStr: string) => {
    if (situation !== 'enceinte' || !ddrGrossesse) return null;
    const jours = dayDiff(ddrGrossesse, jourStr);
    if (jours < 0 || jours > 294) return null;
    return {
      semaines: Math.floor(jours / 7),
      trimestre: jours < 98 ? 1 : jours < 196 ? 2 : 3,
      joursRestants: Math.max(0, dayDiff(jourStr, ajouterJours(ddrGrossesse, 280))),
    };
  };

  // Choix « Enceinte » / « Ménopausée » / « Autres » dans la modale « Vous êtes... »
  const choisirSituation = async (choix: 'enceinte' | 'menopausee' | 'autres' | 'postpartum') => {
    // Dernières règles déjà enregistrées dans le calendrier, relevées AVANT que le suivi de cycle soit désactivé
    // plus bas (lastPeriodStartDate est alors remis à null). Gardées seulement si elles datent de moins de 42 semaines.
    const debutsConnus = history.map((h) => String(h.startDate).slice(0, 10));
    if (profile?.lastPeriodStartDate) debutsConnus.push(String(profile.lastPeriodStartDate).slice(0, 10));
    // Suivi passé sur OFF juste avant : l'historique affiché est vide, mais la base connaît encore les dernières règles
    if (derniereRegleConnue) debutsConnus.push(derniereRegleConnue);
    const dernieresRegles = debutsConnus.sort().pop() ?? "";
    const ecartRegles = dernieresRegles ? dayDiff(dernieresRegles, localDay(new Date())) : -1;
    const ddrDuCalendrier = ecartRegles >= 0 && ecartRegles <= 294 ? dernieresRegles : "";

    setShowSurveyModal(false);

    if (choix === 'enceinte') {
      // La situation ne passe à « Enceinte » qu'au clic sur « Valider » (validerGrossesse).
      // Date de grossesse déjà connue seulement si on est déjà enceinte ; sinon, celle du calendrier.
      const ddrExistante = situation === 'enceinte' ? ddrGrossesse : "";
      const preRemplie = ddrExistante ? "" : ddrDuCalendrier;
      setDdrForm(ddrExistante || preRemplie);
      setDdrPreRemplie(preRemplie);
      setDpaForm("");
      setPregnancyError("");
      setShowPregnancyModal(true);
      return;
    }

    setSituation(choix);
    if (choix === 'autres') return;
    // Ménopause, post-partum : on affiche leur calendrier, pas l'Agenda (ouvert si le suivi était sur OFF)
    setActiveTab('calendar');
    await desactiverSuiviCycle();

    if (choix === 'postpartum') {
      setAccouchementForm(dateAccouchement);
      setAllaitementForm(allaitement);
      setPostpartumError("");
      setShowPostpartumModal(true);
    }
  };

  // Pas de cycle menstruel (grossesse, ménopause, post-partum) : suivi de cycle désactivé en base
  // (roues et affirmations ne s'appuient plus dessus)
  const desactiverSuiviCycle = async () => {
    setIsActiveForm(false);
    setPhaseFilters([]);
    try {
      const res = await fetch("/api/menstrual-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: false,
          cycleLength: cycleLengthForm,
          periodLength: periodLengthForm,
          lastPeriodStartDate: null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setCycleInfo(data.cycleInfo);
        setHistory(data.history ?? []);
        setDerniereRegleConnue(data.lastKnownPeriodStart ?? "");
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Post-partum : semaine (S1 = 7 premiers jours) et jour depuis l'accouchement (null avant la naissance)
  const infosPostpartum = (jourStr: string) => {
    if (situation !== 'postpartum' || !dateAccouchement) return null;
    const jours = dayDiff(dateAccouchement, jourStr);
    if (jours < 0) return null;
    return { jours, semaine: Math.floor(jours / 7) + 1 };
  };

  const validerPostpartum = () => {
    if (!accouchementForm) {
      setPostpartumError("Indique la date de ton accouchement.");
      return;
    }
    const ecoule = dayDiff(accouchementForm, localDay(new Date()));
    if (ecoule < 0 || ecoule > 730) {
      setPostpartumError("La date doit être passée et dater de moins de 2 ans.");
      return;
    }
    setDateAccouchement(accouchementForm);
    setAllaitement(allaitementForm);
    setPostpartumError("");
    setShowPostpartumModal(false);
    setCurrentMonth(new Date());
  };

  // « Mes règles sont revenues » : le jour choisi devient le début des règles, retour au suivi de cycle habituel
  const reglesRevenues = async (jour: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/menstrual-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true, lastPeriodStartDate: jour }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      setProfile(data.profile);
      setCycleInfo(data.cycleInfo);
      setHistory(data.history ?? []);
      setDerniereRegleConnue(data.lastKnownPeriodStart ?? "");
      setLastPeriodStartForm(jour);
      setCycleLengthForm(data.profile.cycleLength);
      setPeriodLengthForm(data.profile.periodLength);
      setIsActiveForm(true);
      setSituation('reglee');
      setDateAccouchement("");
      setSelectedDate(null);
      setCurrentMonth(new Date());
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  // Fin de grossesse / changement de situation : on repasse par la modale « Vous êtes... »
  const changerDeSituation = () => {
    setSelectedDate(null);
    setSituation('reglee');
    setDdrGrossesse("");
    setDateAccouchement("");
    setIsActiveForm(true);
    setShowSurveyModal(true);
  };

  const validerGrossesse = () => {
    // Mois prévu d'accouchement (mm/aaaa) : on prend le 15 du mois, puis on recule de 280 jours
    let dpaMois = "";
    if (dpaForm) {
      const m = dpaForm.match(/^(\d{2})\/(\d{4})$/);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) {
        setPregnancyError("Indique le mois prévu au format mm/aaaa (ex : 08/2026).");
        return;
      }
      dpaMois = `${m[2]}-${m[1]}`;
    }
    const ddr = ddrForm || (dpaMois ? ajouterJours(`${dpaMois}-15`, -280) : "");
    if (!ddr) {
      setPregnancyError("Indique la date de tes dernières règles ou ta date prévue d'accouchement.");
      return;
    }
    const aujourdhui = localDay(new Date());
    let ecoule = dayDiff(ddr, aujourdhui);
    let ddrFinale = ddr;
    // Mois prévu : le 15 du mois est une estimation, elle peut tomber jusqu'à ~3 semaines trop tard pour un début de grossesse
    if (!ddrForm && ecoule < 0 && ecoule >= -20) {
      ddrFinale = aujourdhui;
      ecoule = 0;
    }
    if (ecoule < 0 || ecoule > 294) {
      setPregnancyError("Cette date ne correspond pas à une grossesse en cours (42 semaines maximum).");
      return;
    }
    setDdrGrossesse(ddrFinale);
    setPregnancyError("");
    setShowPregnancyModal(false);
    setSituation('enceinte');
    setActiveTab('calendar');
    void desactiverSuiviCycle();
    setCurrentMonth(new Date());
  };

  const [selectedTodoDate, setSelectedTodoDate] = useState<string | null>(null);
  const [showTodoModal, setShowTodoModal] = useState(false);
  const [todoModalTab, setTodoModalTab] = useState<'todo' | 'quotidien' | 'jeux'>('todo');
  const [mesAffirmationsOuvertes, setMesAffirmationsOuvertes] = useState(false); // fenêtre « Mes affirmations » (clic sur le miroir)
  const [mesVisualisationsOuvertes, setMesVisualisationsOuvertes] = useState(false); // fenêtre « Mes visualisations » (clic sur l'appareil photo)
  const [rouesOuvertes, setRouesOuvertes] = useState(false);
  const [debutCarrousel, setDebutCarrousel] = useState(0);
  const [mesFilsRougesOuverts, setMesFilsRougesOuverts] = useState(false); // fenêtre « Mon fil rouge » (outil Fil Rouge) // onglet Bien-être : premier des 3 outils affichés // petit panneau des trois roues (clic sur le Wheel-Spinner)
  const [paletteOuverte, setPaletteOuverte] = useState(false); // petite frame des couleurs sous la palette (rubrique Quotidien)
  const [couleurQuotidien, setCouleurQuotidien] = useState<CouleurQuotidien>('violet'); // couleur des tâches du Quotidien
  const teinteQuotidien = COULEURS_QUOTIDIEN[couleurQuotidien];

  // Un clic ailleurs referme la frame des couleurs de la palette
  useEffect(() => {
    if (!paletteOuverte) return;
    const fermer = () => setPaletteOuverte(false);
    document.addEventListener("click", fermer);
    return () => document.removeEventListener("click", fermer);
  }, [paletteOuverte]);
  const [carteDefi, setCarteDefi] = useState<TodoItem | null>(null); // card d'un défi de roue (clic sur le défi dans la Todo-List)
  const [roueDefis, setRoueDefis] = useState<{ nom: string; image: string; categorie: CategorieRoue } | null>(null); // fenêtre « Mes défis … » (clic sur une tête de roue)
  const [todoInput, setTodoInput] = useState("");
  const [quotidienInput, setQuotidienInput] = useState("");
  // Dates de début et de fin (facultatives) d'une nouvelle tâche du Quotidien
  // Début : aujourd'hui par défaut (jamais avant)
  const [quotidienDu, setQuotidienDu] = useState(() => aujourdhuiTexte());
  const [quotidienAu, setQuotidienAu] = useState("");
  // Tâche du Quotidien dont on ajoute les dates (« Dates » du menu « … »)
  const [editionDates, setEditionDates] = useState<string | null>(null);
  const [draggedTodoId, setDraggedTodoId] = useState<string | null>(null);
  // Menu « … » d'une tâche (Supprimer, Modifier, Sous-tâche) : tâche concernée et position du bouton à l'écran
  // haut : ouvert sous le bouton ; bas : ouvert au-dessus (pas la place en dessous dans la fenêtre des tâches)
  const [menuTache, setMenuTache] = useState<{ id: string; haut?: number; bas?: number; droite: number } | null>(null);
  const [editionTache, setEditionTache] = useState<{ id: string; texte: string } | null>(null); // « Modifier »
  // Tâches dont les sous-tâches sont pliées (flèche) ; par défaut elles sont dépliées.
  // Gardé dans le navigateur comme les tâches : on retrouve le pliage laissé la dernière fois
  const [sousTachesRepliees, setSousTachesRepliees] = useState<Set<string>>(() => new Set());
  const basculerRepli = (todoId: string, replier: boolean) => {
    if (sousTachesRepliees.has(todoId) === replier) return;
    const next = new Set(sousTachesRepliees);
    if (replier) next.add(todoId);
    else next.delete(todoId);
    setSousTachesRepliees(next);
    if (loggedUser) localStorage.setItem(`sorea_sous_taches_pliees_${loggedUser.id}`, JSON.stringify([...next]));
  };
  const [editionSousTache, setEditionSousTache] = useState<{ tacheId: string; sousId: string; texte: string } | null>(null); // crayon d'une sous-tâche
  const [ajoutSousTache, setAjoutSousTache] = useState<{ id: string; texte: string } | null>(null); // « Sous-tâche »
  // Sous-tâche en cours de glisser-déposer (elle ne change de place qu'entre les sous-tâches de sa tâche)
  const [sousTacheGlissee, setSousTacheGlissee] = useState<{ tacheId: string; sousId: string } | null>(null);
  const [todosByDate, setTodosByDate] = useState<Record<string, TodoItem[]>>({});
  const [quotidienTodos, setQuotidienTodos] = useState<TodoItem[]>([]); // Liste globale partagée pour le Quotidien
  // Engagement Fil Rouge (7 jours) : tâche verrouillée du Quotidien, médaille du 7e jour, avertissements en douceur
  const [engagementFR, setEngagementFR] = useState<EtatEngagement | null>(null);
  const [medaillesFR, setMedaillesFR] = useState<string[]>([]); // 7e jours des séries réussies (médailles gagnées)
  const [parcoursFR, setParcoursFR] = useState<ParcoursFilRouge | null>(null); // jeux du Fil Rouge faits aujourd'hui
  // Parcours libre du jour (Fil Rouge joué hors série, depuis sa tâche ou « Je me lance ! »)
  const [parcoursLibreFR, setParcoursLibreFR] = useState<ParcoursFilRouge | null>(null);
  // Numérotation de la tâche du Fil Rouge engagé, comme dans le témoin : jeux terminés / jeux du Fil Rouge, ce jour-là
  // (aujourd'hui : progression en cours ; jours passés de l'engagement : validés ; jours à venir : 0)
  const compteFilRougeSerie = (t: TodoItem, jour: string | null): { faits: number; total: number } | null => {
    const e = engagementActif(engagementFR);
    if (!jour || !e || t.engagementFilRouge !== e.filRougeId || jour < e.debut || jour > e.fin) return null;
    const parcoursDuFil = parcoursFR?.filRougeId === e.filRougeId ? parcoursFR : null;
    const total = parcoursDuFil?.etapes.length ?? getAllFilRouges().find((f) => f.id === e.filRougeId)?.steps.length ?? 0;
    if (total === 0) return null;
    const aujourdhui = aujourdhuiTexte();
    const faits = jour < aujourdhui ? total : jour > aujourdhui ? 0 : Math.min(parcoursDuFil?.termines ?? 0, total);
    return { faits, total };
  };
  // Fil Rouge d'une tâche Fil Rouge : celui de l'engagement, ou retrouvé par son titre et son objectif
  // (comme lorsqu'on la lance)
  const filRougeDeTache = (t: TodoItem) => {
    const filsRouges = getAllFilRouges();
    if (t.engagementFilRouge) return filsRouges.find((f) => f.id === t.engagementFilRouge);
    if (t.jeu?.type !== 'filrouge') return undefined;
    return (
      filsRouges.find((f) => (f.title || "Sans titre") === t.jeu!.titre && f.objectif === t.jeu!.objectif) ??
      filsRouges.find((f) => (f.title || "Sans titre") === t.jeu!.titre)
    );
  };
  // Tâche Fil Rouge sous laquelle s'affiche un défi de roue tiré pendant sa routine (null : pas de tâche de ce
  // Fil Rouge ce jour-là, le défi reste une tâche à part). Série : la tâche de l'engagement en priorité.
  const parentDuDefi = (defi: TodoItem, liste: TodoItem[]) => {
    const fr = defi.filRougeDefi;
    if (!fr) return null;
    const candidats = liste.filter(
      (t) => t.jeu?.type === 'filrouge' && (t.engagementFilRouge ?? filRougeDeTache(t)?.id) === fr.filRougeId
    );
    return candidats.find((t) => !!t.engagementFilRouge === (fr.mode === 'engage')) ?? candidats[0] ?? null;
  };
  // Jeux faits ce jour-là, pour toute tâche Fil Rouge (en série ou non). Hors série : le Fil Rouge de la tâche
  // (retrouvé comme lorsqu'on la lance), avec les jeux du parcours du jour, libre ou engagé ;
  // jours passés : rien à vérifier (null) ; jours à venir : aucun jeu fait. Fil Rouge supprimé : null.
  const compteFilRouge = (t: TodoItem, jour: string | null): { faits: number; total: number } | null => {
    const serie = compteFilRougeSerie(t, jour);
    if (serie || !jour || t.jeu?.type !== 'filrouge') return serie;
    const aujourdhui = aujourdhuiTexte();
    if (jour < aujourdhui) return null;
    const filRouge = filRougeDeTache(t);
    const total = filRouge?.steps.length ?? 0;
    if (!filRouge || total === 0) return null;
    if (jour > aujourdhui) return { faits: 0, total };
    const faits = Math.max(
      ...[parcoursLibreFR, parcoursFR].map((p) => (p?.filRougeId === filRouge.id ? Math.min(p.termines, total) : 0))
    );
    return { faits, total };
  };
  // Compteur affiché à droite de la tâche : seulement pour le Fil Rouge en série (comme le témoin)
  const progressionFilRouge = (t: TodoItem, jour: string | null): string | null => {
    const c = compteFilRougeSerie(t, jour);
    return c ? `${c.faits}/${c.total}` : null;
  };
  // Tâche venue du Quotidien (classique, de jeu, Fil Rouge en série ou non…) affichée un jour à venir :
  // elle ne se coche pas avant son jour (ni elle, ni ses sous-tâches)
  const quotidienAVenir = (t: { id: string }, jour: string | null) =>
    t.id.startsWith('q-') && !!jour && jour > aujourdhuiTexte();
  // Tâche de la rubrique Bien-être (Miroir, Visualisation, Fil Rouge en série ou non, défi d'une roue) :
  // pas de sous-tâches
  const estTacheBienEtre = (t: TodoItem) => !!(t.jeu || t.category || t.engagementFilRouge || t.defiRoueFilRouge);
  // Tâche Fil Rouge (en série ou non) dont les jeux du jour ne sont pas tous faits : sa case ne se coche pas encore
  const filRougeIncomplet = (t: TodoItem, jour: string | null) => {
    const c = compteFilRouge(t, jour);
    return !!c && c.faits < c.total;
  };
  const [avertissementFR, setAvertissementFR] = useState<'supprimer' | 'retirer' | 'doublon' | 'incomplet' | 'verrouille' | null>(null);
  // Pour 'incomplet' : jeux faits ce jour-là, titre du Fil Rouge de la tâche, jour de la tâche
  const [jeuxRestantsFR, setJeuxRestantsFR] = useState<{ faits: number; total: number; titre: string; jour: string } | null>(null);
  const tacheVerrouillee = (t?: TodoItem) => {
    const e = engagementActif(engagementFR);
    return !!t?.engagementFilRouge && !!e && t.engagementFilRouge === e.filRougeId;
  };
  // Tâche liée à un Fil Rouge (en série ou non), y compris un défi de roue de la routine : une fois ses jeux du jour
  // terminés, sa case se coche toute seule et ne se décoche plus (sinon la série du jour serait perdue).
  const estTacheFilRouge = (t?: TodoItem) =>
    !!(t && (t.jeu?.type === 'filrouge' || t.engagementFilRouge || t.defiRoueFilRouge || t.filRougeDefi));
  const filRougeComplet = (t: TodoItem, jour: string | null) => {
    const c = compteFilRouge(t, jour);
    return !!c && c.total > 0 && c.faits >= c.total;
  };

  // L'engagement change (lancement, jeu terminé, abandon, minuit…) : Quotidien et Todo-List suivent
  useEffect(() => {
    const synchroniser = () => {
      const e = etatEngagement();
      setEngagementFR(e);
      setMedaillesFR(lireMedailles().map((m) => m.date));
      setParcoursFR(lireParcours());
      setParcoursLibreFR(lireParcours("libre"));
      setQuotidienTodos((prev) => synchroQuotidienEngagement(prev, e));
      setTodosByDate((prev) => synchroTodosEngagement(prev, e));
    };
    window.addEventListener(EVENEMENT_PARCOURS, synchroniser);
    window.addEventListener(EVENEMENT_FUSEAU, synchroniser); // fuseau du compte connu : « aujourd'hui » recalculé
    window.addEventListener('storage', synchroniser);
    window.addEventListener('focus', synchroniser);
    return () => {
      window.removeEventListener(EVENEMENT_PARCOURS, synchroniser);
      window.removeEventListener(EVENEMENT_FUSEAU, synchroniser);
      window.removeEventListener('storage', synchroniser);
      window.removeEventListener('focus', synchroniser);
    };
  }, []);

  // Fil Rouge : dès que tous les jeux du jour sont terminés, la tâche se coche toute seule — l'utilisatrice n'a pas
  // à la cocher, et la case restera verrouillée (voir toggleTodo). La série du jour est acquise par le jeu lui-même.
  useEffect(() => {
    const jour = aujourdhuiTexte();
    const actifs = quotidiensActifs(jour);
    const quotFRComplets = quotidienTodos.filter(
      (q) => actifs.includes(q.id) && estTacheFilRouge(q) && filRougeComplet(q, jour)
    );
    setTodosByDate((prev) => {
      const dayList = prev[jour] || [];
      let change = false;
      let maj = dayList.map((t) => {
        if (!t.completed && estTacheFilRouge(t) && filRougeComplet(t, jour)) {
          change = true;
          return { ...t, completed: true };
        }
        return t;
      });
      // Tâche Fil Rouge venue du Quotidien, pas encore inscrite dans le jour : on l'ajoute, cochée
      for (const q of quotFRComplets) {
        if (!maj.some((t) => t.id === q.id)) {
          maj = [...maj, { ...q, periodes: undefined, exclus: undefined, completed: true }];
          change = true;
        }
      }
      return change ? { ...prev, [jour]: maj } : prev;
    });
  }, [parcoursFR, parcoursLibreFR, quotidienTodos]);
  const [loggedUser, setLoggedUser] = useState<{ id: string; email: string } | null>(null);
  // Jour et mois de son anniversaire (donnés à l'inscription) : gâteau et feu d'artifice ce jour-là, chaque année
  const [anniversaire, setAnniversaire] = useState<{ mois: number; jour: number } | null>(null);
  const [phaseFilters, setPhaseFilters] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'calendar' | 'todo'>('calendar'); // État pour pour basculer entre 'calendar' et 'todo'

  //NOUVEAU : Vérifier si la date correspond à aujourd'hui et s'il y a une notification active

      const [hasNotif, setHasNotif] = useState(false);



      useEffect(() => {

  const checkNotif = () => {

    if (typeof window !== 'undefined') {
const active = localStorage.getItem('sorea_has_notification') === 'true' || localStorage.getItem('sorea_todo_notification') === 'true';
      setHasNotif(active);
    }
  };

  checkNotif();

  window.addEventListener('sorea_notification_update', checkNotif);

  window.addEventListener('storage', checkNotif);

  return () => {

    window.removeEventListener('sorea_notification_update', checkNotif);

    window.removeEventListener('storage', checkNotif);

  };

}, []);

  // ── Agenda enregistré en base (src/lib/todoServeur.ts) ──
  // compteRef : compte dont l'agenda est affiché (lu par les écoutes, sans valeur figée au premier rendu)
  // dernierEnvoiRef : agenda tel qu'il est déjà en base, jour par jour ; seuls les jours modifiés repartent.
  // null tant que l'agenda n'est pas chargé : rien n'est écrit (ni dans le navigateur, ni en base) avant.
  const compteRef = useRef<string | null>(null);
  const dernierEnvoiRef = useRef<{ jours: Record<string, string>; quotidien: string } | null>(null);
  const instantane = (jours: Record<string, TodoItem[]>, quotidien: TodoItem[]) => ({
    jours: Object.fromEntries(Object.entries(jours).map(([j, t]) => [j, JSON.stringify(t)])),
    quotidien: JSON.stringify(quotidien),
  });

  // Agenda chargé (base, ou copie du navigateur hors connexion) : il devient la référence, puis l'engagement
  // Fil Rouge est appliqué (ses changements, eux, partent en base)
  const appliquerAgenda = (agenda: Agenda) => {
    const engagement = etatEngagement();
    const jours = agenda.jours as unknown as Record<string, TodoItem[]>;
    const quotidien = agenda.quotidien as unknown as TodoItem[];
    dernierEnvoiRef.current = instantane(jours, quotidien);
    setTodosByDate(synchroTodosEngagement(jours, engagement));
    setQuotidienTodos(synchroQuotidienEngagement(quotidien, engagement));
  };

  useEffect(() => {
    if (!loggedUser || !dernierEnvoiRef.current) return;
    const compte = String(loggedUser.id);
    ecrireAgendaLocal(compte, { jours: todosByDate as unknown as Agenda['jours'], quotidien: quotidienTodos as unknown as Taches });
    const avant = dernierEnvoiRef.current;
    const jours = new Set([...Object.keys(avant.jours), ...Object.keys(todosByDate)]);
    jours.forEach((jour) => {
      const taches = todosByDate[jour] ?? [];
      if (JSON.stringify(taches) !== (avant.jours[jour] ?? "[]")) {
        pousserTodos(compte, "jour", { jour, taches });
      }
    });
    if (JSON.stringify(quotidienTodos) !== avant.quotidien) pousserTodos(compte, "quotidien", { taches: quotidienTodos });
    dernierEnvoiRef.current = instantane(todosByDate, quotidienTodos);
  }, [todosByDate, quotidienTodos, loggedUser]);

  // Rafraîchissement : tâche ajoutée par une roue (même navigateur, autre onglet ou page), ou modifiée sur un autre
  // appareil (relu en base au retour sur l'onglet). Le compte est lu dans compteRef : jamais celui d'un autre.
  useEffect(() => {
    const recharger = () => {
      const compte = compteRef.current;
      if (compte) appliquerAgenda(lireAgendaLocal(compte));
    };
    const surStorage = (e: StorageEvent) => {
      const compte = compteRef.current;
      if (compte && (e.key === cleTodos(compte) || e.key === cleQuotidien(compte))) recharger();
    };
    const surFocus = () => {
      const compte = compteRef.current;
      if (compte) void synchroniserTodos(compte).then((agenda) => agenda && appliquerAgenda(agenda));
    };
    window.addEventListener('storage', surStorage);
    window.addEventListener(EVENEMENT_TODOS, recharger);
    window.addEventListener('focus', surFocus);
    return () => {
      window.removeEventListener('storage', surStorage);
      window.removeEventListener(EVENEMENT_TODOS, recharger);
      window.removeEventListener('focus', surFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tâches du Quotidien présentes dans la Todo-List de ce jour (par leur « + »)
  const quotidiensActifs = (jour: string) => quotidienTodos.filter((t) => estActifLe(t, jour)).map((t) => t.id);

  // Une tâche enregistrée un jour est-elle affichée ce jour-là ? Tâche normale : oui. Copie d'une tâche du Quotidien
  // (cochée, déplacée…) : si la tâche est active ce jour-là ou, pour un jour passé, si elle a été supprimée du
  // Quotidien (son historique reste dans l'agenda)
  const tacheDuJourVisible = (t: { id: string }, jour: string, actifs: string[]) =>
    !t.id.startsWith('q-') ||
    actifs.includes(t.id) ||
    (jour < aujourdhuiTexte() && !quotidienTodos.some((q) => q.id === t.id));

  // Retire des tâches du Quotidien, et de la Todo-List des jours où elles étaient cochées
  // (à partir de depuisLe seulement si précisé : les jours passés gardent alors leur historique)
  const retirerDuQuotidien = (ids: string[], depuisLe?: string) => {
    if (ids.length === 0) return;
    const concerne = (dateKey: string) => !depuisLe || dateKey >= depuisLe;
    setQuotidienTodos((prev) => prev.filter((todo) => !ids.includes(todo.id)));
    setTodosByDate((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((dateKey) => {
        if (!concerne(dateKey)) return;
        const filtered = updated[dateKey].filter((todo) => !ids.includes(todo.id));
        if (filtered.length > 0) {
          updated[dateKey] = filtered;
        } else {
          delete updated[dateKey];
        }
      });
      return updated;
    });
  };

  const fetchLoggedUser = async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return;
      const data = await res.json();
      const user = data.user;
      if (user?.id) {
        const compte = String(user.id);
        compteRef.current = compte;
        // Tâches enregistrées sans compte par d'anciennes versions : jamais reprises par un compte
        localStorage.removeItem('sorea_todos_default');
        // Agenda lu en base (la 1re fois, l'agenda de ce navigateur pour ce compte y est transféré) ;
        // hors connexion, la copie du navigateur
        const agenda = (await synchroniserTodos(compte)) ?? lireAgendaLocal(compte);
        setLoggedUser({ id: user.id, email: user.email });
        // Date enregistrée à minuit UTC : jour et mois lus en UTC (le même jour partout)
        const naissance = user.birthDate ? new Date(user.birthDate) : null;
        setAnniversaire(naissance && !isNaN(naissance.getTime()) ? { mois: naissance.getUTCMonth(), jour: naissance.getUTCDate() } : null);
        // Engagement Fil Rouge : tâche verrouillée du Quotidien (ajoutée, ou retirée si l'engagement est fini)
        const engagement = etatEngagement();
        setEngagementFR(engagement);
        setMedaillesFR(lireMedailles().map((m) => m.date));
        setParcoursFR(lireParcours());
        setParcoursLibreFR(lireParcours("libre"));
        appliquerAgenda(agenda);
        // Couleur choisie pour le Quotidien (violet si rien n'a encore été choisi)
        const couleurEnregistree = localStorage.getItem(`sorea_quotidien_couleur_${user.id}`);
        if (estCouleurQuotidien(couleurEnregistree)) {
          setCouleurQuotidien(couleurEnregistree);
        }
        // Sous-tâches pliées la dernière fois
        try {
          const pliees: unknown = JSON.parse(localStorage.getItem(`sorea_sous_taches_pliees_${user.id}`) ?? "[]");
          if (Array.isArray(pliees)) setSousTachesRepliees(new Set(pliees.filter((x): x is string => typeof x === "string")));
        } catch {
          // valeur illisible : tout reste déplié
        }
        // Vue du calendrier et dernier onglet utilisés, mémorisés par compte
        const vueSauvee = localStorage.getItem(`sorea_vue_empilee_${user.id}`);
        if (vueSauvee !== null) setVueEmpilee(vueSauvee === "1");
        else setVueEmpilee(window.innerWidth < 768); // pas encore de choix : empilée par défaut sur mobile, grille sur ordinateur
        const ongletSauve = localStorage.getItem(`sorea_onglet_calendrier_${user.id}`);
        if (ongletSauve === "calendar" || ongletSauve === "todo") setActiveTab(ongletSauve);
        // Défis de roue : au bout de 7 jours, ils ne sont plus visibles dans le Quotidien (visibleAuQuotidien)
        // et leur période s'arrête (estActifLe) ; les jours passés de la Todo-List gardent leur historique
      }
    } catch (e) {
      console.error("Impossible de récupérer l'utilisateur connecté", e);
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await fetch("/api/menstrual-profile");
      if (!res.ok) return;
      const data = await res.json();
      setProfile(data.profile);
      setCycleInfo(data.cycleInfo);
      setHistory(data.history ?? []);
      setDerniereRegleConnue(data.lastKnownPeriodStart ?? "");
      setIsActiveForm(data.profile.isActive);
      // Situation lue en base au premier chargement seulement (ensuite l'état local fait foi et part au serveur)
      const premierChargement = !situationChargeeRef.current;
      const situationSauvee = situationChargeeRef.current ? situation : appliquerSituation(data.profile);
      situationChargeeRef.current = true;
      if (premierChargement) ouvrirVousEtesSiDemande();
      // Mode discret lu en base au premier chargement seulement (ensuite l'état local fait foi et part au serveur)
      if (!modeDiscretChargeRef.current) {
        modeDiscretChargeRef.current = true;
        setIsSnowflakeMode(lireModeDiscret(data.profile.discreetMode));
      }
      // Suivi désactivé : on bascule sur l'Agenda Todo-List, SAUF si l'utilisatrice a déjà un onglet mémorisé
      const ongletMemorise = compteRef.current ? localStorage.getItem(`sorea_onglet_calendrier_${compteRef.current}`) : null;
      if (!ongletMemorise && !data.profile.isActive && situationSauvee !== 'enceinte' && situationSauvee !== 'menopausee' && situationSauvee !== 'postpartum') {
        setActiveTab('todo');
      }
      setCycleLengthForm(data.profile.cycleLength);
      setPeriodLengthForm(data.profile.periodLength);
      if (data.profile.lastPeriodStartDate) {
        setLastPeriodStartForm(new Date(data.profile.lastPeriodStartDate).toISOString().split("T")[0]);
      } else {
        setLastPeriodStartForm("");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Exécute les requêtes une seule fois à l'initialisation du composant
    void fetchProfile();
    void fetchLoggedUser();
    // (rafraîchissement de l'agenda : voir l'écoute « Rafraîchissement » plus haut)
  }, []); // Dépendance vide [] pour éviter de relancer les requêtes en boucle

  // Boutons « Mes règles continuent » / « Mes règles sont finies » : enregistrent la durée réelle des règles
  // jour : le jour sélectionné dans le calendrier (aujourd'hui, ou un jour passé pour corriger après coup)
  // true : enregistré ; 'refus' : refusé par le serveur avec une explication (affichée dans une fenêtre SOREA) ;
  // false : échec (connexion, serveur indisponible…)
  const updatePeriod = async (action: "continues" | "ended", jour: string): Promise<boolean | 'refus'> => {
    try {
      const res = await fetch("/api/menstrual-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodAction: action, day: jour }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Message SOREA (plus de fenêtre grise du navigateur), avec un lien éventuel vers l'espace personnel
        if (data?.error) {
          setMessageCalendrier({ titre: data.titre ?? "Impossible pour le moment", texte: data.error, lien: data.lien });
          return 'refus';
        }
        return false;
      }
      setProfile(data.profile);
      setCycleInfo(data.cycleInfo);
      setHistory(data.history ?? []);
      setDerniereRegleConnue(data.lastKnownPeriodStart ?? "");
      setPeriodLengthForm(data.profile.periodLength);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  // Bouton « Mes règles ont commencé aujourd'hui / ce jour-là » : enregistre le jour sélectionné dans le calendrier
  // (aujourd'hui, ou un jour passé noté après coup) comme début du nouveau cycle
  const startNewCycle = async (jour: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/menstrual-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: true,
          lastPeriodStartDate: jour,
        }),
      });
      if (!res.ok) return false;

      const data = await res.json();
      setProfile(data.profile);
      setCycleInfo(data.cycleInfo);
      setHistory(data.history ?? []);
      setDerniereRegleConnue(data.lastKnownPeriodStart ?? "");
      setLastPeriodStartForm(jour);
      setCycleLengthForm(data.profile.cycleLength);
      setPeriodLengthForm(data.profile.periodLength);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const saveSettings = async () => {
    try {
      const res = await fetch("/api/menstrual-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: isActiveForm,
          cycleLength: cycleLengthForm,
          periodLength: periodLengthForm,
          lastPeriodStartDate: isActiveForm ? lastPeriodStartForm : null,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setProfile(data.profile);
      setCycleInfo(data.cycleInfo);
      setHistory(data.history ?? []);
      setDerniereRegleConnue(data.lastKnownPeriodStart ?? "");
      if (!data.profile.isActive) {
        setActiveTab('todo');
      }
      setShowSettings(false);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchSymptom = async (date: Date) => {
    try {
      const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      const dateStr = localDate.toISOString().split("T")[0];
      const res = await fetch(`/api/symptoms?date=${dateStr}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.log) {
        setSymptomLog({
          flow: data.log.flow,
          mood: data.log.mood,
          physicalSymptoms: data.log.physicalSymptoms,
        });
        setResultatSummary(data.log.note ?? "");
        setLogEnregistre({
          flow: data.log.flow ?? null,
          mood: data.log.mood ?? null,
          physicalSymptoms: data.log.physicalSymptoms ?? null,
          note: data.log.note ?? null,
        });
        // Initialisation des états multiples si enregistrés
        const moods = data.log.mood ? data.log.mood.split(', ').map(humeurActuelle) : [];
        const physicals = data.log.physicalSymptoms ? data.log.physicalSymptoms.split(', ') : [];
        setSelectedMoods(moods);
        setTempSelectedMoods(moods);
        setSelectedPhysicalSymptoms(physicals);
        setTempSelectedPhysicalSymptoms(physicals);
        // Flux propre à ce jour (sinon le flux validé un autre jour serait réenregistré ici)
        setConfirmedFlux(data.log.flow ?? null);
      } else {
        setConfirmedFlux(null);
        setSymptomLog({ flow: null, mood: null, physicalSymptoms: null });
        setLogEnregistre({ flow: null, mood: null, physicalSymptoms: null, note: null });
        setResultatSummary("");
        setSelectedMoods([]);
        setTempSelectedMoods([]);
        setSelectedPhysicalSymptoms([]);
        setTempSelectedPhysicalSymptoms([]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Humeurs et symptômes personnalisés : enregistrés sur le compte (/api/symptoms/personnalisations),
  // ils restent après un rafraîchissement, une déconnexion ou sur un autre appareil
  useEffect(() => {
    let actif = true;
    fetch("/api/symptoms/personnalisations")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!actif || !data) return;
        // Humeurs personnalisées qui doublent une humeur de la liste (ex. « Réservée ») : retirées du compte
        const humeurs: string[] = data.humeurs ?? [];
        const sansDoublon = humeurs.filter((h) => !estHumeurDeBase(h));
        setCustomMoodsList(sansDoublon);
        if (sansDoublon.length !== humeurs.length) enregistrerPersonnalisations({ humeurs: sansDoublon });
        setCustomPhysicalsList(data.symptomes ?? []);
      })
      .catch((e) => console.error(e));
    return () => {
      actif = false;
    };
  }, []);

  const enregistrerPersonnalisations = (listes: { humeurs?: string[]; symptomes?: string[] }) => {
    fetch("/api/symptoms/personnalisations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(listes),
    }).catch((e) => console.error(e));
  };

  const handleAddCustomMood = () => {
    const trimmed = customMood.trim();
    if (!trimmed) return;
    const word = trimmed.split(/\s+/)[0];
    // Humeur déjà proposée (liste ou humeurs personnalisées, majuscules comprises) : pas de doublon, elle est
    // simplement sélectionnée, pour montrer qu'elle est déjà utilisable. On compare le texte entier (humeurs de
    // plusieurs mots) puis son premier mot (une humeur personnalisée n'en garde qu'un).
    const memeHumeur = (a: string, b: string) => a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");
    const toutes = [...POSITIVE_MOODS, ...NEGATIVE_MOODS, ...customMoodsList];
    const existante = toutes.find((m) => memeHumeur(m, trimmed)) ?? toutes.find((m) => memeHumeur(m, word));
    if (existante) {
      setTempSelectedMoods((prev) => (prev.includes(existante) ? prev : [...prev, existante]));
      setIsMoodValidated(false);
    } else if (word) {
      const nouvelle = [...customMoodsList, word];
      setCustomMoodsList(nouvelle);
      enregistrerPersonnalisations({ humeurs: nouvelle });
      setIsMoodValidated(false);
    }
    setCustomMood("");
  };

  const handleRemoveCustomMood = (moodToRemove: string) => {
    // Supprimer de la liste personnalisée (et du compte)
    const restante = customMoodsList.filter(m => m !== moodToRemove);
    setCustomMoodsList(restante);
    enregistrerPersonnalisations({ humeurs: restante });
    // S'assurer de la désélectionner si elle était cochée
    setTempSelectedMoods(prev => prev.filter(m => m !== moodToRemove));
    setSelectedMoods(prev => prev.filter(m => m !== moodToRemove));
    setIsMoodValidated(false);
  };

  const handleAddCustomPhysical = () => {
    const trimmed = customPhysical.trim();
    if (!trimmed) return;
    if (!customPhysicalsList.includes(trimmed)) {
      const nouvelle = [...customPhysicalsList, trimmed];
      setCustomPhysicalsList(nouvelle);
      enregistrerPersonnalisations({ symptomes: nouvelle });
      setIsPhysicalValidated(false);
    }
    setCustomPhysical("");
  };

  const handleRemoveCustomPhysical = (physicalToRemove: string) => {
    const restante = customPhysicalsList.filter(p => p !== physicalToRemove);
    setCustomPhysicalsList(restante);
    enregistrerPersonnalisations({ symptomes: restante });
    setTempSelectedPhysicalSymptoms(prev => prev.filter(p => p !== physicalToRemove));
    setSelectedPhysicalSymptoms(prev => prev.filter(p => p !== physicalToRemove));
    setIsPhysicalValidated(false);
  };

  const handleDayClick = (day: number) => {
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    if (activeTab === 'calendar') {
      setSelectedDate(date);
      fetchSymptom(date);
    } else {
      setSelectedDate(null);
    }
    setSelectedTodoDate(localDay(date));
    
    // Dès que l'utilisatrice clique sur une date dans l'onglet todo, on considère qu'elle a vu la notification et on la retire
    if (activeTab === 'todo' && hasNotif) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('sorea_todo_notification');
        localStorage.removeItem('sorea_has_notification');
        setHasNotif(false);
        window.dispatchEvent(new Event('sorea_notification_update'));
      }
    }

    // Ouverture de la modale todo sur l'onglet todo, ou de la modale de suivi quotidien sur l'onglet calendrier
    if (loggedUser && activeTab === 'todo') {
      setShowTodoModal(true);
    }
  };

  const closeTodoModal = () => {
    setShowTodoModal(false);
    setSelectedTodoDate(null);
    setRouesOuvertes(false);
  };

  // Panneau des têtes de roue : un clic n'importe où le referme, sauf pendant que « Mes défis … » est ouverte
  // (fermer cette fenêtre-là, par sa croix ou autrement, laisse le panneau ouvert). Écouté au tour suivant,
  // pour ne pas compter le clic qui vient de l'ouvrir ou de fermer « Mes défis … ».
  useEffect(() => {
    if (!rouesOuvertes || roueDefis) return;
    const fermer = () => setRouesOuvertes(false);
    const ecoute = window.setTimeout(() => document.addEventListener("click", fermer), 0);
    return () => {
      window.clearTimeout(ecoute);
      document.removeEventListener("click", fermer);
    };
  }, [rouesOuvertes, roueDefis]);

  // Persistance des filtres de phases/saisons : enregistrés explicitement à chaque action de l'utilisatrice,
  // pour survivre à un changement de page, un rechargement ou une déconnexion (le localStorage n'est pas vidé à la déconnexion).
  const CLE_FILTRES_PHASES = "sorea_phase_filters";
  const enregistrerFiltresPhases = (next: string[]) => {
    try {
      localStorage.setItem(CLE_FILTRES_PHASES, JSON.stringify(next));
    } catch {
      /* localStorage indisponible : rien à enregistrer */
    }
  };

  const togglePhaseFilter = (phase: string) => {
    setPhaseFilters((prev) => {
      const next = prev.includes(phase) ? prev.filter((item) => item !== phase) : [...prev, phase];
      enregistrerFiltresPhases(next);
      return next;
    });
  };

  const reinitialiserFiltresPhases = () => {
    setPhaseFilters([]);
    enregistrerFiltresPhases([]);
  };

  // Rechargement des filtres sauvegardés au montage (lecture seule : aucune écriture ici, pour ne rien écraser).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CLE_FILTRES_PHASES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setPhaseFilters(parsed);
      }
    } catch {
      /* localStorage indisponible : on garde les filtres vides */
    }
  }, []);

  // Couleur du stroke d'un filtre sélectionné, variable selon le mode affiché (Phase vs Saison / mode discret).
  const couleurStrokeFiltre = (saison: string): string => {
    switch (saison) {
      case "Printemps": return "var(--color-SOREA-R2)";
      case "Été":       return "var(--color-SOREA-J1)";
      case "Automne":   return "var(--color-Or)";
      case "Hiver":     return isSnowflakeMode ? "var(--color-SOREA-B1)" : "var(--color-SOREA-R1)";
      default:          return "var(--color-SOREA-V1)";
    }
  };

  const handleDragStart = (id: string) => {
    setDraggedTodoId(id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetId: string) => {
    if (!draggedTodoId || draggedTodoId === targetId) return;

    if (todoModalTab === 'quotidien') {
      const draggedIndex = quotidienTodos.findIndex(t => t.id === draggedTodoId);
      const targetIndex = quotidienTodos.findIndex(t => t.id === targetId);
      if (draggedIndex === -1 || targetIndex === -1) return;

      const updated = [...quotidienTodos];
      const [removed] = updated.splice(draggedIndex, 1);
      updated.splice(targetIndex, 0, removed);

      setQuotidienTodos(updated);
      setDraggedTodoId(null);
    } else {
      if (!selectedTodoDate) return;
      const jour = selectedTodoDate;
      const listeDuJour = todosByDate[jour] || [];
      // Liste affichée dans la Todo-List : tâches du jour + tâches du Quotidien actives ce jour-là.
      // Une tâche du Quotidien pas encore cochée n'est pas enregistrée dans le jour (elle est seulement affichée) :
      // on la retrouve ici pour pouvoir la déplacer elle aussi.
      const actifs = quotidiensActifs(jour);
      const affichee = [
        ...listeDuJour.filter((t) => tacheDuJourVisible(t, jour, actifs)),
        ...quotidienTodos.filter((q) => actifs.includes(q.id) && !listeDuJour.some((t) => t.id === q.id)),
      ];
      const draggedIndex = affichee.findIndex(t => t.id === draggedTodoId);
      const targetIndex = affichee.findIndex(t => t.id === targetId);
      if (draggedIndex === -1 || targetIndex === -1) return;

      const updated = [...affichee];
      const [removed] = updated.splice(draggedIndex, 1);
      updated.splice(targetIndex, 0, removed);

      // L'ordre est enregistré dans le jour : une tâche du Quotidien y entre comme copie non cochée
      // (sans ses périodes ni ses jours exclus, comme lorsqu'on la coche) ; rien ne change pour les autres jours
      const duJour = new Map(listeDuJour.map((t) => [t.id, t]));
      const ordonnee = updated.map((t) => duJour.get(t.id) ?? { ...t, periodes: undefined, exclus: undefined, completed: false });
      const nonAffichees = listeDuJour.filter((t) => !updated.some((u) => u.id === t.id));

      setTodosByDate(prev => ({
        ...prev,
        [jour]: [...ordonnee, ...nonAffichees]
      }));
      setDraggedTodoId(null);
    }
  };

  const addTodo = () => {
    if (!selectedTodoDate) return;
    const trimmed = todoInput.trim();
    if (!trimmed) return;
    setTodosByDate((prev) => {
      const current = prev[selectedTodoDate] || [];
      return {
        ...prev,
        [selectedTodoDate]: [
          ...current,
          { id: `${selectedTodoDate}-${Date.now()}`, text: trimmed, completed: false },
        ],
      };
    });
    setTodoInput("");
  };

  const addQuotidienTodo = () => {
    const trimmed = quotidienInput.trim();
    if (!trimmed) return;
    const newId = `q-${Date.now()}`;
    // Dates : la tâche est dans la Todo-List de chaque jour de l'intervalle (une fin seule : à partir du jour ouvert)
    // (jamais une date passée : le début est au plus tôt aujourd'hui)
    const aujourdhui = aujourdhuiTexte();
    const debut = quotidienDu || (quotidienAu ? aujourdhui : "");
    const du = debut && debut < aujourdhui ? aujourdhui : debut;
    const au = quotidienAu && quotidienAu >= du ? quotidienAu : undefined;
    const nouvelle: TodoItem = { id: newId, text: trimmed, completed: false };

    setQuotidienTodos((prev) => [...prev, du ? avecSesDates(nouvelle, du, au) : nouvelle]);

    setQuotidienInput("");
    setQuotidienDu(aujourdhui);
    setQuotidienAu("");
  };

  // Dates d'une tâche du Quotidien changées dans le Quotidien (début vidé : plus de dates)
  const changerDates = (todoId: string, du: string, au?: string) => {
    if (du && au && au < du) return; // fin avant le début : rien ne change
    // Pas de date passée : un nouveau début ou une fin avant aujourd'hui ne change rien
    // (un début déjà passé, lui, reste tel quel quand on change seulement la fin)
    const aujourdhui = aujourdhuiTexte();
    const ancienDu = quotidienTodos.find((t) => t.id === todoId)?.bornes?.du;
    if ((du && du < aujourdhui && du !== ancienDu) || (au && au < aujourdhui)) return;
    setQuotidienTodos((prev) => prev.map((t) => (t.id === todoId ? avecSesDates(t, du, au) : t)));
    if (!du) setEditionDates(null);
  };

  // Onglet Bien-être : ajoute une tâche de jeu (Miroir ou Visualisation) dans la Todo-List du jour affiché
  // ou dans le Quotidien, puis ouvre la rubrique concernée. Elle se coche, se déplace et se supprime comme les autres.
  const ajouterTacheJeu = (cible: 'todo' | 'quotidien', type: TypeJeu, titre: string, objectif?: string) => {
    const texte = texteTacheJeu(type, titre, objectif);
    // Fil Rouge de l'engagement : déjà dans le Quotidien, on ne l'ajoute pas une deuxième fois
    const engage = engagementActif(engagementFR);
    if (type === 'filrouge' && engage && texte === texteEngagement(engage)) {
      setAvertissementFR('doublon');
      return;
    }
    const jeu = { type, titre, objectif };
    // Soit l'un, soit l'autre : la tâche quitte l'autre rubrique avant d'arriver dans celle choisie
    if (cible === 'todo') {
      if (!selectedTodoDate) return;
      // Retirée du Quotidien (et des jours où son « + » l'avait ajoutée à la Todo-List)
      retirerDuQuotidien(quotidienTodos.filter((t) => t.text === texte).map((t) => t.id));
      setTodosByDate((prev) => {
        const current = prev[selectedTodoDate] || [];
        if (current.some((t) => t.text === texte && !t.id.startsWith('q-'))) return prev;
        return {
          ...prev,
          [selectedTodoDate]: [...current, { id: `${selectedTodoDate}-${Date.now()}`, text: texte, completed: false, jeu }],
        };
      });
    } else {
      // Retirée de la Todo-List du jour ouvert
      if (selectedTodoDate) {
        setTodosByDate((prev) => {
          const current = prev[selectedTodoDate] || [];
          const next = current.filter((t) => !(t.text === texte && !t.id.startsWith('q-')));
          if (next.length === current.length) return prev;
          const copy = { ...prev };
          if (next.length) copy[selectedTodoDate] = next;
          else delete copy[selectedTodoDate];
          return copy;
        });
      }
      setQuotidienTodos((prev) =>
        prev.some((t) => t.text === texte) ? prev : [...prev, { id: `q-${Date.now()}`, text: texte, completed: false, jeu }]
      );
    }
    setMesAffirmationsOuvertes(false);
    setMesVisualisationsOuvertes(false);
    setTodoModalTab(cible);
    setRouesOuvertes(false);
  };

  // Rubrique où se trouve une tâche de jeu : Todo-List du jour ouvert, Quotidien, ou nulle part
  const rubriqueTacheJeu = (type: TypeJeu, titre: string, objectif?: string): 'todo' | 'quotidien' | null => {
    const texte = texteTacheJeu(type, titre, objectif);
    if (selectedTodoDate && (todosByDate[selectedTodoDate] || []).some((t) => t.text === texte && !t.id.startsWith('q-'))) return 'todo';
    if (quotidienTodos.some((t) => t.text === texte)) return 'quotidien';
    return null;
  };

  // Todo-List du jour ouvert : tâches du jour et tâches du Quotidien actives ce jour-là (dans l'ordre du jour)
  const tachesDuJourAffichees = (): TodoItem[] => {
    if (!selectedTodoDate) return [];
    const activeQuotIds = quotidiensActifs(selectedTodoDate);
    const dayList = todosByDate[selectedTodoDate] || [];
    // État du jour (case, sous-tâches cochées) des tâches du Quotidien, repris de leur copie du jour
    const syncedQuotTodos = quotidienTodos
      .filter((q) => activeQuotIds.includes(q.id))
      .map((q) => {
        const foundInDate = dayList.find((t) => t.id === q.id);
        return { ...q, completed: foundInDate?.completed ?? false, sousTaches: sousTachesDuJour(q, foundInDate) };
      });
    const dayListIds = dayList.map((t) => t.id);
    return [
      ...dayList
        .filter((t) => tacheDuJourVisible(t, selectedTodoDate, activeQuotIds))
        .map((t) => syncedQuotTodos.find((q) => q.id === t.id) || t),
      ...syncedQuotTodos.filter((q) => !dayListIds.includes(q.id)),
    ];
  };

  // Tâches de la rubrique ouverte. Todo-List : sans les défis de roue affichés en sous-tâches de leur Fil Rouge
  const tachesDeLaRubrique = (): TodoItem[] => {
    if (todoModalTab !== 'todo') return quotidienTodos.filter((t) => visibleAuQuotidien(t, selectedTodoDate));
    const liste = tachesDuJourAffichees();
    return liste.filter((t) => !parentDuDefi(t, liste));
  };

  // Défis de roue tirés pendant la routine de cette tâche Fil Rouge, ce jour-là (ses sous-tâches)
  const defisSousFilRouge = (fr: TodoItem): TodoItem[] => {
    if (fr.jeu?.type !== 'filrouge') return [];
    const liste = tachesDuJourAffichees();
    return liste.filter((t) => parentDuDefi(t, liste)?.id === fr.id);
  };

  // Fonction pour basculer (sélectionner/désélectionner) une tâche quotidienne vers la Todo-List
  // « + » : la tâche entre dans la Todo-List à partir du jour ouvert (sans fin ; 7 jours pour un défi de roue)
  // « - » : elle en sort à partir du jour ouvert (les jours d'avant gardent leur historique)
  const toggleQuotidienSelection = (todo: TodoItem) => {
    if (!selectedTodoDate) return;
    if (tacheVerrouillee(todo)) {
      setAvertissementFR('retirer'); // gérée par l'engagement : pas de « - » ni de « + » à la main
      return;
    }
    const jour = selectedTodoDate;
    if (!dansSesDates(todo, jour)) return; // en dehors de ses dates : pas de « + »
    setQuotidienTodos((prev) =>
      prev.map((t) => (t.id !== todo.id ? t : estActifLe(t, jour) ? desactiverDepuis(t, jour) : activerDepuis(t, jour)))
    );
  };

  const toggleTodo = (todoId: string) => {
    // Todo-List seulement : la rubrique Quotidien n'a pas de case à cocher (seulement son « + »)
    if (selectedTodoDate && (todosByDate[selectedTodoDate] || []).some((t) => t.id === todoId && estDefiImpossible(t))) return;
    {
      if (!selectedTodoDate) return;
      // Fil Rouge (en série ou non) : la tâche ne se coche qu'une fois tous les jeux du jour terminés
      const tache =
        (todosByDate[selectedTodoDate] || []).find((t) => t.id === todoId) ?? quotidienTodos.find((q) => q.id === todoId);
      if (tache && !tache.completed && filRougeIncomplet(tache, selectedTodoDate)) {
        const c = compteFilRouge(tache, selectedTodoDate);
        setJeuxRestantsFR(c && { ...c, titre: tache.jeu?.titre ?? engagementFR?.titre ?? "", jour: selectedTodoDate });
        setAvertissementFR('incomplet');
        return;
      }
      // Tâche du Quotidien un jour à venir : elle ne se coche pas encore
      if (tache && quotidienAVenir(tache, selectedTodoDate)) return;
      // Fil Rouge (en série ou non) : une fois validée (jeux du jour terminés), la case ne se décoche plus.
      // Un décochage par erreur ferait perdre la série du jour. Elle peut rejouer autant qu'elle le souhaite.
      if (tache && tache.completed && estTacheFilRouge(tache)) {
        setAvertissementFR('verrouille');
        return;
      }
      // Défi de la roue du jour coché : jeu de la roue accompli dans le Fil Rouge ; décoché : il ne compte plus
      // (placé au Quotidien, il ne compte que le jour du tirage)
      const aujourdhui = aujourdhuiTexte();
      if (tache && selectedTodoDate === aujourdhui && jourDuDefiRoue(tache) === aujourdhui) {
        if (tache.completed) annulerJeuTermine("roue");
        else signalerJeuTermine("roue");
      }
      setTodosByDate((prev) => {
        const current = prev[selectedTodoDate] || [];
        // Tâche du Quotidien jamais cochée ce jour-là : elle n'est pas encore enregistrée dans le jour, on l'ajoute cochée
        if (!current.some((todo) => todo.id === todoId)) {
          const quotidienne = quotidienTodos.find((q) => q.id === todoId);
          if (!quotidienne) return prev;
          // Copie du jour : sans les périodes ni les jours exclus, qui ne concernent que la tâche du Quotidien
          const copie: TodoItem = { ...quotidienne, periodes: undefined, exclus: undefined, completed: true };
          return { ...prev, [selectedTodoDate]: [...current, copie] };
        }
        return {
          ...prev,
          [selectedTodoDate]: current.map((todo) =>
            todo.id === todoId ? { ...todo, completed: !todo.completed } : todo
          ),
        };
      });
    }
  };

  // Fenêtre « Mes défis … » : défis de la roue dans la Todo-List du jour ouvert, puis ceux placés dans le Quotidien
  const defisDeLaRoue = (categorie: CategorieRoue): { defi: DefiRoue; rubrique: RubriqueTache }[] => {
    if (!selectedTodoDate) return [];
    const duJour = (todosByDate[selectedTodoDate] || [])
      .filter((t) => t.category === categorie && !t.id.startsWith('q-') && !estDefiImpossible(t))
      .map((t) => ({ defi: t, rubrique: 'todo' as const }));
    const auQuotidien = quotidienTodos
      .filter((t) => t.category === categorie && visibleAuQuotidien(t, selectedTodoDate))
      .map((t) => ({ defi: t, rubrique: 'quotidien' as const }));
    return [...duJour, ...auQuotidien];
  };

  // Déplace un défi de roue entre la Todo-List du jour ouvert et le Quotidien
  const deplacerDefi = (defi: DefiRoue, depuis: RubriqueTache, vers: RubriqueTache, categorie: CategorieRoue) => {
    if (!selectedTodoDate || depuis === vers) return;
    // Défi tiré pendant la routine d'un Fil Rouge : il se fait le jour même, jamais au Quotidien
    if (vers === 'quotidien' && defi.filRougeDefi) return;
    if (vers === 'quotidien') {
      setTodosByDate((prev) => {
        const copy = { ...prev };
        const next = (prev[selectedTodoDate] || []).filter((t) => t.id !== defi.id);
        if (next.length) copy[selectedTodoDate] = next;
        else delete copy[selectedTodoDate];
        return copy;
      });
      setQuotidienTodos((prev) =>
        prev.some((t) => t.text === defi.text)
          ? prev
          : [
              ...prev,
              {
                id: `q-${Date.now()}`,
                text: defi.text,
                completed: false,
                category: categorie,
                quotidienDepuis: localDay(new Date()),
                // Défi accepté de la roue : il compte pour le Fil Rouge le jour du tirage seulement
                ...(jourDuDefiRoue(defi) ? { defiRoueFilRouge: true, jourDefiRoue: jourDuDefiRoue(defi)! } : {}),
              },
            ]
      );
    } else {
      retirerDuQuotidien([defi.id]);
      setTodosByDate((prev) => {
        const current = prev[selectedTodoDate] || [];
        if (current.some((t) => t.text === defi.text && !t.id.startsWith('q-'))) return prev;
        return {
          ...prev,
          [selectedTodoDate]: [
            ...current,
            {
              id: `${selectedTodoDate}-${Date.now()}`,
              text: defi.text,
              completed: false,
              category: categorie,
              ...(jourDuDefiRoue(defi) ? { defiRoueFilRouge: true, jourDefiRoue: jourDuDefiRoue(defi)! } : {}),
            },
          ],
        };
      });
    }
    setRoueDefis(null);
    setRouesOuvertes(false);
    setTodoModalTab(vers);
  };

  const deleteTodo = (todoId: string) => {
    const isQuotidien = todoModalTab === 'quotidien';
    // Tâche de l'engagement Fil Rouge : elle ne se supprime pas (ni du Quotidien, ni de la Todo-List du jour)
    const cible =
      quotidienTodos.find((t) => t.id === todoId) ??
      (selectedTodoDate ? (todosByDate[selectedTodoDate] || []).find((t) => t.id === todoId) : undefined);
    if (tacheVerrouillee(cible)) {
      setAvertissementFR('supprimer');
      return;
    }

    if (isQuotidien) {
      // Supprimée du Quotidien à partir d'aujourd'hui : les jours passés gardent leur historique (cases cochées)
      retirerDuQuotidien([todoId], aujourdhuiTexte());
    } else {
      if (!selectedTodoDate) return;
      
      // Empêcher la suppression si c'est une tâche venant d'une roue WS (elle porte toujours sa catégorie).
      // Une tâche écrite à la main avec « : » (« Administratif : … ») se supprime normalement.
      const currentList = todosByDate[selectedTodoDate] || [];
      const targetTodo = currentList.find(t => t.id === todoId);
      if (targetTodo?.category) {
        return; // Bloque la suppression
      }

      setTodosByDate((prev) => {
        const current = prev[selectedTodoDate] || [];
        const next = current.filter((todo) => todo.id !== todoId);
        const copy = { ...prev };
        if (next.length) {
          copy[selectedTodoDate] = next;
        } else {
          delete copy[selectedTodoDate];
        }
        return copy;
      });

      // Tâche du Quotidien supprimée de la Todo-List de ce jour seulement : elle revient les autres jours
      if (todoId.startsWith('q-')) {
        const jour = selectedTodoDate;
        setQuotidienTodos((prev) =>
          prev.map((t) => (t.id === todoId ? { ...t, exclus: [...new Set([...(t.exclus ?? []), jour])] } : t))
        );
      }
    }
  };

  // ── Menu « … » des tâches : Modifier, Sous-tâche ─────────────────────────────
  // Rubrique Quotidien : la tâche du Quotidien (ses copies des jours passés gardent seulement leurs cases cochées) ;
  // rubrique Todo-List : la tâche du jour ouvert.
  const changerTache = (todoId: string, changer: (t: TodoItem) => TodoItem) => {
    if (todoModalTab === 'quotidien') {
      setQuotidienTodos((prev) => prev.map((t) => (t.id === todoId ? changer(t) : t)));
      return;
    }
    if (!selectedTodoDate) return;
    const jour = selectedTodoDate;
    setTodosByDate((prev) => ({
      ...prev,
      [jour]: (prev[jour] || []).map((t) => (t.id === todoId ? changer(t) : t)),
    }));
  };

  // « Modifier » : nouveau texte de la tâche (vide : rien ne change)
  const modifierTache = (todoId: string, texte: string) => {
    const nouveau = texte.trim();
    setEditionTache(null);
    if (!nouveau) return;
    changerTache(todoId, (t) => ({ ...t, text: nouveau }));
  };

  // Case d'une tâche-maîtresse : elle ne se coche pas à la main, elle est cochée quand toutes ses sous-tâches le sont
  // (sauf Fil Rouge aux jeux pas finis, qui reste à faire)
  const cocheeParSesSousTaches = (t: TodoItem, liste: SousTache[], jour: string) =>
    liste.length > 0 && liste.every((s) => s.completed)
      ? t.completed || (!filRougeIncomplet(t, jour) && !estDefiImpossible(t))
      : false;

  // « Sous-tâche » : ajoutée à la fin de la liste de la tâche
  // (Todo-List : une nouvelle sous-tâche à faire décoche la tâche)
  const ajouterSousTache = (todoId: string, texte: string) => {
    const nouvelle = texte.trim();
    if (!nouvelle) return;
    // Tâche de la rubrique Bien-être : pas de sous-tâches
    const cible =
      todoModalTab === 'quotidien'
        ? quotidienTodos.find((t) => t.id === todoId)
        : (selectedTodoDate ? todosByDate[selectedTodoDate] || [] : []).find((t) => t.id === todoId);
    if (cible && estTacheBienEtre(cible)) return;
    changerTache(todoId, (t) => ({
      ...t,
      ...(todoModalTab === 'todo' ? { completed: false } : {}),
      sousTaches: [...(t.sousTaches ?? []), { id: `s-${Date.now()}`, text: nouvelle, completed: false }],
    }));
    // Tâche du Quotidien : elle se décoche aussi dans la Todo-List (jour ouvert, aujourd'hui et jours suivants ;
    // les jours passés gardent leur historique)
    if (todoModalTab === 'quotidien') {
      const aujourdhui = aujourdhuiTexte();
      setTodosByDate((prev) => {
        let change = false;
        const copy = { ...prev };
        for (const [jour, liste] of Object.entries(prev)) {
          if (jour < aujourdhui && jour !== selectedTodoDate) continue;
          if (!liste.some((t) => t.id === todoId && t.completed)) continue;
          copy[jour] = liste.map((t) => (t.id === todoId ? { ...t, completed: false } : t));
          change = true;
        }
        return change ? copy : prev;
      });
    }
  };

  // Crayon d'une sous-tâche : nouveau texte (vide : rien ne change)
  const modifierSousTache = (todoId: string, sousId: string, texte: string) => {
    const nouveau = texte.trim();
    setEditionSousTache(null);
    if (!nouveau) return;
    changerTache(todoId, (t) => ({
      ...t,
      sousTaches: (t.sousTaches ?? []).map((s) => (s.id === sousId ? { ...s, text: nouveau } : s)),
    }));
  };

  // Glisser-déposer d'une sous-tâche : elle prend la place de celle sur laquelle on la lâche.
  // Là où se règle la tâche : Todo-List pour une tâche du jour, Quotidien pour une tâche du Quotidien
  // (la Todo-List suit alors l'ordre du Quotidien, chaque jour garde seulement ses cases cochées)
  const deplacerSousTache = (todoId: string, sousId: string, cibleId: string) => {
    if (sousId === cibleId) return;
    changerTache(todoId, (t) => {
      const liste = [...(t.sousTaches ?? [])];
      const depart = liste.findIndex((s) => s.id === sousId);
      const arrivee = liste.findIndex((s) => s.id === cibleId);
      if (depart === -1 || arrivee === -1) return t;
      const [glissee] = liste.splice(depart, 1);
      liste.splice(arrivee, 0, glissee);
      return { ...t, sousTaches: liste };
    });
  };

  const supprimerSousTache = (todoId: string, sousId: string) => {
    changerTache(todoId, (t) => {
      const reste = (t.sousTaches ?? []).filter((s) => s.id !== sousId);
      // Todo-List : s'il ne reste que des sous-tâches cochées, la tâche se coche
      // (plus aucune sous-tâche : la tâche garde sa case telle quelle, et redevient cochable à la main)
      const completed =
        todoModalTab === 'todo' && reste.length && selectedTodoDate
          ? cocheeParSesSousTaches(t, reste, selectedTodoDate)
          : t.completed;
      return { ...t, completed, sousTaches: reste.length ? reste : undefined };
    });
  };

  // Case d'une sous-tâche (Todo-List). Tâche du Quotidien : cochée pour ce jour seulement, dans la copie du jour
  // (créée non cochée si la tâche n'était pas encore enregistrée ce jour-là, comme lorsqu'on la déplace)
  const basculerSousTache = (todoId: string, sousId: string) => {
    if (!selectedTodoDate) return;
    if (quotidienAVenir({ id: todoId }, selectedTodoDate)) return; // Quotidien, jour à venir : pas encore
    const jour = selectedTodoDate;
    const quotidienne = quotidienTodos.find((q) => q.id === todoId);
    setTodosByDate((prev) => {
      const current = prev[jour] || [];
      const tache =
        current.find((t) => t.id === todoId) ??
        (quotidienne ? { ...quotidienne, periodes: undefined, exclus: undefined, completed: false, sousTaches: [] } : null);
      if (!tache) return prev;
      // Tâche du Quotidien : la liste vient du Quotidien (elle a pu changer depuis la copie du jour)
      const liste = quotidienne ? sousTachesDuJour(quotidienne, tache) ?? [] : tache.sousTaches ?? [];
      const nouvelles = liste.map((s) => (s.id === sousId ? { ...s, completed: !s.completed } : s));
      // Toutes les sous-tâches cochées : la tâche se coche ; une sous-tâche décochée : la tâche se décoche
      const maj = { ...tache, completed: cocheeParSesSousTaches(tache, nouvelles, jour), sousTaches: nouvelles };
      return {
        ...prev,
        [jour]: current.some((t) => t.id === todoId) ? current.map((t) => (t.id === todoId ? maj : t)) : [...current, maj],
      };
    });
  };


  // valeurs : à passer quand on vient d'appeler setSymptomLog (l'état React n'est pas encore à jour à ce moment-là)
  const saveSymptom = async (valeurs?: SymptomLog): Promise<boolean> => {
    if (!selectedDate) return false;
    const aEnregistrer = valeurs ?? symptomLog;
    setIsSavingSymptom(true);
    try {
      const localDate = new Date(selectedDate.getTime() - selectedDate.getTimezoneOffset() * 60000);
      const dateStr = localDate.toISOString().split("T")[0];
      const res = await fetch("/api/symptoms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: dateStr,
          flow: aEnregistrer.flow,
          mood: aEnregistrer.mood,
          physicalSymptoms: aEnregistrer.physicalSymptoms,
          // undefined (non envoyé) : la note déjà enregistrée n'est pas effacée
          note: aEnregistrer.note,
        }),
      });
      return res.ok;
    } catch (e) {
      console.error(e);
      return false;
    } finally {
      setIsSavingSymptom(false);
    }
  };

  // Synthèse que « Enregistrer les symptômes » enverrait, et si elle diffère de celle déjà enregistrée
  const syntheseAEnregistrer = (): SymptomLog => {
    const finalMood = [...selectedMoods, customMood].filter(Boolean).join(', ');
    const finalPhysical = [...selectedPhysicalSymptoms, customPhysical].filter(Boolean).join(', ');
    return {
      flow: confirmedFlux,
      mood: finalMood || null,
      physicalSymptoms: finalPhysical || null,
      note: resultatSummary.trim() || null,
    };
  };
  const syntheseModifiee = () => {
    const a = syntheseAEnregistrer();
    const b = logEnregistre;
    return (a.flow ?? null) !== (b.flow ?? null) || a.mood !== (b.mood ?? null) ||
      a.physicalSymptoms !== (b.physicalSymptoms ?? null) || a.note !== (b.note ?? null);
  };

  // Phase d'un jour : même calcul que la page Suivi (src/lib/phasesCalendrier.ts)
  const getPhaseForDate = (date: Date) => phasePourJour(localDay(date), donneesPhases);

  // Périménopause : cycles irréguliers → durée = médiane des derniers cycles réels, prévision en fourchette
  const getPerimenopauseData = () => donneesPerimenopause(donneesPhases);

  // undefined = passé (calcul habituel), null = aucune phase prévisible, sinon phase + indicateur « estimée »
  const getPerimenopauseForDay = (jourStr: string) => perimenopausePourJour(jourStr, donneesPhases);

  // Fertilité (situation « En projet de grossesse ») : pic = ovulation -2 à 0, fenêtre fertile = ovulation -5 à +1
  const getFertiliteForDay = (jourStr: string): 'pic' | 'fertile' | null => {
    if (situation !== 'projet') return null;

    let refDateStr = profile?.lastPeriodStartDate;
    if (!refDateStr && cycleInfo?.refDate) refDateStr = cycleInfo.refDate;
    const entries: PeriodEntry[] =
      history.length > 0
        ? history
        : refDateStr
        ? [{ startDate: String(refDateStr).slice(0, 10), endDate: null }]
        : [];
    if (entries.length === 0) return null;

    const reglages = { cycleLength: profile?.cycleLength ?? 28, periodLength: profile?.periodLength ?? 5 };
    const entriesRetard = avecRetard(entries);
    const pos = getCyclePositionForDay(jourStr, reglages, entriesRetard);
    if (!pos) return null;

    // Même règle que cycleCalc.phaseForCycleDay pour le jour d'ovulation
    let ov = pos.cycleLength - 14;
    ov = Math.max(ov, pos.periodLength + 4);
    ov = Math.min(ov, pos.cycleLength - 5);

    // Premier jour du cycle qui contient ce jour (fonctionne aussi pour les cycles à venir)
    const debutCycle = (j: string) => {
      const p = getCyclePositionForDay(j, reglages, entriesRetard);
      return p ? ajouterJours(j, -(p.cycleDay - 1)) : null;
    };
    const debut = ajouterJours(jourStr, -(pos.cycleDay - 1));
    let ovDate = ajouterJours(debut, ov - 1);

    // Un test d'ovulation positif de ce cycle recale l'ovulation (≈ 24 à 36 h plus tard)
    const testJour = Object.keys(projetByDay)
      .filter((j) => projetByDay[j]?.test && debutCycle(j) === debut)
      .sort()
      .pop();
    if (testJour) ovDate = ajouterJours(testJour, 1);

    const ecart = dayDiff(ovDate, jourStr);
    if (ecart >= -2 && ecart <= 0) return 'pic';
    if (ecart >= -5 && ecart <= 1) return 'fertile';
    return null;
  };

  // Point 3 : vue « empilée ». Les jours du mois en cartes superposées (un léger chevauchement), au lieu de la grille
  // de cases. Mêmes données que la grille (phase, fertilité, grossesse, tâches) ; au survol la carte se détache.
  const renderCalendarEmpile = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const nomsJours = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
    // Semaines calees sur le calendrier (lundi = debut), comme la vue grille
    const firstDay = new Date(year, month, 1).getDay();
    const adjustedFirstDay = firstDay === 0 ? 6 : firstDay - 1; // lundi = 0
    const nbSemaines = Math.floor((adjustedFirstDay + daysInMonth - 1) / 7) + 1;
    const indexSemaine = (jour: number) => Math.floor((adjustedFirstDay + jour - 1) / 7);
    // Semaine affichee : celle du jour sur le mois courant, sinon la 1re ; l'utilisatrice navigue ensuite
    const maintenant = new Date();
    const semaineDefaut = maintenant.getFullYear() === year && maintenant.getMonth() === month ? indexSemaine(maintenant.getDate()) : 0;
    const semaineCourante = Math.min(Math.max(semaineEmpilee ?? semaineDefaut, 0), nbSemaines - 1);
    const cartes: React.ReactNode[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      if (indexSemaine(day) !== semaineCourante) continue; // on n'affiche qu'une semaine a la fois
      const date = new Date(year, month, day);
      const phase = getPhaseForDate(date);
      const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      const dateKey = localDate.toISOString().split("T")[0];
      const isToday = new Date().toDateString() === date.toDateString();
      const isSelected = selectedDate?.toDateString() === date.toDateString();
      const grossesseJour = infosGrossesse(dateKey);
      const phaseOuTrimestre = grossesseJour ? `T${grossesseJour.trimestre}` : phase;
      const phaseVisible = !phaseFilters.length || (phaseOuTrimestre && phaseFilters.includes(phaseOuTrimestre));
      // Filtre de phase : on garde la carte, mais un jour non retenu perd son icône et sa couleur passe en gris

      const suiviActif = profile?.isActive && activeTab === "calendar";
      // Couleur de la phase : la même que les filtres (couleurStrokeFiltre), qui respecte déjà le mode Phase/Saison ; grise si filtré
      const accent = !phaseVisible
        ? "var(--color-Gris2-SOREA)"
        : grossesseJour
        ? "var(--color-SOREA-R1)"
        : suiviActif && phase
        ? couleurStrokeFiltre(phase)
        : "var(--color-Gris2-SOREA)";
      const icone = phaseVisible && suiviActif && phase ? (phase === "Hiver" && isSnowflakeMode ? "/image_icone/Flocon.svg" : phaseIcons[phase]) : null;
      const fert = phaseVisible && suiviActif ? getFertiliteForDay(dateKey) : null;

      // Tâches du jour (onglet Agenda Todo-List) : coche si tout est fait, pastille s'il reste des tâches normales
      let todoDot = false;
      let todoDone = false;
      if (activeTab === "todo") {
        const quot = quotidiensActifs(dateKey);
        const liste = todosByDate[dateKey] || [];
        const dayTodos = [
          ...liste.filter((t) => tacheDuJourVisible(t, dateKey, quot)),
          ...quot.filter((id) => !liste.some((t) => t.id === id)).map((id) => ({ id, text: "", completed: false }) as TodoItem),
        ].filter((t) => !estDefiImpossible(t));
        const normaux = dayTodos.filter((t) => !t.id.startsWith("q-"));
        todoDone = dayTodos.length > 0 && dayTodos.every((t) => t.completed);
        todoDot = normaux.length > 0 && !normaux.every((t) => t.completed);
      }

      const libelle = grossesseJour
        ? `Grossesse · Trimestre ${grossesseJour.trimestre}`
        : "";

      const premiereDeLaSemaine = cartes.length === 0; // 1re carte rendue : pas de chevauchement vers le haut
      cartes.push(
        <button
          key={day}
          type="button"
          onClick={() => handleDayClick(day)}
          className={`group relative w-full flex items-center gap-4 rounded-2xl px-4 py-3 text-left shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg hover:z-20 cursor-pointer ${
            isToday ? "bg-[var(--color-SOREA-V3)]" : "bg-white"
          } ${isSelected ? "ring-2 ring-SOREA-V1 z-10" : "border border-gray-100"}`}
          style={{ marginTop: premiereDeLaSemaine ? 0 : -8, borderLeft: `4px solid ${accent}` }}
        >
          <span className="flex flex-col items-center justify-center w-11 shrink-0">
            <span className={`text-xl leading-none text-SOREA-V1 ${isToday ? "font-bold" : "font-semibold"}`}>{day}</span>
            <span className="text-[10px] uppercase tracking-wide text-gray-400">{nomsJours[date.getDay()]}</span>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-[var(--text-Ecriture)] truncate">{libelle || " "}</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {activeTab === "todo" && todoDone && (
              <img src="/image_icone/Okey-Calendar.svg" alt="Toutes les tâches terminées" className="w-5 h-5 object-contain" />
            )}
            {activeTab === "todo" && todoDot && (
              <span className="w-2.5 h-2.5 rounded-full bg-SOREA-V1" title="Des tâches restent à faire" />
            )}
            {fert && (
              <span
                title={fert === "pic" ? "Pic de fertilité" : "Fenêtre fertile"}
                className={`rounded-full ${fert === "pic" ? "w-3 h-3 bg-[#00B8B3] ring-2 ring-[var(--color-Bleu-UX)]" : "w-2.5 h-2.5 bg-[var(--color-Bleu-UX)]"}`}
              />
            )}
            {phaseVisible && grossesseJour && <span className="text-[13px] font-bold text-[var(--color-SOREA-R1)]">T{grossesseJour.trimestre}</span>}
            {icone && <img src={icone} alt="" className="w-6 h-6 object-contain" />}
          </span>
        </button>
      );
    }

    return (
      <>
        {/* Navigation par semaine : l'utilisatrice avance dans les semaines du mois */}
        <div className="flex items-center justify-between mb-3 px-1">
          <button
            type="button"
            onClick={() => setSemaineEmpilee(Math.max(semaineCourante - 1, 0))}
            disabled={semaineCourante === 0}
            aria-label="Semaine precedente"
            className="p-1.5 rounded-full text-SOREA-V1 transition-colors hover:bg-[var(--color-SOREA-V3)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-[var(--text-Ecriture)]">Semaine {semaineCourante + 1} sur {nbSemaines}</span>
            <span className="flex items-center gap-1.5">
              {Array.from({ length: nbSemaines }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSemaineEmpilee(i)}
                  aria-label={`Semaine ${i + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${i === semaineCourante ? "w-5 bg-SOREA-V1" : "w-2 bg-[var(--color-SOREA-V2)] hover:bg-SOREA-V1"}`}
                />
              ))}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSemaineEmpilee(Math.min(semaineCourante + 1, nbSemaines - 1))}
            disabled={semaineCourante === nbSemaines - 1}
            aria-label="Semaine suivante"
            className="p-1.5 rounded-full text-SOREA-V1 transition-colors hover:bg-[var(--color-SOREA-V3)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <div className="relative flex flex-col pt-1 pb-1">
          {cartes.length ? cartes : (
            <p className="text-center text-sm text-gray-400 py-6">Aucun jour a afficher pour cette semaine.</p>
          )}
        </div>
      </>
    );
  };

  const renderCalendar = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const adjustedFirstDay = firstDay === 0 ? 6 : firstDay - 1;
    const days: React.ReactNode[] = [];
    for (let i = 0; i < adjustedFirstDay; i++) {
      days.push(
        <div key={`empty-${i}`} className="h-12 sm:h-16 border-r border-b border-gray-200 bg-gray-50" />
      );
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const phase = getPhaseForDate(date);
      let phaseColor = "bg-white text-gray-800 hover:bg-gray-50";
      let icon: React.ReactNode = null;
      if (phase === "Hiver") {
        phaseColor = "text-SOREA-V1 hover:bg-[var(--color-SOREA-V3)]";
        icon = (
          <img 
            src={isSnowflakeMode ? "/image_icone/Flocon.svg" : phaseIcons[phase]} 
            alt={isSnowflakeMode ? "Icône Flocon" : "Icône Hiver"} 
            className="w-6 h-6 absolute bottom-1 right-1" 
          />
        );
      } else if (phase === "Printemps") {
        phaseColor = "text-SOREA-V1 hover:bg-[var(--color-SOREA-V3)]";
        icon = <img src={phaseIcons[phase]} alt="Icône Printemps" className="w-6 h-6 absolute bottom-1 right-1" />;
      } else if (phase === "Été") {
        phaseColor = "text-SOREA-V1 hover:bg-[var(--color-SOREA-V3)]";
        icon = <img src={phaseIcons[phase]} alt="Icône Été" className="w-6 h-6 absolute bottom-1 right-1" />;
      } else if (phase === "Automne") {
        phaseColor = "text-SOREA-V1 hover:bg-[var(--color-SOREA-V3)]";
        icon = <img src={phaseIcons[phase]} alt="Icône Automne" className="w-6 h-6 absolute bottom-1 right-1" />;
      }
      const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      const dateKey = localDate.toISOString().split("T")[0];
      const isToday = new Date().toDateString() === date.toDateString();
      const isSelected = selectedDate?.toDateString() === date.toDateString();
      const grossesseJour = infosGrossesse(dateKey);
      const phaseOuTrimestre = grossesseJour ? `T${grossesseJour.trimestre}` : phase;
      const phaseVisible = !phaseFilters.length || (phaseOuTrimestre && phaseFilters.includes(phaseOuTrimestre));
      const hiddenStyles = !phaseVisible ? "opacity-30" : "";
      // Masquer les icônes de phase si le suivi est désactivé OU si l'on est sur l'onglet Todo-List
      const iconVisible = profile?.isActive && activeTab === 'calendar' && phaseVisible ? icon : null;

      // Les défis « Je ne peux pas le faire » ne se cochent pas : ils ne comptent pas comme tâches à faire
      // Tâches du jour : celles enregistrées ce jour-là + les tâches du Quotidien actives ce jour-là (non cochées si absentes)
      const quotidiensDuJour = activeTab === 'todo' ? quotidiensActifs(dateKey) : [];
      const listeDuJour = todosByDate[dateKey] || [];
      const dayTodos = [
        ...listeDuJour.filter((todo) => activeTab !== 'todo' || tacheDuJourVisible(todo, dateKey, quotidiensDuJour)),
        ...quotidiensDuJour
          .filter((id) => !listeDuJour.some((todo) => todo.id === id))
          .map((id) => ({ id, text: '', completed: false }) as TodoItem),
      ].filter((todo) => !estDefiImpossible(todo));
      const allTodosCompleted = dayTodos.length > 0 && dayTodos.every(todo => todo.completed);
      
      //Masquer les indicateurs de tâche quand on est sur l'onglet Calendrier Menstruel
      const showCheckmark = activeTab === 'todo' && allTodosCompleted;
      // On ne compte que les tâches normales (qui ne proviennent pas du Quotidien) pour la pastille violette
      const normalDayTodos = dayTodos.filter(todo => !todo.id.startsWith('q-'));
      const allNormalTodosCompleted = normalDayTodos.length > 0 && normalDayTodos.every(todo => todo.completed);
      const showPurpleDot = activeTab === 'todo' && normalDayTodos.length > 0 && !allNormalTodosCompleted;
      


      // Son anniversaire (né un 29 février : fêté le 28 les années non bissextiles)
      const estAnniversaire =
        !!anniversaire &&
        month === anniversaire.mois &&
        (day === anniversaire.jour || (anniversaire.mois === 1 && anniversaire.jour === 29 && day === 28 && daysInMonth === 28));

      if (isToday) {
        phaseColor = "bg-[var(--color-SOREA-V3)] text-SOREA-V1";
      }
      if (isSelected) {
        phaseColor = "ring-2 ring-SOREA-V1 z-10";
      }
      days.push(
        <div
          key={day}
          onClick={() => handleDayClick(day)}
          className={`h-12 sm:h-16 border-r border-b border-gray-200 flex flex-col items-center justify-center transition-colors cursor-pointer relative ${phaseColor} ${isToday ? "font-bold" : ""} ${hiddenStyles}`}
        >
{/*Badge de notification sur la date du jour uniquement dans l'Agenda Todo-List */}
    {isToday && hasNotif && activeTab === 'todo' && (
      <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-[var(--color-SOREA-B1)] rounded-full animate-pulse z-10" />
    )}

          {showCheckmark && (
      <img 
        src="/image_icone/Okey-Calendar.svg" 
        alt="Toutes les tâches terminées" 
        className="w-5 h-5 absolute left-1 top-1 object-contain" 
      />
    )}

          {/* Anniversaire : feu d'artifice en haut à droite, gâteau en bas à gauche (sous les pastilles, qui passent devant),
              de la couleur choisie avec la palette du Quotidien */}
          {estAnniversaire && (
            <>
              <img
                src={`/image_Design-SOREA/Fireworks${teinteQuotidien.fete}.svg`}
                alt=""
                className="absolute top-0.5 right-1 h-[24px] sm:h-[34px] w-auto object-contain pointer-events-none"
              />
              <img
                src={`/image_Design-SOREA/Birthday${teinteQuotidien.fete}.svg`}
                alt="Ton anniversaire"
                title="Joyeux anniversaire !"
                className="absolute bottom-1 left-1 w-5 h-5 sm:w-6 sm:h-6 object-contain pointer-events-none"
              />
            </>
          )}
          {/* Pastille violette : une tâche (hors Quotidien) est à faire ce jour-là. Même place que le badge turquoise
              (nouvelle notification), juste en dessous : quand les deux sont là, le turquoise passe devant */}
          {showPurpleDot && <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-SOREA-V1 shadow-sm" />}
          {/* 7e jour d'une série Fil Rouge : médaille en bas à droite, dans l'agenda Todo-List seulement.
              MedalYes : série réussie (elle reste après la série) ; MedalNo : 7e jour de la série en cours, pas encore validé */}
          {activeTab === 'todo' && (medaillesFR.includes(dateKey) || (engagementFR?.statut === 'actif' && dateKey === engagementFR.fin)) && (
            <img
              src={medaillesFR.includes(dateKey) ? "/image_icone/MedalYes.svg" : "/image_icone/MedalNo.svg"}
              alt={medaillesFR.includes(dateKey) ? `Médaille gagnée : ${JOURS_ENGAGEMENT} jours de Fil Rouge` : `Médaille du ${JOURS_ENGAGEMENT}e jour de ton Fil Rouge`}
              title={medaillesFR.includes(dateKey) ? `Série de ${JOURS_ENGAGEMENT} jours réussie` : `${JOURS_ENGAGEMENT}e jour de ton engagement Fil Rouge « ${engagementFR?.titre} »`}
              className="absolute bottom-1 right-1 object-contain pointer-events-none"
              style={{ width: 30, height: 30 }}
            />
          )}
          <span 
            className="text-sm font-semibold text-SOREA-V1"
            style={{
              color: (() => {
                if (activeTab !== 'todo') return undefined;
                const quotIds = quotidiensDuJour;
                if (quotIds.length === 0) return undefined;
                // Vérifier si toutes les tâches quotidiennes actives ce jour-là sont cochées
                const allSelectedCompleted = quotIds.every((id) => listeDuJour.some((t) => t.id === id && t.completed));
                // Si tout est coché : couleur normale ; sinon, trait de la couleur choisie pour le Quotidien
                return allSelectedCompleted ? undefined : teinteQuotidien.chiffre;
              })() ?? (estAnniversaire ? teinteQuotidien.chiffre : "var(--text-Ecriture)"), // jour de son anniversaire : couleur de la palette // numéro du jour en var(--text-Ecriture) ; couleur choisie pour le Quotidien si des tâches du Quotidien restent à faire
            }}
          >
            {day}
          </span>
          {situation === 'perimenopause' && getPerimenopauseForDay(dateKey)?.estimated ? (
            <span className="opacity-50">{iconVisible}</span>
          ) : (
            iconVisible
          )}
          {profile?.isActive && activeTab === 'calendar' && phaseVisible && getFertiliteForDay(dateKey) && (
            <span
              title={getFertiliteForDay(dateKey) === 'pic' ? 'Pic de fertilité' : 'Fenêtre fertile'}
              className={`absolute bottom-1.5 left-1.5 rounded-full ${
                getFertiliteForDay(dateKey) === 'pic'
                  ? 'w-3 h-3 bg-[#00B8B3] ring-2 ring-[var(--color-Bleu-UX)]'
                  : 'w-2.5 h-2.5 bg-[var(--color-Bleu-UX)]'
              }`}
            />
          )}
          {grossesseJour && activeTab === 'calendar' && phaseVisible && (
            situation === 'enceinte' && ddrGrossesse && dateKey === ajouterJours(ddrGrossesse, 280) ? (
              <img
                src="/image_icone/Baby.svg"
                alt="Terme prévu"
                className="w-6 h-6 absolute bottom-1 right-1 object-contain"
              />
            ) : (
              <span className="absolute bottom-1 right-1.5 font-bold leading-none text-[13px] text-[var(--color-SOREA-R1)]">
                {`T${grossesseJour.trimestre}`}
              </span>
            )
          )}
          {activeTab === 'calendar' && phaseVisible && infosPostpartum(dateKey) && infosPostpartum(dateKey)!.jours < 84 && (
            infosPostpartum(dateKey)!.jours === 0 ? (
              <img
                src="/image_icone/Baby.svg"
                alt="Naissance"
                className="w-6 h-6 absolute bottom-1 right-1 object-contain"
              />
            ) : (
              <span className="absolute bottom-1 right-1.5 font-bold leading-none text-[13px] text-[var(--color-SOREA-R1)]">
                {`S${infosPostpartum(dateKey)!.semaine}`}
              </span>
            )
          )}
        </div>
      );
    }
    return days;
  };

  if (loading) return <div className="animate-pulse bg-gray-200 rounded-2xl h-64 w-full" />;

  const changeMonth = (offset: number) => {
    const next = new Date(currentMonth);
    next.setMonth(next.getMonth() + offset);
    setCurrentMonth(next);
    setSemaineEmpilee(null); // en changeant de mois, revenir à la semaine du jour (ou la 1re)
  };

  // Vue grille/empilée : on retient le dernier choix de l'utilisatrice (par compte)
  const choisirVue = (empilee: boolean) => {
    setVueEmpilee(empilee);
    if (loggedUser) localStorage.setItem(`sorea_vue_empilee_${loggedUser.id}`, empilee ? "1" : "0");
  };
  // Onglet Calendrier / Agenda : on retient le dernier onglet utilisé (par compte)
  const choisirOnglet = (onglet: 'calendar' | 'todo') => {
    setActiveTab(onglet);
    if (loggedUser) localStorage.setItem(`sorea_onglet_calendrier_${loggedUser.id}`, onglet);
  };
  // Copier le texte d'une tâche dans le presse-papiers (les tâches ne sont pas sélectionnables à la main)
  const copierTexteTache = async (texte: string) => {
    if (!texte) return;
    try {
      await navigator.clipboard.writeText(texte);
    } catch {
      // Repli pour les navigateurs sans API Clipboard
      try {
        const zone = document.createElement("textarea");
        zone.value = texte;
        zone.style.position = "fixed";
        zone.style.opacity = "0";
        document.body.appendChild(zone);
        zone.select();
        document.execCommand("copy");
        document.body.removeChild(zone);
      } catch {
        return;
      }
    }
    setCopieFaite(true);
    window.setTimeout(() => setCopieFaite(false), 1500);
  };

  // Couleur du halo autour du calendrier : rose (R1) sur l'onglet Calendrier, cyan (B1) sur l'onglet Agenda Todo-List
  const couleurHalo = activeTab === 'todo' ? 'var(--color-Bleu-UX)' : 'var(--color-SOREA-R2)';

return (
    <div
      className="bg-white rounded-3xl p-10 shadow-sm w-full max-w-2xl mx-auto relative overflow-hidden"
      style={{
        background: "radial-gradient(ellipse at center, var(--color-Rose-feature) 0%, var(--color-Blanc-Violet) 100%)",
        // Halo dégradé : part de la couleur de l'onglet actif (couleurHalo) et s'estompe jusqu'à l'invisible.
        // Régler l'intensité : pourcentages 45% / 22% / 10%. Régler l'étendue : rayon/flou 24px 2px, 70px 20px, 130px 48px.
        boxShadow: `0 0 24px 2px color-mix(in srgb, ${couleurHalo} 45%, transparent), 0 0 70px 20px color-mix(in srgb, ${couleurHalo} 22%, transparent), 0 0 130px 48px color-mix(in srgb, ${couleurHalo} 10%, transparent)`,
      }}
    >
      {/* Engagement Fil Rouge : petit avertissement en douceur (suppression, retrait, doublon) */}
      {/* « incomplet » : pour toute tâche Fil Rouge, en série ou non (pas besoin d'engagement) */}
      {avertissementFR && (engagementFR || avertissementFR === 'incomplet' || avertissementFR === 'verrouille') && typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
            style={{ zIndex: 1200 }}
            onClick={() => setAvertissementFR(null)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="bg-white w-full max-w-sm rounded-3xl border border-purple-100 shadow-2xl p-7 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-3 object-contain" style={{ width: 62, height: 40 }} />
              <h2 className="text-xl font-bold text-[var(--color-SOREA-V1)]">
                {avertissementFR === 'doublon'
                  ? 'Déjà dans ton Quotidien 💜'
                  : avertissementFR === 'incomplet'
                    ? (jeuxRestantsFR && jeuxRestantsFR.jour > aujourdhuiTexte() ? 'Chaque chose en son temps 💜' : 'Encore un peu de chemin 💜')
                    : avertissementFR === 'verrouille'
                      ? 'C\'est validé pour aujourd\'hui 💜'
                      : 'Ton Fil Rouge t\'accompagne 💜'}
              </h2>
              <p className="text-sm text-gray-700 mt-3 leading-relaxed">
                {avertissementFR === 'verrouille'
                  ? `Tu as terminé cette tâche aujourd'hui : elle se coche toute seule et reste cochée, pour que ta série soit bien à l'abri. Tu peux rejouer autant de fois que tu veux, ça ne changera rien.`
                  : avertissementFR === 'incomplet'
                  ? (jeuxRestantsFR && jeuxRestantsFR.jour > aujourdhuiTexte()
                    ? `Cette journée n'est pas encore arrivée. Termine d'abord celle d'aujourd'hui, tranquillement — tu entameras celle-ci le moment venu.`
                    : `Termine ta routine « ${jeuxRestantsFR?.titre ?? ''} » pour pouvoir valider cette tâche.`)
                  : avertissementFR === 'doublon'
                  ? `« ${engagementFR?.titre} » a été ajouté tout seul à ton Quotidien quand tu t'es engagée : pas besoin de l'ajouter une deuxième fois.`
                  : avertissementFR === 'retirer'
                    ? `Pendant les ${JOURS_ENGAGEMENT} jours de ton engagement, « ${engagementFR?.titre} » reste dans ta Todo-List chaque jour : c'est ce qui fait grandir ta série.`
                    : `« ${engagementFR?.titre} » fait partie de ton engagement de ${JOURS_ENGAGEMENT} jours : cette tâche ne se supprime pas.`}
              </p>
              {/* Aujourd'hui : où elle en est (les jours à venir, aucun jeu ne peut encore être fait) */}
              {avertissementFR === 'incomplet' && jeuxRestantsFR && jeuxRestantsFR.jour === aujourdhuiTexte() && (
                <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                  {`Aujourd'hui : ${jeuxRestantsFR.faits} jeu${jeuxRestantsFR.faits > 1 ? 'x' : ''} terminé${jeuxRestantsFR.faits > 1 ? 's' : ''} sur ${jeuxRestantsFR.total}.`}
                </p>
              )}
              {avertissementFR !== 'doublon' && avertissementFR !== 'incomplet' && avertissementFR !== 'verrouille' && (
                <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                  Pour arrêter ton Fil Rouge, utilise « Abandonner » dans le témoin en haut à droite (le symbole 123).
                </p>
              )}
              <button
                type="button"
                onClick={() => setAvertissementFR(null)}
                className="w-full mt-6 rounded-2xl bg-SOREA-V1 text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
              >
                J&apos;ai compris
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* BLOC : En-tête dynamique (change selon l'onglet actif) */}
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-[var(--text-Ecriture)] font-boska">
            {activeTab === 'calendar' ? 'Mon rythme' : 'Agenda Todo-List'}
          </h1>
          {activeTab === 'calendar' ? (
            situation === 'enceinte' ? (
              <p className="text-[var(--text-Ecriture)] font-medium mt-1">Suivi de grossesse</p>
            ) : situation === 'menopausee' ? (
              <p className="text-[var(--text-Ecriture)] font-medium mt-1">Suivi ménopause</p>
            ) : situation === 'postpartum' ? (
              <p className="text-[var(--text-Ecriture)] font-medium mt-1">Suivi post-partum</p>
            ) : profile?.isActive ? (
              <p className="text-[var(--text-Ecriture)] font-medium mt-1">Suivi menstruel activé</p>
            ) : (
              <p className="text-[var(--text-Ecriture)] font-medium mt-1">Suivi menstruel désactivé</p>
            )
          ) : (
            <p className="text-[var(--text-Ecriture)] font-medium mt-1">Gérez vos tâches par date</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {/* Le mode menstrue/discret s'affiche uniquement sur l'onglet calendrier */}
          {activeTab === 'calendar' && (
            <button
              onClick={basculerModeDiscret}
              className="px-4 py-3.5 bg-white border border-SOREA-V1 text-SOREA-V1 font-bold rounded-[5px] hover:bg-[#F4EBFF] transition-all duration-300 shadow-sm text-sm cursor-pointer"
            >
              Mode{isSnowflakeMode ? "❄️Saison" : "🩸Phase"}
            </button>
          )}

          {/* L'icône d'aide à gauche du bouton des paramètres sur l'onglet Todo-List */}
          {activeTab === 'todo' && (
            <div className="group relative flex items-center cursor-pointer mr-1">
              <img 
                src="/image_icone/Help.svg" 
                alt="Aide" 
                className="w-6 h-6 object-contain hover:scale-110 transition-transform" 
              />
              <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-200 absolute right-0 top-full mt-2 w-72 p-3 bg-gray-800 text-white text-xs rounded-xl shadow-xl z-30 pointer-events-none">
                Cliquez sur une date du calendrier pour ajouter ou consulter vos tâches et la to-do list associée.
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const newState = !suiviAllume;
              setIsActiveForm(newState);
              // Désactiver le suivi pendant une grossesse, une ménopause ou un post-partum : retour à l'Agenda
              if (!newState && situationSansCycle) {
                setSituation('reglee');
                setActiveTab('todo');
              }
              
              // Si on active le suivi (passage à ON), on ouvre le questionnaire "Vous êtes..." (3e image)
              if (newState) {
                setShowSurveyModal(true);
              }

              // Sauvegarde immédiate du switch on/off
              setTimeout(async () => {
                try {
                  await fetch("/api/menstrual-profile", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      isActive: newState,
                      cycleLength: cycleLengthForm,
                      periodLength: periodLengthForm,
                      lastPeriodStartDate: newState ? lastPeriodStartForm : null,
                    }),
                  });
                  fetchProfile?.();
                } catch (e) {
                  console.error(e);
                }
              }, 0);
            }}
            className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none shadow-sm items-center px-1 ${
              suiviAllume ? 'bg-[var(--color-SOREA-B1)]' : 'bg-[var(--color-SOREA-R1)]'
            }`}
            title="Activer ou désactiver le suivi"
          >
            <span className={`text-[13px] font-bold text-white absolute ${suiviAllume ? 'left-1.5' : 'right-2'}`}>
              {suiviAllume ? 'ON' : 'OFF'}
            </span>
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                suiviAllume ? 'translate-x-8' : 'translate-x-0'
              }`}
            />
          </button>

          </div>
      </div>

      {/* BLOC GROSSESSE : filtre par trimestre */}
      {activeTab === 'calendar' && situation === 'enceinte' && (
        <div className="w-full mb-8 flex flex-col gap-4">
          <h3 className="text-xl font-bold text-SOREA-V1 underline underline-offset-4 font-satoshi">
            Je filtre mes trimestres
          </h3>
          {(() => {
            const infos = infosGrossesse(localDay(new Date()));
            return infos ? (
              <p className="text-sm text-gray-800">
                Aujourd'hui : semaine {infos.semaines} (SA) · trimestre {infos.trimestre} · plus que {infos.joursRestants} jours avant la date prévue d'accouchement.
              </p>
            ) : (
              <p className="text-sm text-gray-800">Renseigne ta date dans l'onglet « Paramètre » d'un jour pour suivre ta grossesse.</p>
            );
          })()}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[['T1', '1er trimestre'], ['T2', '2e trimestre'], ['T3', '3e trimestre']].map(([cle, label]) => (
              <button
                key={cle}
                type="button"
                onClick={() => togglePhaseFilter(cle)}
                className={`px-4 py-3 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
                  phaseFilters.includes(cle)
                    ? 'border-SOREA-V1 shadow-sm ring-2 ring-SOREA-V1/20'
                    : 'text-gray-800 hover:bg-[#FAF4FF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {phaseFilters.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={reinitialiserFiltresPhases}
                className="text-xs font-semibold text-SOREA-V1 underline hover:text-[#6f37e6] transition-colors cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            </div>
          )}
        </div>
      )}

      {/* BLOC POST-PARTUM : semaine depuis la naissance, allaitement, retour des règles */}
      {activeTab === 'calendar' && situation === 'postpartum' && (() => {
        const infos = infosPostpartum(localDay(new Date()));
        return (
          <div className="w-full mb-8 p-5 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed">
            <p className="font-bold text-SOREA-V1 mb-1">Post-partum{allaitement === 'oui' ? ' · Allaitement' : ''}</p>
            {infos ? (
              <p>Semaine {infos.semaine} depuis la naissance de ton bébé (jour {infos.jours + 1}).</p>
            ) : (
              <p>Renseigne la date de ton accouchement dans l'onglet « Paramètre » pour suivre tes semaines.</p>
            )}
            {infos && infos.jours < 42 && (
              <p className="mt-1">Les saignements des premières semaines (lochies) ne sont pas des règles : ils durent en général 4 à 6 semaines.</p>
            )}
            {allaitement === 'oui' ? (
              <p className="mt-1">L'allaitement peut retarder le retour des règles : c'est normal. L'ovulation peut pourtant revenir avant les premières règles, l'allaitement n'est pas une contraception fiable à lui seul.</p>
            ) : (
              <p className="mt-1">
                Sans allaitement, les règles reviennent souvent entre 6 et 12 semaines après l'accouchement.
                {infos && infos.jours >= 84 && " Elles se font attendre : en parler à ton médecin ou à ta sage-femme peut te rassurer."}
              </p>
            )}
            <p className="mt-1">Dès que tes règles reviennent : ouvre ce jour, onglet « Paramètre », puis « Mes règles sont revenues ».</p>
          </div>
        );
      })()}

      {/* BLOC MÉNOPAUSE : pas de phases */}
      {activeTab === 'calendar' && situation === 'menopausee' && (
        <div className="w-full mb-8 p-5 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed">
          <p className="font-bold text-SOREA-V1 mb-1">Ménopause : plus de cycle à suivre</p>
          <p>Clique sur un jour pour noter ton humeur et tes symptômes (bouffées de chaleur, sommeil, sueurs nocturnes…) et repérer ce qui revient.</p>
        </div>
      )}

      {/* BLOC RETARD : « Mes règles sont en retard » validé, et pas de nouveau début de règles depuis */}
      {activeTab === 'calendar' && retardRegles && (
        <div className="w-full mb-8 p-5 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed flex flex-col gap-4">
          <div>
            <p className="font-bold text-SOREA-V1 mb-1">
              Règles en retard · {retardRegles.jours} jour{retardRegles.jours > 1 ? 's' : ''}
            </p>
            <p>
              Elles étaient prévues le {new Date(retardRegles.attendu + 'T00:00:00').toLocaleDateString("fr-FR", { day: 'numeric', month: 'long' })}.
              Le calendrier ne les affiche plus et décale tes prochaines prévisions jusqu&apos;à leur arrivée.
            </p>
            {retardRegles.jours >= 7 && (
              <p className="mt-2">
                Si ta situation a changé (grossesse, ménopause…), mets à jour ton suivi. Si le retard se prolonge, parles-en à un professionnel de santé.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => startNewCycle(localDay(new Date()))}
              className="p-3 rounded-2xl border border-gray-300 bg-white hover:border-SOREA-V1 text-sm font-semibold text-gray-800 transition-all cursor-pointer shadow-sm text-center"
            >
              Mes règles ont commencé aujourd’hui
            </button>
            <button
              type="button"
              onClick={() => {
                setSurveyView('principal');
                setShowSurveyModal(true);
              }}
              className="p-3 rounded-2xl border border-gray-300 bg-white hover:border-SOREA-V1 text-sm font-semibold text-gray-800 transition-all cursor-pointer shadow-sm text-center"
            >
              Je n’ai plus de cycle
            </button>
          </div>
        </div>
      )}

      {/* BLOC : Je filtre mes phases (Affiché uniquement si activeTab === 'calendar') */}
      {activeTab === 'calendar' && situation !== 'enceinte' && situation !== 'menopausee' && situation !== 'postpartum' && (
        <div className="w-full mb-8 flex flex-col gap-6">
          
          {/* En-tête : Titre et Icône Help cliquable */}
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold text-SOREA-V1 underline underline-offset-4 font-satoshi">
              Je filtre mes phases
            </h3>

            <div 
              onClick={() => setShowCalendarHelpModal(true)} 
              className="flex items-center cursor-pointer group"
            >
              <img 
                src="/image_icone/Help.svg" 
                alt="Aide" 
                className="w-6 h-6 object-contain group-hover:scale-110 transition-transform" 
              />
            </div>
          </div>

          {/* Grille 2 x 2 des phases */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-0">

            {/* Phase Pré-Ovulatoire (Printemps) */}
            <button
              type="button"
              onClick={() => togglePhaseFilter("Printemps")}
              style={phaseFilters.includes("Printemps") ? ({ "--fstroke": couleurStrokeFiltre("Printemps") } as React.CSSProperties) : undefined}
              className={`flex items-center gap-4 px-5 py-4 rounded-2xl text-sm font-medium transition-all cursor-pointer text-left ${
                phaseFilters.includes("Printemps")
                  ? " shadow-sm ring-2 ring-[var(--fstroke)]"
                  : " text-gray-800 hover:bg-[#FAF4FF] hover:border-SOREA-V1/100"
              }`}
            >
              <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                <img src={phaseIcons["Printemps"]} alt="Printemps" className="w-full h-full object-contain" />
              </div>
              <span className="font-semibold">{isSnowflakeMode ? "Printemps" : "Phase Folliculaire"}</span>
            </button>

            {/* Phase Prémenstruelle (Automne) */}
            <button
              type="button"
              onClick={() => togglePhaseFilter("Automne")}
              style={phaseFilters.includes("Automne") ? ({ "--fstroke": couleurStrokeFiltre("Automne") } as React.CSSProperties) : undefined}
              className={`flex items-center gap-4 px-5 py-4 rounded-2xl text-sm font-medium transition-all cursor-pointer text-left ${
                phaseFilters.includes("Automne")
                  ? " shadow-sm ring-2 ring-[var(--fstroke)]"
                  : " text-gray-800 hover:bg-[#FAF4FF] hover:border-SOREA-V1/100"
              }`}
            >
              <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                <img src={phaseIcons["Automne"]} alt="Automne" className="w-full h-full object-contain" />
              </div>
              <span className="font-semibold">{isSnowflakeMode ? "Automne" : "Phase Lutéale"}</span>
            </button>

            {/* Phase Ovulatoire (Été) */}
            <button
              type="button"
              onClick={() => togglePhaseFilter("Été")}
              style={phaseFilters.includes("Été") ? ({ "--fstroke": couleurStrokeFiltre("Été") } as React.CSSProperties) : undefined}
              className={`flex items-center gap-4 px-5 py-4 rounded-2xl text-sm font-medium transition-all cursor-pointer text-left ${
                phaseFilters.includes("Été")
                  ? " shadow-sm ring-2 ring-[var(--fstroke)]"
                  : " text-gray-800 hover:bg-[#FAF4FF] hover:border-SOREA-V1/100"
              }`}
            >
              <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                <img src={phaseIcons["Été"]} alt="Été" className="w-full h-full object-contain" />
              </div>
              <span className="font-semibold">{isSnowflakeMode ? "Été" : "Phase Ovulatoire"}</span>
            </button>

            {/* Phase Menstruelle (Hiver) */}
            <button
              type="button"
              onClick={() => togglePhaseFilter("Hiver")}
              style={phaseFilters.includes("Hiver") ? ({ "--fstroke": couleurStrokeFiltre("Hiver") } as React.CSSProperties) : undefined}
              className={`flex items-center gap-4 px-5 py-4 rounded-2xl text-sm font-medium transition-all cursor-pointer text-left ${
                phaseFilters.includes("Hiver")
                  ? " shadow-sm ring-2 ring-[var(--fstroke)]"
                  : " text-gray-800 hover:bg-[#FAF4FF] hover:border-SOREA-V1/100"
              }`}
            >
              <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                <img 
                  src={isSnowflakeMode ? "/image_icone/Flocon.svg" : phaseIcons["Hiver"]} 
                  alt="Hiver" 
                  className="w-full h-full object-contain" 
                />
              </div>
              <span className="font-semibold">{isSnowflakeMode ? "Hiver" : "Phase Menstruelle"}</span>
            </button>

          </div>

          {/* Bouton de réinitialisation si des filtres sont actifs */}
          {phaseFilters.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={reinitialiserFiltresPhases}
                className="text-xs font-semibold text-SOREA-V1 underline hover:text-[#6f37e6] transition-colors cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            </div>
          )}

        </div>
      )}

      {/* BANDEAU PÉRIMÉNOPAUSE : fourchette des prochaines règles + règle des 12 mois */}
      {activeTab === 'calendar' && situation === 'perimenopause' && (() => {
        const d = getPerimenopauseData();
        if (!d) return null;
        const jours = dayDiff(d.dernierDebut, localDay(new Date()));
        const fmt = (j: string) =>
          new Date(j + 'T00:00:00').toLocaleDateString("fr-FR", { day: 'numeric', month: 'long' });
        return (
          <div className="w-full mb-6 p-5 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed">
            <p className="font-bold text-SOREA-V1 mb-1">Périménopause : des cycles qui varient, c'est normal</p>
            {jours >= 0 && <p>Jour {jours + 1} depuis le début de tes dernières règles.</p>}
            {jours <= d.maxi ? (
              <p>
                Prochaines règles attendues entre le {fmt(ajouterJours(d.dernierDebut, d.mini))} et le{" "}
                {fmt(ajouterJours(d.dernierDebut, d.maxi))}{" "}
                {d.nbCycles < 2
                  ? "(estimation large : enregistre tes prochaines règles pour l'affiner)."
                  : `(d'après tes ${d.nbCycles} derniers cycles).`}
              </p>
            ) : (
              <p>
                Tes règles ont dépassé la fourchette prévue de {jours - d.maxi} jour(s) : en périménopause, un cycle peut
                s'allonger ou être sauté. Dès qu'elles reviennent, clique sur « Mes règles ont commencé aujourd'hui »
                dans l'onglet « Paramètre » du jour.
              </p>
            )}
            {jours >= 365 && (
              <div className="mt-3">
                <p className="font-semibold">Cela fait plus de 12 mois sans règles : tu es peut-être ménopausée.</p>
                <button
                  type="button"
                  onClick={() => choisirSituation('menopausee')}
                  className="mt-2 px-4 py-2 rounded-xl border border-SOREA-V1 text-SOREA-V1 font-semibold hover:bg-[#F4EBFF] transition-all cursor-pointer"
                >
                  Passer en Ménopausée
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* LÉGENDE « EN PROJET DE GROSSESSE » */}
      {activeTab === 'calendar' && situation === 'projet' && (
        <div className="w-full mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-800">
          <span className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--color-Bleu-UX)]" /> Fenêtre fertile
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-full bg-[#00B8B3] ring-2 ring-[var(--color-Bleu-UX)]" /> Pic de fertilité
          </span>
          <span className="w-full text-xs text-gray-500">
            Estimations d'après ton cycle : elles ne constituent pas une contraception.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-2">
        <button
          type="button"
          onClick={() => choisirOnglet('calendar')}
          className={`w-full h-[42px] px-6 rounded-[5px] border border-[var(--color-SOREA-R1)] font-semibold text-base transition-all duration-200 cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-[var(--color-SOREA-R2)] text-[var(--text-Ecriture)] shadow-sm'
              : 'bg-white text-[var(--text-Ecriture)] hover:bg-[var(--color-SOREA-R2)]'
          }`}
        >
          Calendrier Menstruel
        </button>

        <button
          type="button"
          onClick={() => {
            // Le clic sert uniquement à basculer sur l'onglet sans effacer le badge
            choisirOnglet('todo');
          }}
          className={`w-full h-[42px] px-6 rounded-[5px] border border-[var(--color-SOREA-B1)] font-semibold text-base transition-all duration-200 cursor-pointer relative ${
            activeTab === 'todo'
              ? 'bg-[var(--color-Bleu-UX)] text-[var(--text-Ecriture)] shadow-sm'
              : 'bg-white text-[var(--text-Ecriture)] hover:bg-[var(--color-Bleu-UX)]'
          }`}
        >
          <span>Agenda Todo-List</span>

          {/* Le badge reste visible sur le bouton */}
          {hasNotif && (
            <span className="absolute top-1.5 right-2 w-2.5 h-2.5 bg-[var(--color-SOREA-B1)] rounded-full animate-pulse pointer-events-none" />
          )}
        </button>
      </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
        <div className="flex justify-between items-center mb-6 px-2">
          <span className="font-bold text-2xl text-[var(--text-Ecriture)]">
            {currentMonth.toLocaleDateString("en-US", { month: "short", year: "numeric" })}
          </span>
          <div className="flex items-center gap-3">
            {/* Bascule entre la grille classique (par défaut, à gauche) et la vue empilée ; le choix est mémorisé */}
            <div className="flex items-center rounded-full border border-gray-200 bg-white p-0.5 text-gray-400">
              <button
                type="button"
                onClick={() => choisirVue(false)}
                aria-pressed={!vueEmpilee}
                title="Vue grille"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${!vueEmpilee ? "bg-SOREA-V1 text-white" : "hover:text-[var(--text-Ecriture)]"}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => choisirVue(true)}
                aria-pressed={vueEmpilee}
                title="Vue empilée"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${vueEmpilee ? "bg-SOREA-V1 text-white" : "hover:text-[var(--text-Ecriture)]"}`}
              >
                <Layers className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-4 text-gray-400">
              <button onClick={() => changeMonth(-1)} className="hover:text-[var(--text-Ecriture)] transition-colors cursor-pointer">
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button onClick={() => changeMonth(1)} className="hover:text-[var(--text-Ecriture)] transition-colors cursor-pointer">
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>

        {vueEmpilee ? (
          /* Point 3 : vue par défaut, les jours en cartes superposées */
          <div className="pt-1 pb-1">{renderCalendarEmpile()}</div>
        ) : (
          <>
            <div className="grid grid-cols-7 text-center text-xs font-semibold text-gray-500 mb-4">
              <div>Lun</div>
              <div>Mar</div>
              <div>Mer</div>
              <div>Jeu</div>
              <div>Ven</div>
              <div>Sam</div>
              <div>Dim</div>
            </div>

            <div className="grid grid-cols-7 border-l border-t border-gray-200 bg-white relative">{renderCalendar()}</div>
          </>
        )}
      </div>

      {!loggedUser && (
        <div className="mt-8 rounded-3xl border border-dashed border-SOREA-V1/40 bg-[#FAF6FF] p-6 text-center text-sm text-[#5E4DA4]">
          Connectez-vous pour activer la todo list du calendrier.
        </div>
      )}

      {loggedUser && showTodoModal && selectedTodoDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div data-cadre-taches className="w-full max-w-2xl rounded-3xl border border-SOREA-V1 bg-white p-6 shadow-2xl relative">
            {/* Bouton croix sans bordure (stroke), hover bg-[#C0ACFF] et icône blanche */}
            <button
              onClick={closeTodoModal}
              className="absolute top-4 right-4 rounded-full p-2 text-gray-600 bg-transparent hover:bg-[#C0ACFF] hover:text-white transition-all cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pr-12">
              <div>
                <p className="text-xs font-semibold text-SOREA-V1">
                  Tâches du {selectedTodoDate.split('-').reverse().join('/')}
                </p>
                <p className="text-2xl font-bold text-[var(--text-Ecriture)] font-boska">
                  {new Date(selectedTodoDate).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                </p>
              </div>

              {/* Navbar déplacée plus à droite avec ml-auto */}
              <div className="flex rounded-2xl border border-purple-200 p-1 bg-white shadow-sm w-fit shrink-0 ml-auto mr-2">
                <button
                  type="button"
                  onClick={() => { setTodoModalTab('todo'); setRouesOuvertes(false); }}
                  className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    todoModalTab === 'todo'
                      ? 'bg-[#C4B5FD] text-purple-950 shadow-sm'
                      : 'text-gray-600 hover:bg-purple-50 font-semibold'
                  }`}
                >
                  Todo-List
                </button>
                <button
                  type="button"
                  onClick={() => { setTodoModalTab('quotidien'); setRouesOuvertes(false); }}
                  className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    todoModalTab === 'quotidien'
                      ? 'bg-[#C4B5FD] text-purple-950 shadow-sm'
                      : 'text-gray-600 hover:bg-purple-50 font-semibold'
                  }`}
                >
                  Quotidien
                </button>
                <button
                  type="button"
                  onClick={() => { setTodoModalTab('jeux'); setRouesOuvertes(false); }}
                  className={`px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    todoModalTab === 'jeux'
                      ? 'bg-[#C4B5FD] text-purple-950 shadow-sm'
                      : 'text-gray-600 hover:bg-purple-50 font-semibold'
                  }`}
                >
                  Bien-être
                </button>
              </div>
            </div>

            {todoModalTab === 'jeux' ? (
              // Onglet « Bien-être » : carrousel en boucle de 3 outils, avec une flèche de chaque côté
              <div className="flex items-center" style={{ gap: 4 }}>
                <button
                  type="button"
                  onClick={() => {
                    setRouesOuvertes(false);
                    setDebutCarrousel((i) => (i + OUTILS_BIEN_ETRE.length - 1) % OUTILS_BIEN_ETRE.length);
                  }}
                  aria-label="Outil précédent"
                  title="Précédent"
                  className="shrink-0 flex items-center justify-center rounded-full hover:bg-purple-50 hover:scale-110 transition-all cursor-pointer"
                  style={{ width: 36, height: 36 }}
                >
                  <img src="/image_icone/ArrowCarousel.svg" alt="" className="object-contain" style={{ width: 24, height: 24, rotate: "90deg" }} />
                </button>
              <div className="grid grid-cols-3 flex-1 min-w-0" style={{ gap: 4 }}>
                {[0, 1, 2].map((decalage) => OUTILS_BIEN_ETRE[(debutCarrousel + decalage) % OUTILS_BIEN_ETRE.length]).map((jeu) => (
                  <div key={jeu.nom} className="relative" style={{ height: 180 }}>
                    <button
                      type="button"
                      title={jeu.nom}
                      aria-label={jeu.nom}
                      aria-expanded={jeu.nom === "Wheel-Spinner" ? rouesOuvertes : undefined}
                      onClick={
                        jeu.nom === "Miroir"
                          ? () => setMesAffirmationsOuvertes(true)
                          : jeu.nom === "Visualisation"
                            ? () => setMesVisualisationsOuvertes(true)
                            : jeu.nom === "Fil Rouge"
                              ? () => setMesFilsRougesOuverts(true) // fenêtre « Mon fil rouge »
                              : (e: React.MouseEvent) => {
                                e.stopPropagation();
                                setRouesOuvertes((o) => !o);
                              }
                      }
                      className="w-full h-full flex items-center justify-center rounded-3xl bg-white p-4 hover:bg-purple-50 hover:scale-105 transition-all cursor-pointer"
                    >
                      {/* taille : en % du cadre, pour équilibrer les trois images */}
                      <img src={jeu.src} alt="" className="object-contain" style={{ width: `${jeu.taille}%`, height: `${jeu.taille}%` }} />
                    </button>

                    {/* Wheel-Spinner : petit panneau des trois roues, toute la largeur du cadre, collé en bas (liens à brancher plus tard) */}
                    {jeu.nom === "Wheel-Spinner" && rouesOuvertes && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-0 right-0 bottom-0 flex items-center justify-around rounded-2xl bg-white border border-purple-200 shadow-lg"
                        style={{ padding: "6px 4px", zIndex: 5 }}
                      >
                        {[
                          // Couleur choisie pour chaque roue sur /Wheel-Spinner (pastel ou pop) : la tête suit ce choix
                          { nom: "Nutrition", categorie: 'nutrition' as const, src: `/image_Design-SOREA/image_Wheel-Spinner/WS_NutritionHead${themeRoue('Nutrition') === 'pop' ? '_Pop' : '_Pastel'}.svg`, verrouillee: isNutritionLocked },
                          { nom: "Bien-être", categorie: 'bien-etre' as const, src: `/image_Design-SOREA/image_Wheel-Spinner/WS_BienEtreHead${themeRoue('BienEtre') === 'pop' ? '_Pop' : '_Pastel'}.svg`, verrouillee: false },
                          { nom: "Sport", categorie: 'sport' as const, src: `/image_Design-SOREA/image_Wheel-Spinner/WS_SportHead${themeRoue('Sport') === 'pop' ? '_Pop' : '_Pastel'}.svg`, verrouillee: isSportLocked },
                        ].map((roue) => (
                          <button
                            key={roue.nom}
                            type="button"
                            // Verrouillée : pas d'infobulle, pas d'effet au survol, le clic ne fait rien
                            title={roue.verrouillee ? undefined : roue.nom}
                            aria-label={roue.verrouillee ? `Roue ${roue.nom} (bientôt disponible)` : `Roue ${roue.nom}`}
                            aria-disabled={roue.verrouillee || undefined}
                            onClick={(e) => {
                              if (roue.verrouillee) {
                                e.preventDefault();
                                return;
                              }
                              setRoueDefis({ nom: roue.nom, image: roue.src, categorie: roue.categorie });
                            }}
                            className={`relative flex items-center justify-center rounded-xl overflow-hidden transition-all ${
                              roue.verrouillee ? "cursor-default" : "hover:bg-purple-50 hover:scale-110 cursor-pointer"
                            }`}
                            style={{ width: "30%", height: 48 }}
                          >
                            <img src={roue.src} alt="" className="w-full h-full object-contain" />
                            {roue.verrouillee && (
                              <span className="absolute inset-0 bg-black/10 backdrop-grayscale backdrop-blur-[1px] flex items-center justify-center rounded-xl">
                                <img src="/image_icone/ClosedPadlockWhite.svg" alt="" className="w-5 h-5 drop-shadow-md" />
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
                <button
                  type="button"
                  onClick={() => {
                    setRouesOuvertes(false);
                    setDebutCarrousel((i) => (i + 1) % OUTILS_BIEN_ETRE.length);
                  }}
                  aria-label="Outil suivant"
                  title="Suivant"
                  className="shrink-0 flex items-center justify-center rounded-full hover:bg-purple-50 hover:scale-110 transition-all cursor-pointer"
                  style={{ width: 36, height: 36 }}
                >
                  <img src="/image_icone/ArrowCarousel.svg" alt="" className="object-contain" style={{ width: 24, height: 24, rotate: "-90deg" }} />
                </button>
              </div>
            ) : (
            <>

            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <input
                type="text"
                value={todoModalTab === 'todo' ? todoInput : quotidienInput}
                onChange={(e) => todoModalTab === 'todo' ? setTodoInput(e.target.value) : setQuotidienInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    todoModalTab === 'todo' ? addTodo() : addQuotidienTodo();
                  }
                }}
                placeholder={todoModalTab === 'todo' ? "Ajouter une tâche..." : "Ajouter une tâche quotidienne..."}
                className="flex-1 min-w-0 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm text-[var(--text-Ecriture)] outline-none transition-all"
              />
              <button
                onClick={todoModalTab === 'todo' ? addTodo : addQuotidienTodo}
                className="rounded-2xl bg-SOREA-V1 px-6 py-3 text-sm font-bold text-white transition hover:bg-[#6f37e6] cursor-pointer"
              >
                Ajouter
              </button>
              {/* Rubrique Quotidien : palette de peinture à droite de « Ajouter ». Un clic ouvre juste en dessous
                  une petite frame avec une colonne de couleurs (fonction des couleurs à brancher plus tard) */}
              {todoModalTab === 'quotidien' && (
                <div
                  className="relative flex shrink-0"
                  style={{ marginRight: 13 }} // décalage vers la gauche : plus le nombre est grand, plus la palette s'écarte du bord
                >
                  <button
                    type="button"
                    title="Palette"
                    aria-label="Palette"
                    aria-expanded={paletteOuverte}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPaletteOuverte((o) => !o);
                    }}
                    className="flex items-center justify-center rounded-2xl px-0.3 hover:bg-purple-50 transition cursor-pointer"
                  >
                    <img src="/image_icone/Palette-peinture_Stroke.svg" alt="" className="w-7 h-7 object-contain" />
                  </button>
                  {paletteOuverte && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute flex flex-col items-center gap-2 rounded-2xl bg-white border border-purple-100 shadow-xl animate-scale-up"
                      style={{ top: "100%", left: "50%", transform: "translateX(-50%)", marginTop: 6, padding: 8, zIndex: 30 }}
                    >
                      {(Object.keys(COULEURS_QUOTIDIEN) as CouleurQuotidien[]).map((cle) => {
                        const c = COULEURS_QUOTIDIEN[cle];
                        const actif = cle === couleurQuotidien;
                        return (
                        <button
                          key={cle}
                          type="button"
                          title={c.nom}
                          aria-label={`Couleur ${c.nom}`}
                          aria-pressed={actif}
                          // Une couleur est toujours utilisée : recliquer sur celle choisie ne change rien
                          onClick={() => {
                            if (actif || !loggedUser) return;
                            setCouleurQuotidien(cle);
                            localStorage.setItem(`sorea_quotidien_couleur_${loggedUser.id}`, cle);
                          }}
                          className="rounded-full hover:scale-110 transition-transform cursor-pointer"
                          style={{
                            width: 24, height: 24, // taille des cercles de couleur
                            boxShadow: actif ? `0 0 0 2px var(--color-Blanc-Violet), 0 0 0 4px ${c.trait}` : undefined, // anneau autour de la couleur utilisée
                          }}
                        >
                          <img src={c.image} alt="" className="w-full h-full object-contain" />
                        </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quotidien : dates de début et de fin de la nouvelle tâche (facultatives) */}
            {todoModalTab === 'quotidien' && (
              <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 text-xs font-medium text-gray-600">
                <span>Du</span>
                <input
                  type="date"
                  value={quotidienDu}
                  min={aujourdhuiTexte()} // pas de date passée
                  max={quotidienAu || undefined}
                  onChange={(e) => setQuotidienDu(e.target.value)}
                  aria-label="Date de début de la tâche quotidienne"
                  className="rounded-xl border border-gray-200 bg-white px-2 py-1 text-xs text-gray-900 outline-none focus:border-SOREA-V1"
                />
                <span>au</span>
                <input
                  type="date"
                  value={quotidienAu}
                  min={quotidienDu && quotidienDu > aujourdhuiTexte() ? quotidienDu : aujourdhuiTexte()}
                  onChange={(e) => setQuotidienAu(e.target.value)}
                  aria-label="Date de fin de la tâche quotidienne"
                  className="rounded-xl border border-gray-200 bg-white px-2 py-1 text-xs text-gray-900 outline-none focus:border-SOREA-V1"
                />
                <span className="text-gray-400">(sans date de fin : tous les jours, sans limite)</span>
              </div>
            )}

            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-2 custom-scrollbar">
              {tachesDeLaRubrique().length > 0 ? (
                tachesDeLaRubrique().map((todo) => {
                  const isQuotidienTab = todoModalTab === 'quotidien';
                  const isQuotidienSelected = isQuotidienTab && estActifLe(todo, selectedTodoDate);
                  const isQuotidienInTodo = !isQuotidienTab && todo.id.startsWith('q-');
                  // Les tâches des roues ne se suppriment pas ; celles du Miroir, de la Visualisation et du Fil Rouge, si
                  const supprimable = !todo.category; // défi de roue : ni menu ni poubelle
                  // Menu « … » (Supprimer, Modifier, Sous-tâche) : pour les tâches écrites à la main, sauf une tâche du
                  // Quotidien affichée dans la Todo-List (elle garde sa poubelle : on la règle dans le Quotidien).
                  // Tâches de jeu (Miroir, Visualisation, Fil Rouge) : pas de sous-tâches, seulement leur poubelle
                  const avecMenu = supprimable && !isQuotidienInTodo && !todo.jeu;
                  const enEdition = editionTache?.id === todo.id;
                  const enAjoutSousTache = ajoutSousTache?.id === todo.id;
                  // Tâche de la rubrique Bien-être (jeux, Fil Rouge en série ou non, défis des roues) : jamais de
                  // sous-tâches (celles d'avant sont ignorées)
                  const sousTaches = estTacheBienEtre(todo) ? [] : todo.sousTaches ?? [];
                  const replie = sousTachesRepliees.has(todo.id) && !enAjoutSousTache;
                  // Tâche Fil Rouge (Todo-List) : les défis de roue tirés pendant sa routine, en sous-tâches
                  const defisFR = isQuotidienTab ? [] : defisSousFilRouge(todo);

                  return (
                    <div
                      key={todo.id}
                      // Pas de glisser-déposer pendant la saisie (le texte du champ doit pouvoir se sélectionner)
                      draggable={!enEdition && !enAjoutSousTache && editionSousTache?.tacheId !== todo.id}
                      onDragStart={() => handleDragStart(todo.id)}
                      onDragOver={handleDragOver}
                      onDrop={() => handleDrop(todo.id)}
                      className="group flex flex-col justify-center rounded-3xl border px-4 py-3 min-h-[70px] transition cursor-grab active:cursor-grabbing"
                    style={{
                      backgroundColor: 
                        isQuotidienTab 
                          ? (isQuotidienSelected ? teinteQuotidien.fond : 'var(--color-Blanc-Violet)') // Blanc si non sélectionnée, couleur choisie si sélectionnée
                          // Défis des roues : plus de couleur de roue, la tête de la roue devant le texte suffit
                          : (isQuotidienInTodo ? teinteQuotidien.fond : 'transparent'),
                      borderColor: 
                        (isQuotidienTab || isQuotidienInTodo) ? teinteQuotidien.trait : '#E5E7EB',
                      minHeight: '70px'
                    }}
                    >
                      <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 flex-1">
                        <img
                          src="/image_icone/DragHandle.svg"
                          alt="Déplacer" 
                          className="w-4 h-4 object-contain cursor-grab active:cursor-grabbing opacity-30 group-hover:opacity-100 transition-opacity shrink-0" 
                          title="Maintenir pour déplacer"
                        />
                        {isQuotidienTab ? (
                          // Bouton d'ajout "+" cliquable à la place de la case à cocher dans Quotidien
                          <button
                            type="button"
                            onClick={() => toggleQuotidienSelection(todo)}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border bg-white transition ${
                              dansSesDates(todo, selectedTodoDate) ? "hover:brightness-95 cursor-pointer" : "opacity-40 cursor-default"
                            }`}
                            style={{ borderColor: teinteQuotidien.trait, color: teinteQuotidien.trait }}
                            title={
                              !dansSesDates(todo, selectedTodoDate)
                                ? `En dehors de ses dates (${todo.bornes ? texteDates(todo.bornes).toLowerCase() : ""})`
                                : isQuotidienSelected ? "Retirer de la Todo-List" : "Ajouter à la Todo-List"
                            }
                          >
                            <span className="text-xs font-bold leading-none">{isQuotidienSelected ? "-" : "+"}</span>
                          </button>
                        ) : estDefiImpossible(todo) ? (
                          // Défi « Je ne peux pas le faire » : case grisée, non cochable (la tâche reste comme trace)
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-gray-300 cursor-default"
                            style={{ backgroundColor: "#F3F4F6" }}
                            title="Défi non réalisable : il reste dans ta Todo-List pour t'aider à comprendre ce qui t'en a empêchée"
                            aria-label="Défi non réalisable, ne peut pas être coché"
                          />
                        ) : (
                          <span
                            className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition ${
                              todo.completed ? "border-emerald-500 bg-emerald-500" : "border-gray-300 bg-white"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={todo.completed}
                              // Tâche-maîtresse : pas cochable à la main (elle se coche avec ses sous-tâches) ;
                              // un clic déplie seulement ses sous-tâches
                              onChange={() => (sousTaches.length > 0 ? basculerRepli(todo.id, false) : toggleTodo(todo.id))}
                              // Curseur normal (pas la main) tant qu'elle ne se coche pas à la main : tâche-maîtresse,
                              // Fil Rouge (en série ou non) dont les jeux du jour ne sont pas tous terminés,
                              // tâche du Quotidien un jour à venir
                              className={`absolute inset-0 h-full w-full opacity-0 ${
                                sousTaches.length > 0 ||
                                (!todo.completed && filRougeIncomplet(todo, selectedTodoDate)) ||
                                (todo.completed && estTacheFilRouge(todo)) ||
                                quotidienAVenir(todo, selectedTodoDate)
                                  ? "cursor-default"
                                  : "cursor-pointer"
                              }`}
                              title={
                                todo.completed && estTacheFilRouge(todo)
                                  ? "Tâche validée aujourd'hui : elle reste cochée pour protéger ta série"
                                  : !todo.completed && filRougeIncomplet(todo, selectedTodoDate)
                                  ? "Termine ta routine pour pouvoir valider cette tâche"
                                  : quotidienAVenir(todo, selectedTodoDate)
                                  ? "Tâche du Quotidien : elle se cochera le jour venu"
                                  : sousTaches.length > 0
                                  ? "Coche ses sous-tâches : cette case se cochera toute seule"
                                  : undefined
                              }
                            />
                            {todo.completed && (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 text-white">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </span>
                        )}

                        {enEdition ? (
                          // « Modifier » : le texte se change sur place (Entrée enregistre, Échap annule)
                          <input
                            autoFocus
                            value={editionTache?.texte ?? ""}
                            onChange={(e) => setEditionTache({ id: todo.id, texte: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") modifierTache(todo.id, editionTache?.texte ?? "");
                              if (e.key === "Escape") setEditionTache(null);
                            }}
                            onBlur={() => modifierTache(todo.id, editionTache?.texte ?? "")}
                            aria-label="Modifier la tâche"
                            className="flex-1 min-w-0 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-sm text-gray-900 outline-none focus:border-SOREA-V1"
                          />
                        ) : (
                        // Texte de la tâche, suivi de la flèche des sous-tâches collée à sa droite
                        <div className="flex flex-1 min-w-0 items-center gap-1">
                        {(() => {
                          // Détermination de l'URL de redirection selon la catégorie ou le texte de la tâche
                          let wheelUrl = "";
                          const txt = todo.text.toLowerCase();
                          if (todo.jeu) {
                            // Tâche du Miroir ou de la Visualisation : pas de lien vers une roue
                          } else if (todo.category === 'bien-etre' || txt.includes('introspection') || txt.includes('gratitude') || txt.includes('pleine conscience') || txt.includes('intelligence émotionnelle') || txt.includes('action & défis de confiance') || txt.includes('maîtrise de soi') || txt.includes('inspiration') || txt.includes('se retrouver') || txt.includes('vision & projection') || txt.includes('lâcher-prise')) {
                            wheelUrl = "/Wheel-Spinner/BienEtre";
                          } else if (todo.category === 'sport' || txt.includes('ma force intérieure') || txt.includes('équilibre corporel') || txt.includes('fluidité du corps') || txt.includes('énergie & motivation') || txt.includes('écoute corporelle') || txt.includes('récupération active') || txt.includes('le plaisir de bouger') || txt.includes('oser se dépasser') || txt.includes('mouvement & régularité') || txt.includes('bien dans son corps')) {
                            wheelUrl = "/Wheel-Spinner/Sport";
                          } else if (todo.category === 'nutrition' || txt.includes('nourrir mon corps') || txt.includes('équilibre & harmonie') || txt.includes('hydratation consciente') || txt.includes('énergie & vitalité') || txt.includes('couleurs dans l assiette') || txt.includes('savourer l instant') || txt.includes('saveurs du monde') || txt.includes('digestion sereine') || txt.includes('mon assiette intelligente') || txt.includes('relation alimentaire')) {
                            wheelUrl = "/Wheel-Spinner/Nutrition";
                          }

                          const content = (
                            <span 
                              className={`text-sm ${todo.completed ? "text-gray-400 line-through" : ""}`}
                              style={{
                                color: todo.completed 
                                  ? "#9CA3AF" 
                                  : (isQuotidienTab || isQuotidienInTodo)
                                  ? "#111827" 
                                  : "#111827"
                              }}
                            >
                              {todo.jeu ? (
                                <>
                                  {/* Image du jeu devant le titre (hauteur du texte : la tâche garde sa hauteur) */}
                                  <img
                                    src={IMAGE_TACHE_JEU[todo.jeu.type].src}
                                    alt=""
                                    className="inline-block object-contain"
                                    style={{
                                      width: IMAGE_TACHE_JEU[todo.jeu.type].largeur,
                                      height: IMAGE_TACHE_JEU[todo.jeu.type].hauteur,
                                      marginRight: 6,
                                      verticalAlign: "middle",
                                    }}
                                  />
                                  {todo.jeu.type === 'filrouge' ? (
                                    // Fil Rouge : « Titre du fil rouge » pour « objectif »
                                    <>
                                      <span style={todo.completed ? undefined : { color: "var(--color-SOREA-V1)", fontWeight: 600 }}>{todo.jeu.titre}</span>
                                      {" pour "}
                                      {todo.jeu.objectif || "…"}
                                    </>
                                  ) : (
                                    <>
                                      {DEBUT_TACHE_JEU[todo.jeu.type]}{" "}
                                      <span style={todo.completed ? undefined : { color: "var(--color-SOREA-V1)", fontWeight: 600 }}>{todo.jeu.titre}</span>
                                    </>
                                  )}
                                </>
                              ) : todo.text.includes(" : ") ? (
                                // Défi d'une roue (« C'est parti ! ») : titre et « : » en gras
                                <>
                                  {/* Tête de la roue devant le texte (Todo-List et Quotidien), en pastel ou pop */}
                                  {todo.category && (
                                    <img
                                      src={`/image_Design-SOREA/image_Wheel-Spinner/${
                                        todo.category === 'sport' ? 'WS_SportHead' : todo.category === 'nutrition' ? 'WS_NutritionHead' : 'WS_BienEtreHead'
                                      }${themeRoue(todo.category === 'sport' ? 'Sport' : todo.category === 'nutrition' ? 'Nutrition' : 'BienEtre') === 'pop' ? '_Pop' : '_Pastel'}.svg`}
                                      alt=""
                                      className="inline-block object-contain"
                                      style={{ width: 32, height: 32, marginRight: 6, verticalAlign: "middle" }} // taille des têtes de roue
                                    />
                                  )}
                                  <strong>{todo.text.slice(0, todo.text.indexOf(" : ") + 2)}</strong>
                                  {todo.text.slice(todo.text.indexOf(" : ") + 2)}
                                </>
                              ) : (
                                todo.text
                              )}
                            </span>
                          );

                          // Tâche-maîtresse (Todo-List et Quotidien) : un clic sur son texte plie / déplie ses
                          // sous-tâches, comme sa flèche (défi d'une roue mis à part : son texte ouvre sa card)
                          if (sousTaches.length > 0 && !todo.category) {
                            return (
                              <button
                                type="button"
                                onClick={() => basculerRepli(todo.id, !replie)}
                                title={replie ? "Afficher les sous-tâches" : "Masquer les sous-tâches"}
                                aria-expanded={!replie}
                                className="min-w-0 text-left cursor-pointer"
                              >
                                {content}
                              </button>
                            );
                          }
                          // Rubrique Quotidien : aucune tâche n'est cliquable
                          if (isQuotidienTab) {
                            return <div className="min-w-0">{content}</div>;
                          }
                          // Défi d'une roue : sa card s'ouvre devant la to-do (au lieu d'aller sur la page de la roue)
                          if (todo.category) {
                            return (
                              <button
                                type="button"
                                onClick={() => setCarteDefi(todo)}
                                className="hover:underline min-w-0 text-left cursor-pointer"
                              >
                                {content}
                              </button>
                            );
                          }
                          if (wheelUrl) {
                            return (
                              <a href={wheelUrl} className="hover:underline min-w-0">
                                {content}
                              </a>
                            );
                          }
                          // Tâche d'affirmation : lance le jeu du Miroir avec cette affirmation
                          if (todo.jeu?.type === 'affirmation') {
                            const titre = todo.jeu.titre;
                            return (
                              <a href="/mirror/miroir" onClick={() => lancerAffirmation(titre)} className="hover:underline min-w-0">
                                {content}
                              </a>
                            );
                          }
                          // Tâche de visualisation : lance le jeu de la Visualisation avec cette pellicule
                          if (todo.jeu?.type === 'visualisation') {
                            const titre = todo.jeu.titre;
                            return (
                              <a href="/visualization/visualisation" onClick={() => lancerVisualisation(titre)} className="hover:underline min-w-0">
                                {content}
                              </a>
                            );
                          }
                          // Tâche Fil Rouge : lance le premier jeu de ce Fil Rouge.
                          // Jour à venir : pas de lien, on ne joue pas en avance (on termine d'abord aujourd'hui).
                          if (todo.jeu?.type === 'filrouge' && !!selectedTodoDate && selectedTodoDate > aujourdhuiTexte()) {
                            return <div className="min-w-0">{content}</div>;
                          }
                          // Tâche Fil Rouge : lance le premier jeu de ce Fil Rouge
                          if (todo.jeu?.type === 'filrouge') {
                            return (
                              <a
                                href="/fil_rouge"
                                onClick={(e) => {
                                  // Démarre (ou reprend) le parcours de ce Fil Rouge, puis ouvre le jeu à faire
                                  e.preventDefault();
                                  // Tâche verrouillée de l'engagement : continue l'engagement ; les autres se jouent librement
                                  const lien = lancerDepuisTache(todo.jeu!.titre, todo.jeu!.objectif, !!todo.engagementFilRouge);
                                  if (lien) window.location.href = lien;
                                }}
                                className="hover:underline min-w-0"
                              >
                                {content}
                              </a>
                            );
                          }
                          return <div className="min-w-0">{content}</div>;
                        })()}
                        {(sousTaches.length > 0 || defisFR.length > 0) && (
                          // Flèche : plie / déplie les sous-tâches, couleur des chiffres des jours du Quotidien
                          <button
                            type="button"
                            onClick={() => basculerRepli(todo.id, !replie)}
                            title={replie ? "Afficher les sous-tâches" : "Masquer les sous-tâches"}
                            aria-label={replie ? "Afficher les sous-tâches" : "Masquer les sous-tâches"}
                            aria-expanded={!replie}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition hover:bg-black/5 cursor-pointer"
                            style={{ color: teinteQuotidien.chiffre }}
                          >
                            {replie ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
                          </button>
                        )}
                        </div>
                        )}
                      </div>
                      {/* Compteurs, juste à gauche du « … » ou de la poubelle */}
                      <div className="flex shrink-0 items-center gap-1">
                      {/* Fil Rouge en série : jeux terminés ce jour-là */}
                      {progressionFilRouge(todo, selectedTodoDate) && (
                        <span
                          title="Jeux du Fil Rouge terminés ce jour-là"
                          className="text-sm"
                          style={{ fontWeight: 700, color: todo.completed ? "#9CA3AF" : "var(--color-SOREA-Red)" }}
                        >
                          {progressionFilRouge(todo, selectedTodoDate)}
                        </span>
                      )}
                      {/* Tâche-maîtresse (Todo-List) : sous-tâches cochées, couleur de la flèche */}
                      {!isQuotidienTab && sousTaches.length > 0 && (
                        <span
                          title="Sous-tâches cochées"
                          className="text-sm"
                          style={{ fontWeight: 700, color: teinteQuotidien.chiffre }}
                        >
                          {sousTaches.filter((s) => s.completed).length}/{sousTaches.length}
                        </span>
                      )}
                      {avecMenu ? (
                        // Menu « … » : Supprimer, Modifier, Sous-tâche
                        <button
                          type="button"
                          onClick={(e) => {
                            if (menuTache?.id === todo.id) {
                              setMenuTache(null);
                              return;
                            }
                            const r = e.currentTarget.getBoundingClientRect();
                            // Le menu reste dans la fenêtre des tâches : s'il dépasserait en bas, il s'ouvre au-dessus du « … »
                            const cadre = e.currentTarget.closest('[data-cadre-taches]')?.getBoundingClientRect();
                            const limiteBas = Math.min(cadre ? cadre.bottom : window.innerHeight, window.innerHeight) - 8;
                            // Modifier, Sous-tâche, Supprimer ; + Dates dans le Quotidien pour une tâche sans dates
                            const hauteurMenu = (3 + (isQuotidienTab && !todo.bornes ? 1 : 0)) * 36 + 14;
                            const droite = window.innerWidth - r.right;
                            setMenuTache(
                              r.bottom + 4 + hauteurMenu > limiteBas
                                ? { id: todo.id, bas: window.innerHeight - r.top + 4, droite }
                                : { id: todo.id, haut: r.bottom + 4, droite }
                            );
                          }}
                          title="Options de la tâche"
                          aria-label="Options de la tâche"
                          aria-haspopup="menu"
                          aria-expanded={menuTache?.id === todo.id}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-purple-50 hover:text-SOREA-V1 cursor-pointer"
                        >
                          <MoreHorizontal className="h-5 w-5" />
                        </button>
                      ) : supprimable ? (
                        // Tâche du Quotidien dans la Todo-List : seulement la poubelle (retirée de ce jour-là)
                        <button
                          onClick={() => deleteTodo(todo.id)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:text-[var(--color-SOREA-Red)] cursor-pointer"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      ) : null}
                      </div>
                      </div>

                      {/* Sous-tâches : cochables dans la Todo-List (chaque jour pour une tâche du Quotidien) ; dans le
                          Quotidien, la liste se règle sans case à cocher, comme la tâche */}
                      {/* Tâche du Quotidien avec des dates : intervalle montré, mais il ne se change que dans le Quotidien */}
                      {todo.bornes && !isQuotidienTab && (
                        <p className="mt-1 ml-[52px] text-xs font-medium" style={{ color: teinteQuotidien.chiffre }}>
                          {texteDates(todo.bornes)}
                        </p>
                      )}
                      {/* Quotidien : les dates se changent ici (début vidé : plus de dates) */}
                      {isQuotidienTab && (todo.bornes || editionDates === todo.id) && (
                        <div
                          className="mt-1.5 ml-[52px] flex flex-wrap items-center gap-2 text-xs font-medium"
                          style={{ color: teinteQuotidien.chiffre }}
                          onDragStart={(e) => e.stopPropagation()}
                        >
                          <span>Du</span>
                          <input
                            type="date"
                            value={todo.bornes?.du ?? ""}
                            min={aujourdhuiTexte()} // pas de date passée
                            max={todo.bornes?.au || undefined}
                            onChange={(e) => changerDates(todo.id, e.target.value, todo.bornes?.au)}
                            aria-label="Date de début"
                            className="rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-900 outline-none focus:border-SOREA-V1"
                          />
                          <span>au</span>
                          <input
                            type="date"
                            value={todo.bornes?.au ?? ""}
                            min={todo.bornes?.du && todo.bornes.du > aujourdhuiTexte() ? todo.bornes.du : aujourdhuiTexte()}
                            onChange={(e) =>
                              changerDates(todo.id, todo.bornes?.du || (e.target.value ? aujourdhuiTexte() : ""), e.target.value)
                            }
                            aria-label="Date de fin"
                            className="rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-900 outline-none focus:border-SOREA-V1"
                          />
                          {todo.bornes && (
                            <button
                              type="button"
                              onClick={() => changerDates(todo.id, "")}
                              title="Retirer les dates"
                              aria-label="Retirer les dates"
                              className="flex h-5 w-5 items-center justify-center rounded-full text-gray-400 hover:text-[var(--color-SOREA-Red)] cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      {((sousTaches.length > 0 && !replie) || enAjoutSousTache || (defisFR.length > 0 && !replie)) && (
                        // Sous-tâches déplaçables (poignée en plus) : la liste commence plus à gauche, cases alignées
                        <ul className={`mt-2 ${avecMenu ? "ml-[26px]" : "ml-[52px]"} mr-2 space-y-1.5`} onDragStart={(e) => e.stopPropagation()}>
                          {!replie && sousTaches.map((s) => {
                            // Déplaçable là où se règle la tâche (pas une tâche du Quotidien affichée dans la Todo-List),
                            // et pas pendant la saisie de son texte
                            const enEditionSous = editionSousTache?.tacheId === todo.id && editionSousTache.sousId === s.id;
                            const deplacable = avecMenu && sousTaches.length > 1 && !enEditionSous;
                            const glissee = sousTacheGlissee?.tacheId === todo.id && sousTacheGlissee.sousId === s.id;
                            return (
                            <li
                              key={s.id}
                              draggable={deplacable}
                              onDragStart={(e) => {
                                e.stopPropagation(); // la tâche-maîtresse, elle, ne bouge pas
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", s.text);
                                setSousTacheGlissee({ tacheId: todo.id, sousId: s.id });
                              }}
                              onDragOver={(e) => {
                                // Seulement entre les sous-tâches de la même tâche
                                if (sousTacheGlissee?.tacheId !== todo.id) return;
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onDrop={(e) => {
                                if (sousTacheGlissee?.tacheId !== todo.id) return; // une tâche lâchée ici : gérée par la tâche
                                e.preventDefault();
                                e.stopPropagation();
                                deplacerSousTache(todo.id, sousTacheGlissee.sousId, s.id);
                                setSousTacheGlissee(null);
                              }}
                              onDragEnd={() => setSousTacheGlissee(null)}
                              className={`group/sous flex items-center gap-2.5 text-sm ${glissee ? "opacity-40" : ""} ${
                                deplacable ? "cursor-grab active:cursor-grabbing" : ""
                              }`}
                            >
                              {avecMenu && (
                                <img
                                  src="/image_icone/DragHandle.svg"
                                  alt=""
                                  aria-hidden
                                  draggable={false}
                                  className={`h-4 w-4 shrink-0 object-contain transition-opacity ${
                                    deplacable ? "opacity-20 group-hover/sous:opacity-100" : "invisible"
                                  }`}
                                  title={deplacable ? "Maintenir pour déplacer la sous-tâche" : undefined}
                                />
                              )}
                              {isQuotidienTab ? (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: teinteQuotidien.chiffre }} // comme la flèche : couleur des chiffres des jours
                                />
                              ) : (
                                <span
                                  className={`relative flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition ${
                                    s.completed ? "border-emerald-500 bg-emerald-500" : "border-gray-300 bg-white"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={!!s.completed}
                                    // Tâche du Quotidien un jour à venir : la sous-tâche ne se coche pas encore
                                    title={quotidienAVenir(todo, selectedTodoDate) ? "Tâche du Quotidien : elle se cochera le jour venu" : undefined}
                                    onChange={() => basculerSousTache(todo.id, s.id)}
                                    aria-label={`Sous-tâche : ${s.text}`}
                                    className={`absolute inset-0 h-full w-full opacity-0 ${
                                      quotidienAVenir(todo, selectedTodoDate) ? "cursor-default" : "cursor-pointer"
                                    }`}
                                  />
                                  {s.completed && (
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3 text-white">
                                      <path d="M5 13l4 4L19 7" />
                                    </svg>
                                  )}
                                </span>
                              )}
                              {editionSousTache?.tacheId === todo.id && editionSousTache.sousId === s.id ? (
                                // Crayon : le texte se change sur place (Entrée enregistre, Échap annule)
                                <input
                                  autoFocus
                                  value={editionSousTache.texte}
                                  onChange={(e) => setEditionSousTache({ tacheId: todo.id, sousId: s.id, texte: e.target.value })}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") modifierSousTache(todo.id, s.id, editionSousTache.texte);
                                    if (e.key === "Escape") setEditionSousTache(null);
                                  }}
                                  onBlur={() => modifierSousTache(todo.id, s.id, editionSousTache.texte)}
                                  aria-label="Modifier la sous-tâche"
                                  className="flex-1 min-w-0 rounded-lg border border-purple-200 bg-white px-2 py-1 text-sm text-gray-900 outline-none focus:border-SOREA-V1"
                                />
                              ) : (
                                <span className={`flex-1 ${!isQuotidienTab && s.completed ? "text-gray-400 line-through" : "text-gray-700"}`}>
                                  {s.text}
                                </span>
                              )}
                              {/* Modifier / retirer une sous-tâche : là où se règle la tâche (pas pour une tâche du Quotidien dans la Todo-List) */}
                              {avecMenu && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditionTache(null);
                                      setEditionSousTache({ tacheId: todo.id, sousId: s.id, texte: s.text });
                                    }}
                                    title="Modifier cette sous-tâche"
                                    aria-label={`Modifier la sous-tâche ${s.text}`}
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-gray-300 transition hover:text-SOREA-V1 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editionSousTache?.sousId === s.id) setEditionSousTache(null);
                                      supprimerSousTache(todo.id, s.id);
                                    }}
                                    title="Supprimer cette sous-tâche"
                                    aria-label={`Supprimer la sous-tâche ${s.text}`}
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-gray-300 transition hover:text-[var(--color-SOREA-Red)] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </li>
                            );
                          })}
                          {/* Défis de roue tirés pendant la routine de ce Fil Rouge : cochés comme dans la Todo-List
                              (le jeu de la roue compte alors pour le Fil Rouge), leur texte ouvre leur card ;
                              ni crayon, ni poubelle, ni déplacement */}
                          {!replie && defisFR.map((d) => (
                            <li key={d.id} className="flex items-center gap-2.5 text-sm">
                              {estDefiImpossible(d) ? (
                                <span
                                  className="h-4 w-4 shrink-0 rounded-[5px] border border-gray-300 cursor-default"
                                  style={{ backgroundColor: "#F3F4F6" }}
                                  title="Défi non réalisable : il reste dans ta Todo-List pour t'aider à comprendre ce qui t'en a empêchée"
                                />
                              ) : (
                                <span
                                  className={`relative flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition ${
                                    d.completed ? "border-emerald-500 bg-emerald-500" : "border-gray-300 bg-white"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={d.completed}
                                    onChange={() => toggleTodo(d.id)}
                                    aria-label={`Défi : ${d.text}`}
                                    className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                                  />
                                  {d.completed && (
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3 text-white">
                                      <path d="M5 13l4 4L19 7" />
                                    </svg>
                                  )}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setCarteDefi(d)}
                                className={`flex-1 min-w-0 text-left hover:underline cursor-pointer ${
                                  d.completed ? "text-gray-400 line-through" : "text-gray-700"
                                }`}
                              >
                                {d.text.includes(" : ") ? (
                                  <>
                                    <strong>{d.text.slice(0, d.text.indexOf(" : ") + 2)}</strong>
                                    {d.text.slice(d.text.indexOf(" : ") + 2)}
                                  </>
                                ) : (
                                  d.text
                                )}
                              </button>
                            </li>
                          ))}
                          {enAjoutSousTache && (
                            <li className="flex items-center gap-2">
                              <input
                                autoFocus
                                value={ajoutSousTache?.texte ?? ""}
                                onChange={(e) => setAjoutSousTache({ id: todo.id, texte: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    ajouterSousTache(todo.id, ajoutSousTache?.texte ?? "");
                                    setAjoutSousTache({ id: todo.id, texte: "" }); // on peut en enchaîner plusieurs
                                  }
                                  if (e.key === "Escape") setAjoutSousTache(null);
                                }}
                                placeholder="Nouvelle sous-tâche (Entrée pour ajouter)"
                                aria-label="Nouvelle sous-tâche"
                                className="flex-1 min-w-0 rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-sm text-gray-900 outline-none focus:border-SOREA-V1"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  ajouterSousTache(todo.id, ajoutSousTache?.texte ?? "");
                                  setAjoutSousTache(null);
                                }}
                                className="rounded-xl bg-SOREA-V1 px-3 py-1.5 text-xs font-bold text-white hover:bg-[#6a3cb0] transition cursor-pointer"
                              >
                                Ajouter
                              </button>
                              <button
                                type="button"
                                onClick={() => setAjoutSousTache(null)}
                                title="Annuler"
                                aria-label="Annuler la sous-tâche"
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </li>
                          )}
                        </ul>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="rounded-3xl border border-dashed border-gray-300 bg-white px-4 py-6 text-center text-sm text-gray-500">
                  {todoModalTab === 'todo' 
                    ? "Aucune tâche pour ce jour. Ajoutez-en une via le champ ci-dessus."
                    : "Aucune tâche quotidienne enregistrée. Ajoutez-en une via le champ ci-dessus."}
                </p>
              )}
            </div>
            </>
            )}
          </div>
        </div>
      )}

      {mesAffirmationsOuvertes && (
        <MesAffirmations
          couleurQuotidien={teinteQuotidien.chiffre}
          onFermer={() => setMesAffirmationsOuvertes(false)}
          onAjouter={(cible, titre) => ajouterTacheJeu(cible, 'affirmation', titre)}
          rubriqueDe={(titre) => rubriqueTacheJeu('affirmation', titre)}
        />
      )}
      {/* Menu « … » d'une tâche : posé sur la page (la liste défile, il ne doit pas y être coupé). Un clic ailleurs,
          un défilement ou Échap le ferme. */}
      {menuTache &&
        typeof document !== "undefined" &&
        (() => {
          const tache =
            todoModalTab === 'quotidien'
              ? quotidienTodos.find((t) => t.id === menuTache.id)
              : (selectedTodoDate ? todosByDate[selectedTodoDate] || [] : []).find((t) => t.id === menuTache.id);
          if (!tache) return null;
          const fermer = () => setMenuTache(null);
          const choix = (libelle: string, icone: React.ReactNode, action: () => void, danger = false, disabled = false) => (
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                fermer();
                action();
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
                disabled
                  ? "text-gray-300 cursor-not-allowed"
                  : danger
                  ? "text-[var(--color-SOREA-Red)] hover:bg-red-50 cursor-pointer"
                  : "text-gray-700 hover:bg-purple-50 hover:text-SOREA-V1 cursor-pointer"
              }`}
            >
              {icone}
              {libelle}
            </button>
          );
          return createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 70 }}
              onClick={fermer}
              onWheel={fermer}
              onKeyDown={(e) => e.key === "Escape" && fermer()}
            >
              <div
                role="menu"
                aria-label="Options de la tâche"
                onClick={(e) => e.stopPropagation()}
                className="absolute w-44 rounded-2xl border border-purple-100 bg-white p-1.5 shadow-xl animate-scale-up"
                style={{ top: menuTache.haut, bottom: menuTache.bas, right: menuTache.droite }}
              >
                {!tache.jeu &&
                  choix("Modifier", <Pencil className="h-4 w-4" />, () => {
                    setAjoutSousTache(null);
                    setEditionTache({ id: tache.id, texte: tache.text });
                  })}
                {/* Quotidien : dates de début et de fin d'une tâche qui n'en a pas encore */}
                {todoModalTab === 'quotidien' &&
                  !tache.bornes &&
                  choix("Dates", <CalendarRange className="h-4 w-4" />, () => {
                    // Début aujourd'hui par défaut (la fin reste à choisir)
                    setEditionDates(tache.id);
                    changerDates(tache.id, aujourdhuiTexte());
                  })}
                {/* Tâche de la rubrique Bien-être : pas de sous-tâches */}
                {!estTacheBienEtre(tache) &&
                  choix("Sous-tâche", <ListPlus className="h-4 w-4" />, () => {
                    setEditionTache(null);
                    setAjoutSousTache({ id: tache.id, texte: "" });
                    basculerRepli(tache.id, false); // on voit la liste où s'ajoute la sous-tâche
                  })}
                {tache.text && (() => {
                  // Une tâche du Quotidien ne se copie pas depuis la rubrique Todo-List ; et « Copier » se désactive une fois la tâche copiée
                  const quotidienEnTodo = todoModalTab === 'todo' && tache.id.startsWith('q-');
                  const dejaCopiee = tacheCopieeId === tache.id;
                  return choix(
                    "Copier",
                    <Copy className="h-4 w-4" />,
                    () => {
                      copierTexteTache(tache.text);
                      setTacheCopieeId(tache.id);
                    },
                    false,
                    quotidienEnTodo || dejaCopiee
                  );
                })()}
                {choix("Supprimer", <Trash2 className="h-4 w-4" />, () => deleteTodo(tache.id), true)}
              </div>
            </div>,
            document.body
          );
        })()}
      {carteDefi && <CarteDefiRoue tache={carteDefi} onFermer={() => setCarteDefi(null)} />}
      <MessageSorea message={messageCalendrier} onFermer={() => setMessageCalendrier(null)} />
      {copieFaite &&
        createPortal(
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] rounded-full bg-SOREA-V1 text-white text-sm font-semibold px-4 py-2 shadow-lg animate-scale-up">
            Tâche copiée
          </div>,
          document.body
        )}
      {roueDefis && selectedTodoDate && (
        <MesDefisRoue
          couleurQuotidien={teinteQuotidien.chiffre}
          nom={roueDefis.nom}
          image={roueDefis.image}
          categorie={roueDefis.categorie}
          dateAffichee={selectedTodoDate.split('-').reverse().join('/')}
          defis={defisDeLaRoue(roueDefis.categorie)}
          onDeplacer={(defi, depuis, vers) => deplacerDefi(defi, depuis, vers, roueDefis.categorie)}
          onFermer={() => setRoueDefis(null)}
        />
      )}
      {mesFilsRougesOuverts && (
        <MesFilsRouges
          onFermer={() => setMesFilsRougesOuverts(false)}
          couleurQuotidien={teinteQuotidien.chiffre}
          onAjouter={(cible, titre, objectif) => {
            ajouterTacheJeu(cible, 'filrouge', titre, objectif);
            setMesFilsRougesOuverts(false);
          }}
          rubriqueDe={(titre, objectif) => rubriqueTacheJeu('filrouge', titre, objectif)}
        />
      )}
      {mesVisualisationsOuvertes && (
        <MesVisualisations
          couleurQuotidien={teinteQuotidien.chiffre}
          onFermer={() => setMesVisualisationsOuvertes(false)}
          onAjouter={(cible, titre) => ajouterTacheJeu(cible, 'visualisation', titre)}
          rubriqueDe={(titre) => rubriqueTacheJeu('visualisation', titre)}
        />
      )}

      {selectedDate && activeTab === 'calendar' && (() => {
        const currentSelectedPhase = getPhaseForDate(selectedDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const isFutureDate = selectedDate > today;
        const veilleSelection = new Date(selectedDate);
        veilleSelection.setDate(veilleSelection.getDate() - 1);
        const jourSelection = localDay(selectedDate);
        // « Mes règles continuent » / « Mes règles sont finies » : aujourd'hui ou un jour passé (correction après coup),
        // dans les 15 jours qui suivent le début des dernières règles
        const lastStartDay = profile?.lastPeriodStartDate ? String(profile.lastPeriodStartDate).slice(0, 10) : null;
        const daysSincePeriodStart = lastStartDay ? dayDiff(lastStartDay, jourSelection) : -1;
        const canUpdatePeriod = !isFutureDate && daysSincePeriodStart >= 0 && daysSincePeriodStart <= 14;
        // « Mes règles sont finies » : pendant les règles (phase Hiver) sauf le 1er jour, ou le lendemain du dernier
        // jour de règles affiché (pour confirmer une fin, ou la reculer d'un jour sans passer par « continuent »)
        const canEndPeriod =
          canUpdatePeriod &&
          daysSincePeriodStart >= 1 &&
          (currentSelectedPhase === 'Hiver' || getPhaseForDate(veilleSelection) === 'Hiver');
        // « Mes règles sont en retard » : seulement le 1er jour PRÉVU des règles (début de phase Hiver estimé),
        // pas un début de règles déjà enregistré, ni un jour à venir
        const debutDejaEnregistre =
          jourSelection === lastStartDay || history.some((h) => String(h.startDate).slice(0, 10) === jourSelection);
        // Retard déjà signalé ce jour-là : le bouton reste actif pour pouvoir le retirer
        // (une fois validé, ce jour n'est plus affiché en phase Hiver)
        // « Mes règles ont commencé » : pas en phase Hiver, pas un jour à venir, et après le dernier début enregistré
        // (une date plus ancienne remplacerait les dernières règles enregistrées et fausserait l'historique)
        const canDebuterRegles =
          currentSelectedPhase !== 'Hiver' && !isFutureDate && (!lastStartDay || jourSelection > lastStartDay);
        // Jour prévu des prochaines règles (dernier début + durée du cycle), sans tenir compte d'un retard déjà signalé
        const jourPrevuRegles =
          lastStartDay && profile?.isActive && situation !== 'perimenopause'
            ? ajouterJours(lastStartDay, clampCycleLength(profile.cycleLength))
            : null;
        // Jour prévu raté : sur un jour passé APRÈS le jour prévu (aucunes règles enregistrées depuis),
        // le retard reste signalable. Il est enregistré à la date prévue, pour que le bandeau,
        // les synthèses et le serveur comptent le retard depuis cette date.
        const retardApresCoup =
          !!jourPrevuRegles && !isFutureDate && jourSelection > jourPrevuRegles && !rectifierByDay[jourSelection]?.absent;
        const canSignalerRetard =
          retardApresCoup ||
          !!rectifierByDay[jourSelection]?.absent ||
          (!isFutureDate &&
            !debutDejaEnregistre &&
            currentSelectedPhase === 'Hiver' &&
            getPhaseForDate(veilleSelection) !== 'Hiver');
        // Infobulle : prochaine date où les règles doivent commencer, à partir d'aujourd'hui, selon les mêmes
        // prévisions que le calendrier (historique réel, durée du cycle, retard signalé) : 1er jour Hiver qui suit un jour non Hiver
        const prochainesRegles = (() => {
          const jour = new Date(today);
          const veille = new Date(today);
          veille.setDate(veille.getDate() - 1);
          for (let i = 0; i < 120; i++) {
            if (getPhaseForDate(jour) === 'Hiver' && getPhaseForDate(veille) !== 'Hiver') return localDay(jour);
            jour.setDate(jour.getDate() + 1);
            veille.setDate(veille.getDate() + 1);
          }
          return null;
        })();
        // Après coup : état enregistré à la date prévue, inversé si un changement attend « Valider »
        const retardActif = retardApresCoup
          ? !!joursEnregistres[jourPrevuRegles!]?.absent !== (retardEnAttente === jourPrevuRegles)
          : !!rectifierByDay[jourSelection]?.absent;

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-3xl border border-SOREA-V1 bg-white p-8 shadow-2xl relative">
            
            {/* En-tête */}
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-sm font-semibold text-[#5B3ABC]">
                  Suivi quotidien
                </p>
                <p className="text-2xl font-bold text-[var(--text-Ecriture)]">
                  {selectedDate.toLocaleDateString("fr-FR", { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
                {infosGrossesse(localDay(selectedDate)) && (
                  <p className="text-sm font-semibold text-[var(--color-SOREA-R1)] mt-1">
                    Semaine {infosGrossesse(localDay(selectedDate))!.semaines} · Trimestre {infosGrossesse(localDay(selectedDate))!.trimestre}
                  </p>
                )}
                {infosPostpartum(localDay(selectedDate)) && (
                  <p className="text-sm font-semibold text-[var(--color-SOREA-R1)] mt-1">
                    Semaine {infosPostpartum(localDay(selectedDate))!.semaine} après l'accouchement
                  </p>
                )}
                {situation === 'projet' && getFertiliteForDay(localDay(selectedDate)) && (
                  <p className="text-sm font-semibold text-[#00B8B3] mt-1">
                    {getFertiliteForDay(localDay(selectedDate)) === 'pic' ? 'Pic de fertilité' : 'Fenêtre fertile'}
                  </p>
                )}
              </div>
              <button
                onClick={() => setSelectedDate(null)}
                className="rounded-full border border-gray-200 bg-white p-2 text-gray-600 transition hover:border-SOREA-V1 hover:text-[var(--text-Ecriture)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Navbar des onglets */}
            <div className="flex rounded-2xl border border-purple-200 p-1 mb-8 bg-white gap-1 overflow-x-auto">
              {[
                { id: 'humeur', label: 'Humeur' },
                { id: 'symptome', label: 'Symptôme physique' },
                ...(currentSelectedPhase === 'Hiver' ? [{ id: 'flux', label: 'Flux' }] : []),
                { id: 'resultat', label: 'Résultat' },
                { id: 'rectifier', label: 'Paramètre' },
              ].map((tab) => {
                const isRestricted = isFutureDate && tab.id !== 'rectifier';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={isRestricted}
                    onClick={() => {
                      if (!isRestricted) setSymptomTab(tab.id as any);
                    }}
                    title={isRestricted ? "Vous ne pouvez pas prévoir vos humeurs, \nsymptômes et flux à l'avance." : undefined}
                    className={`flex-1 py-3 px-4 text-sm font-semibold rounded-xl transition-all whitespace-nowrap text-center ${
                      isRestricted
                        ? 'text-gray-300 bg-gray-50 cursor select-none'
                        : symptomTab === tab.id
                        ? 'bg-[#C4B5FD] text-purple-950 shadow-sm font-bold cursor-pointer'
                        : 'text-gray-600 hover:bg-purple-50 cursor-pointer'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Contenu des onglets */}
            <div className="min-h-[300px] max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
              
              {/* ONGLET 1 : HUMEUR */}
              {symptomTab === 'humeur' && (
                <div className="space-y-6">
                  {/* Groupe Positif (Cadre Vert) */}
                  <div className="p-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50/20">
                    <div className="flex flex-wrap gap-2">
                      {/* Liste unique : POSITIVE_MOODS (aussi utilisée pour colorer les humeurs du Résultat) */}
                      {POSITIVE_MOODS.map((m) => {
                        const isSelected = tempSelectedMoods.includes(m);
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setTempSelectedMoods(prev => 
                                isSelected ? prev.filter(item => item !== m) : [...prev, m]
                              );
                              setIsMoodValidated(false);
                            }}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                              isSelected 
                                ? 'bg-SOREA-V1 text-white shadow-sm' 
                                : 'bg-white text-gray-700 border border-gray-200 hover:border-SOREA-V1'
                            }`}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Groupe Négatif / Intense (Cadre Rose/Rouge) */}
                  <div className="p-4 rounded-2xl border-2 border-rose-300 bg-rose-50/20">
                    <div className="flex flex-wrap gap-2">
                      {/* Liste unique : NEGATIVE_MOODS (aussi utilisée pour colorer les humeurs du Résultat) */}
                      {NEGATIVE_MOODS.map((m) => {
                        const isSelected = tempSelectedMoods.includes(m);
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setTempSelectedMoods(prev => 
                                isSelected ? prev.filter(item => item !== m) : [...prev, m]
                              );
                              setIsMoodValidated(false);
                            }}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                              isSelected 
                                ? 'bg-SOREA-V1 text-white shadow-sm' 
                                : 'bg-white text-gray-700 border border-gray-200 hover:border-SOREA-V1'
                            }`}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bloc des mots personnalisés ajoutés avec croix de suppression au survol */}
                  {customMoodsList.length > 0 && (
                    <div className="p-4 rounded-2xl border border-gray-300 bg-white">
                      <div className="flex flex-wrap gap-2">
                        {customMoodsList.map((cm) => {
                          const isSelected = tempSelectedMoods.includes(cm);
                          return (
                            <div key={cm} className="relative group/mood inline-flex items-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setTempSelectedMoods(prev =>
                                    isSelected ? prev.filter(item => item !== cm) : [...prev, cm]
                                  );
                                  setIsMoodValidated(false);
                                  setIsMoodValidated(false);
                                }}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer pr-5 ${
                                  isSelected 
                                    ? 'bg-SOREA-V1 text-white shadow-sm' 
                                    : 'bg-white text-gray-700 border border-gray-200 hover:border-SOREA-V1'
                                }`}
                              >
                                {cm}
                              </button>
                              {/* Bouton de suppression (croix) qui apparaît au survol du badge */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveCustomMood(cm);
                                }}
                                className="absolute right-1.5 w-4 h-4 rounded-full bg-gray-200 text-gray-600 hover:bg-[var(--color-SOREA-Red)] hover:text-white flex items-center justify-center text-[13px] font-bold opacity-0 group-hover/mood:opacity-100 transition-opacity cursor-pointer"
                                title="Supprimer cette humeur"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Autre : Champ de texte avec bouton Valider */}
                  <div className="p-4 rounded-2xl border border-gray-300 bg-white flex items-center gap-3">
                    <input
                      type="text"
                      placeholder="Autre..."
                      value={customMood}
                      onChange={(e) => {
                        setCustomMood(e.target.value);
                        setIsMoodValidated(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (!customMood.trim()) return; // rien d'écrit : pas de validation
                          handleAddCustomMood();
                          setIsMoodValidated(true);
                        }
                      }}
                      className="flex-1 text-sm outline-none text-gray-800 placeholder-gray-400 bg-transparent"
                    />
                    <button
                      type="button"
                      // « Ok » inactif tant que rien n'est écrit dans « Autre... »
                      disabled={isMoodValidated || !customMood.trim()}
                      onClick={() => {
                        handleAddCustomMood();
                        setIsMoodValidated(true);
                      }}
                      className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                        isMoodValidated || !customMood.trim() ? 'bg-[#C4B5FD] text-white shadow-sm cursor-default' : 'bg-SOREA-V1 text-white hover:bg-[#7535e6] cursor-pointer'
                      }`}
                    >
                      Ok
                    </button>
                  </div>

                  {/* Bouton Valider : reste collé en bas de la fenêtre même quand on fait défiler le contenu */}
                  <div className="sticky bottom-0 flex justify-center pt-4 pb-2 bg-white border-t border-purple-100">
                    <button
                      type="button"
                      disabled={isMoodValidated}
                      onClick={() => {
                        setSelectedMoods(tempSelectedMoods);
                        setIsMoodValidated(true);
                      }}
                      className={`px-8 py-2 text-white text-sm font-bold rounded-2xl shadow-lg transition-all ${
                        isMoodValidated ? 'bg-[#C4B5FD] cursor' : 'bg-SOREA-V1 hover:bg-[#7535e6] cursor-pointer'
                      }`}
                    >
                      Valider
                    </button>
                  </div>
                </div>
              )}

              {/* ONGLET 2 : SYMPTÔME PHYSIQUE */}
              {symptomTab === 'symptome' && (() => {
                const categoriesData = [
                  {
                    category: "Douleurs",
                    items: ["Crampes", "Maux de tête", "Migraines", "Seins douloureux", "Douleurs pelviennes", "Douleurs lombaires", "Douleurs articulaires", "Douleurs musculaires", "Tensions dans le bas-ventre"]
                  },
                  {
                    category: "Peau & Cheveux",
                    items: ["Acné", "Peau grasse", "Peau sèche", "Boutons", "Teint terne", "Peau lumineuse", "Cheveux gras", "Cheveux secs", "Chute de cheveux", "Points noirs"]
                  },
                  {
                    category: "Digestion et Appétit",
                    items: ["Ballonnements", "Gaz", "Nausées", "Brûlures d'estomac", "Perte d'appétit", "Appétit accru", "Fringales", "Envie de sucre", "Envie de salé"]
                  },
                  {
                    category: "Sécrétion & Intimité",
                    items: ["Pertes blanches", "Glaire cervicale", "abondante", "Glaire cervicale filante", "Sécheresse vaginale", "Saignements intermenstruels", "Spotting"]
                  },
                  {
                    category: "Selles & Transit",
                    items: ["Selles molles", "Selles dures", "Selles fréquentes", "Constipation", "Diarrhée", "Transit ralenti", "Transit accéléré"]
                  },
                  {
                    category: "Corps",
                    items: ["Rétention d'eau", "Jambes lourdes", "Gonflement abdominal", "Prise de poids temporaire", "Seins gonfiés", "Ventre dur"]
                  },
                  ...(situation === 'menopausee' || situation === 'perimenopause' ? [CATEGORIE_MENOPAUSE] : situation === 'enceinte' ? [CATEGORIE_GROSSESSE] : situation === 'postpartum' ? [CATEGORIE_POSTPARTUM, ...(allaitement === 'oui' ? [CATEGORIE_ALLAITEMENT] : [])] : [])
                ];

                const rows = [];
                for (let i = 0; i < categoriesData.length; i += 3) {
                  rows.push(categoriesData.slice(i, i + 3));
                }

                return (
                  <div className="space-y-4">
                    {rows.map((rowCats, rowIndex) => (
                      // Chaque menu s'ouvre sous son bouton, dans la même colonne : il a exactement sa largeur.
                      // items-start : les autres boutons de la ligne gardent leur hauteur.
                      <div key={rowIndex} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                        {rowCats.map((cat) => {
                          const isOpen = openCategory === cat.category;
                          return (
                            <div key={cat.category} className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => setOpenCategory(isOpen ? null : cat.category)}
                                className={`w-full p-4 text-center text-xs font-semibold transition-all cursor-pointer flex flex-col items-center justify-between min-h-[75px] bg-white ${
                                  isOpen
                                    ? 'border-2 border-b-0 border-SOREA-V1 rounded-t-2xl rounded-b-none bg-[#F4EBFF] text-SOREA-V1'
                                    : 'border border-gray-300 rounded-2xl text-gray-800 hover:border-SOREA-V1'
                                }`}
                              >
                                <span className="leading-tight">{cat.category}</span>
                                <svg
                                  className={`w-4 h-4 text-gray-500 mt-2 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  viewBox="0 0 24 24"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>

                              {/* Menu déroulant, de la largeur du bouton */}
                              {isOpen && (
                                <div className="w-full border-2 border-t-0 border-SOREA-V1 rounded-b-2xl bg-white max-h-[220px] overflow-y-auto custom-scrollbar shadow-sm animate-in fade-in duration-200">
                                  {cat.items.map((item, idx) => {
                                    const isSelected = tempSelectedPhysicalSymptoms.includes(item);
                                    return (
                                      <button
                                        key={item}
                                        type="button"
                                        onClick={() => {
                                          setTempSelectedPhysicalSymptoms(prev =>
                                            isSelected ? prev.filter(i => i !== item) : [...prev, item]
                                          );
                                          setIsPhysicalValidated(false);
                                        }}
                                        className={`w-full py-3 px-4 text-left text-xs font-medium transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                          idx !== cat.items.length - 1 ? 'border-b border-gray-200' : ''
                                        } ${
                                          isSelected
                                            ? 'bg-SOREA-V1 text-white font-semibold'
                                            : 'bg-white text-gray-800 hover:bg-purple-50'
                                        }`}
                                      >
                                        <span>{item}</span>
                                        {isSelected && <span className="text-white text-xs font-bold">✓</span>}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}

                    {/* Bloc des symptômes personnalisés ajoutés avec croix de suppression au survol */}
                    {customPhysicalsList.length > 0 && (
                      <div className="p-4 rounded-2xl border border-gray-300 bg-white">
                        <div className="flex flex-wrap gap-2">
                          {customPhysicalsList.map((cp) => {
                            const isSelected = tempSelectedPhysicalSymptoms.includes(cp);
                            return (
                              <div key={cp} className="relative group/physical inline-flex items-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTempSelectedPhysicalSymptoms(prev =>
                                      isSelected ? prev.filter(item => item !== cp) : [...prev, cp]
                                    );
                                    setIsPhysicalValidated(false);
                                  }}
                                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer pr-5 ${
                                    isSelected 
                                      ? 'bg-SOREA-V1 text-white shadow-sm' 
                                      : 'bg-white text-gray-700 border border-gray-200 hover:border-SOREA-V1'
                                  }`}
                                >
                                  {cp}
                                </button>
                                {/* Bouton de suppression (croix) qui apparaît au survol du badge */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveCustomPhysical(cp);
                                  }}
                                  className="absolute right-1.5 w-4 h-4 rounded-full bg-gray-200 text-gray-600 hover:bg-[var(--color-SOREA-Red)] hover:text-white flex items-center justify-center text-[13px] font-bold opacity-0 group-hover/physical:opacity-100 transition-opacity cursor-pointer"
                                  title="Supprimer ce symptôme"
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Autre : Champ de texte avec bouton Valider */}
                    <div className="p-4 rounded-2xl border border-gray-300 bg-white flex items-center gap-3">
                      <input
                        type="text"
                        placeholder="Autre..."
                        value={customPhysical}
                        onChange={(e) => {
                          setCustomPhysical(e.target.value);
                          setIsPhysicalValidated(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!customPhysical.trim()) return; // rien d'écrit : pas de validation
                            handleAddCustomPhysical();
                            setIsPhysicalValidated(true);
                          }
                        }}
                        className="flex-1 text-sm outline-none text-gray-800 placeholder-gray-400 bg-transparent"
                      />
                      <button
                        type="button"
                        // « Ok » inactif tant que rien n'est écrit dans « Autre... »
                        disabled={isPhysicalValidated || !customPhysical.trim()}
                        onClick={() => {
                          handleAddCustomPhysical();
                          setIsPhysicalValidated(true);
                        }}
                        className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                          isPhysicalValidated || !customPhysical.trim() ? 'bg-[#C4B5FD] text-white shadow-sm cursor-default' : 'bg-SOREA-V1 text-white hover:bg-[#7535e6] cursor-pointer'
                        }`}
                      >
                        Ok
                      </button>
                    </div>

                    {/* Bouton Valider : reste collé en bas de la fenêtre même quand on fait défiler le contenu */}
                    <div className="sticky bottom-0 flex justify-center pt-4 pb-2 bg-white border-t border-purple-100">
                      <button
                        type="button"
                        disabled={isPhysicalValidated}
                        onClick={() => {
                          setSelectedPhysicalSymptoms(tempSelectedPhysicalSymptoms);
                          setIsPhysicalValidated(true);
                        }}
                        className={`px-8 py-2 text-white text-sm font-bold rounded-2xl shadow-lg transition-all ${
                          isPhysicalValidated ? 'bg-[#C4B5FD] cursor' : 'bg-SOREA-V1 hover:bg-[#7535e6] cursor-pointer'
                        }`}
                      >
                        Valider
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* ONGLET 3 : PARAMÈTRE — GROSSESSE */}
              {symptomTab === 'rectifier' && situation === 'enceinte' && (
                <div className="flex flex-col gap-4">
                  <div className="p-4 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed">
                    {infosGrossesse(localDay(selectedDate)) ? (
                      <>
                        <p className="font-bold text-SOREA-V1 mb-1">
                          Semaine {infosGrossesse(localDay(selectedDate))!.semaines} (SA) · Trimestre {infosGrossesse(localDay(selectedDate))!.trimestre}
                        </p>
                        <p>Accouchement prévu vers {new Date(ajouterJours(ddrGrossesse, 280) + 'T00:00:00').toLocaleDateString("fr-FR", { month: 'long', year: 'numeric' })}</p>
                        <p>Plus que {infosGrossesse(localDay(selectedDate))!.joursRestants} jours à partir de ce jour.</p>
                      </>
                    ) : (
                      <p>Ce jour est en dehors de ta grossesse en cours.</p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(null);
                      setDdrForm(ddrGrossesse);
                      setDpaForm("");
                      setPregnancyError("");
                      setShowPregnancyModal(true);
                    }}
                    className="p-4 rounded-2xl border border-gray-300 bg-white hover:border-SOREA-V1 text-sm font-semibold text-gray-800 transition-all cursor-pointer shadow-sm text-center"
                  >
                    Modifier ma date de grossesse
                  </button>
                  <button
                    type="button"
                    onClick={changerDeSituation}
                    className="p-4 rounded-2xl border border-gray-300 bg-white hover:border-SOREA-V1 text-sm font-semibold text-gray-800 transition-all cursor-pointer shadow-sm text-center"
                  >
                    Ma grossesse est terminée !
                  </button>
                  </div>
                  {blocPrecisionsValider(localDay(selectedDate))}
                </div>
              )}

              {/* ONGLET 3 : PARAMÈTRE — POST-PARTUM */}
              {symptomTab === 'rectifier' && situation === 'postpartum' && (
                <div className="flex flex-col gap-4">
                  <div className="p-4 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed">
                    {infosPostpartum(localDay(selectedDate)) ? (
                      <>
                        <p className="font-bold text-SOREA-V1 mb-1">
                          Semaine {infosPostpartum(localDay(selectedDate))!.semaine} · jour {infosPostpartum(localDay(selectedDate))!.jours + 1} après l'accouchement
                        </p>
                        <p>Accouchement le {new Date(dateAccouchement + 'T00:00:00').toLocaleDateString("fr-FR", { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                      </>
                    ) : (
                      <p>Ce jour est avant ton accouchement.</p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(null);
                        setAccouchementForm(dateAccouchement);
                        setAllaitementForm(allaitement);
                        setPostpartumError("");
                        setShowPostpartumModal(true);
                      }}
                      className="p-4 rounded-2xl border border-gray-300 bg-white hover:border-SOREA-V1 text-sm font-semibold text-gray-800 transition-all cursor-pointer shadow-sm text-center"
                    >
                      Modifier mon post-partum
                    </button>
                    <button
                      type="button"
                      disabled={isFutureDate}
                      onClick={() => basculerActionRegles(jourSelection, 'revenues')}
                      className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                        isFutureDate
                          ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                          : actionChoisie(jourSelection, 'revenues')
                          ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                          : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                      }`}
                    >
                      Mes règles sont revenues
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAllaitementEnAttente(allaitementEnAttente ? null : allaitement === 'oui' ? 'non' : 'oui');
                      setStatutValider(null);
                    }}
                    className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                      allaitementEnAttente ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer' : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                    }`}
                  >
                    {allaitement === 'oui' ? "Je n'allaite plus" : "J'allaite"}
                  </button>
                  {blocPrecisionsValider(localDay(selectedDate))}
                </div>
              )}

              {/* ONGLET 3 : PARAMÈTRE — MÉNOPAUSE */}
              {symptomTab === 'rectifier' && situation === 'menopausee' && (
                <div className="flex flex-col gap-4">
                  <div className="p-4 rounded-2xl border border-[var(--color-SOREA-R1)] bg-white text-sm text-gray-800 leading-relaxed">
                    <p className="font-bold text-SOREA-V1 mb-1">Ménopause</p>
                    <p>Pas de cycle à rectifier : utilise les onglets Humeur et Symptôme physique pour noter chaque jour ce que tu ressens.</p>
                  </div>
                  <button
                    type="button"
                    onClick={changerDeSituation}
                    className="p-4 rounded-2xl border border-gray-300 bg-white hover:border-SOREA-V1 text-sm font-semibold text-gray-800 transition-all cursor-pointer shadow-sm text-center"
                  >
                    Ma situation a changé
                  </button>
                  {blocPrecisionsValider(localDay(selectedDate))}
                </div>
              )}

              {/* ONGLET 3 : À RECTIFIER ! */}
              {symptomTab === 'rectifier' && situation !== 'enceinte' && situation !== 'menopausee' && situation !== 'postpartum' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Début des règles : le jour sélectionné (aujourd'hui, ou un jour passé noté après coup) */}
                  <button
                    type="button"
                    disabled={!canDebuterRegles}
                    className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                      !canDebuterRegles
                        ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                        : actionChoisie(jourSelection, 'debut')
                        ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                        : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                    }`}
                    onClick={() => basculerActionRegles(jourSelection, 'debut')}
                  >
                    {jourSelection === localDay(new Date()) ? 'Mes règles ont commencé aujourd’hui' : 'Mes règles ont commencé ce jour-là'}
                  </button>
                  {/* Ancien « Je ne les ai pas » : à partir du 1er jour prévu des règles.
                      Infobulle « Règles prévues le jj/mm » au survol : posée sur un conteneur, car un bouton
                      désactivé ne reçoit pas le survol de la souris. Affichée SOUS le bouton : la zone défilante
                      de la fenêtre couperait tout ce qui dépasse au-dessus de la première ligne de boutons */}
                  <div className="relative group flex">
                  {prochainesRegles && (
                    <span
                      id="infobulle-regles-prevues"
                      role="tooltip"
                      className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 whitespace-nowrap rounded-lg bg-SOREA-V1 px-3 py-1.5 text-xs font-semibold text-white shadow-lg opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 z-10"
                    >
                      Règles prévues le {prochainesRegles.slice(8, 10)}/{prochainesRegles.slice(5, 7)}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-describedby={prochainesRegles ? "infobulle-regles-prevues" : undefined}
                    disabled={!canSignalerRetard}
                    onClick={() => {
                      if (retardApresCoup) setRetardEnAttente(retardEnAttente ? null : jourPrevuRegles);
                      else majParametreJour(jourSelection, { absent: !rectifierByDay[jourSelection]?.absent });
                      setStatutValider(null);
                    }}
                    className={`w-full p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                      !canSignalerRetard
                        ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                        : retardActif
                        ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                        : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                    }`}
                  >
                    Mes règles sont en retard
                  </button>
                  </div>
                  {/* Pendant les règles */}
                  <button
                    type="button"
                    disabled={!canUpdatePeriod}
                    onClick={() => basculerActionRegles(jourSelection, 'continuent')}
                    className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                      !canUpdatePeriod
                        ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                        : actionChoisie(jourSelection, 'continuent')
                        ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                        : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                    }`}
                  >
                    Mes règles continuent
                  </button>
                  {/* Ancien « Je ne les ai plus » : fin des règles de ce cycle, sauf le 1er jour */}
                  <button
                    type="button"
                    disabled={!canEndPeriod}
                    onClick={() => basculerActionRegles(jourSelection, 'finies')}
                    className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                      !canEndPeriod
                        ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                        : actionChoisie(jourSelection, 'finies')
                        ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                        : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                    }`}
                  >
                    Mes règles sont finies
                  </button>
                  {/* Plus de cycle (ménopause, grossesse...) : on repasse par « Vous êtes... » */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate(null);
                      setSurveyView('principal');
                      setShowSurveyModal(true);
                    }}
                    className="sm:col-span-2 p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer"
                  >
                    Je n’ai plus de cycle
                  </button>
                  {/* Retard signalé après coup : enregistré directement à la date prévue des règles */}
                  {retardApresCoup && (
                    <p className="sm:col-span-2 text-xs text-[var(--color-Gris1-SOREA)] text-center">
                      {retardEnAttente
                        ? retardActif
                          ? `Le retard sera enregistré au ${formatJourFr(jourPrevuRegles!)}, date prévue de tes règles, quand tu cliqueras sur « Valider ».`
                          : `Le retard du ${formatJourFr(jourPrevuRegles!)} sera retiré quand tu cliqueras sur « Valider ».`
                        : retardActif
                        ? `Retard enregistré depuis le ${formatJourFr(jourPrevuRegles!)}, date prévue de tes règles. Clique de nouveau puis sur « Valider » pour le retirer.`
                        : `Tes règles étaient prévues le ${formatJourFr(jourPrevuRegles!)} : le retard sera enregistré à cette date après « Valider ».`}
                    </p>
                  )}
                  {situation === 'projet' && (
                    <>
                      <button
                        type="button"
                        disabled={isFutureDate}
                        onClick={() =>
                          { majProjetJour(localDay(selectedDate), { test: !projetByDay[localDay(selectedDate)]?.test }); setStatutValider(null); }
                        }
                        className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                          isFutureDate
                            ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                            : projetByDay[localDay(selectedDate)]?.test
                            ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                            : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                        }`}
                      >
                        Test d'ovulation positif
                      </button>
                      <button
                        type="button"
                        disabled={isFutureDate}
                        onClick={() =>
                          { majProjetJour(localDay(selectedDate), { rapport: !projetByDay[localDay(selectedDate)]?.rapport }); setStatutValider(null); }
                        }
                        className={`p-4 rounded-2xl border text-sm font-semibold transition-all text-center shadow-sm ${
                          isFutureDate
                            ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-default select-none'
                            : projetByDay[localDay(selectedDate)]?.rapport
                            ? 'border-SOREA-V1 bg-purple-100 text-purple-950 cursor-pointer'
                            : 'border-gray-300 bg-white hover:border-SOREA-V1 text-gray-800 cursor-pointer'
                        }`}
                      >
                        Rapport
                      </button>
                    </>
                  )}
                  <div className="sm:col-span-2 flex flex-col gap-4">
                    {blocPrecisionsValider(jourSelection)}
                  </div>
                </div>
              )}

            {/* ONGLET 4 : FLUX */}
              {symptomTab === 'flux' && (
                <MenstrualFlux
                  isSnowflakeMode={isSnowflakeMode}
                  value={fluxValue}
                  onChange={setFluxValue}
                  customValue={fluxCustom}
                  onCustomChange={setFluxCustom}
                  onGlobalValidate={(fluxText, timeText) => {
                    setConfirmedFlux(fluxText);
                    setFluxTime(timeText);
                  }}
                />
              )}

              {/* ONGLET 5 : RÉSULTAT */}
              {symptomTab === 'resultat' && (() => {
                const categoriesData = [
                  {
                    category: "Douleurs",
                    items: ["Crampes", "Maux de tête", "Migraines", "Seins douloureux", "Douleurs pelviennes", "Douleurs lombaires", "Douleurs articulaires", "Douleurs musculaires", "Tensions dans le bas-ventre"]
                  },
                  {
                    category: "Changements de peau et cheveux",
                    items: ["Acné", "Peau grasse", "Peau sèche", "Boutons", "Teint terne", "Peau lumineuse", "Cheveux gras", "Cheveux secs", "Chute de cheveux", "Points noirs"]
                  },
                  {
                    category: "Digestion et Appétit",
                    items: ["Ballonnements", "Gaz", "Nausées", "Brûlures d'estomac", "Perte d'appétit", "Appétit accru", "Fringales", "Envie de sucre", "Envie de salé"]
                  },
                  {
                    category: "Sécrétion et Intimité",
                    items: ["Pertes blanches", "Glaire cervicale", "abondante", "Glaire cervicale filante", "Sécheresse vaginale", "Saignements intermenstruels", "Spotting"]
                  },
                  {
                    category: "Selles et Transit",
                    items: ["Selles molles", "Selles dures", "Selles fréquentes", "Constipation", "Diarrhée", "Transit ralenti", "Transit accéléré"]
                  },
                  {
                    category: "Corps",
                    items: ["Rétention d'eau", "Jambes lourdes", "Gonflement abdominal", "Prise de poids temporaire", "Seins gonfiés", "Ventre dur"]
                  },
                  ...(situation === 'menopausee' || situation === 'perimenopause' ? [CATEGORIE_MENOPAUSE] : situation === 'enceinte' ? [CATEGORIE_GROSSESSE] : situation === 'postpartum' ? [CATEGORIE_POSTPARTUM, ...(allaitement === 'oui' ? [CATEGORIE_ALLAITEMENT] : [])] : [])
                ];

                return (
                  <div className="space-y-6">
                    {/* Section des humeurs sélectionnées avec croix de suppression au survol */}
                    {selectedMoods.length > 0 && (
                      <div>
                        <h4 className="text-lg font-bold text-SOREA-V1 mb-3">Humeur</h4>
                        <div className="flex flex-wrap gap-2">
                          {selectedMoods.map((mood) => {
                            const isPositive = POSITIVE_MOODS.includes(mood);
                            const isNegative = NEGATIVE_MOODS.includes(mood);
                            
                            const borderClass = isPositive 
                              ? "border-emerald-400 bg-emerald-50/10 text-gray-800" 
                              : isNegative 
                              ? "border-rose-300 bg-rose-50/10 text-gray-800" 
                              : "border-gray-400 bg-white text-gray-800";

                            return (
                              <div key={mood} className="relative group/resultmood inline-flex items-center">
                                <span
                                  className={`px-4 py-2 rounded-full text-xs font-medium border ${borderClass} shadow-sm pr-6`}
                                >
                                  {mood}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMoods(prev => prev.filter(m => m !== mood));
                                    setTempSelectedMoods(prev => prev.filter(m => m !== mood));
                                    setIsMoodValidated(false);
                                  }}
                                  className="absolute right-1.5 w-4 h-4 rounded-full bg-gray-200 text-gray-600 hover:bg-[var(--color-SOREA-Red)] hover:text-white flex items-center justify-center text-[13px] font-bold opacity-0 group-hover/resultmood:opacity-100 transition-opacity cursor-pointer"
                                  title="Supprimer cette humeur"
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Section des symptômes physiques groupés par catégorie avec ":" */}
                    {selectedPhysicalSymptoms.length > 0 && (
                      <div className="space-y-4">
                        <h4 className="text-lg font-bold text-SOREA-V1">Symptômes physiques</h4>
                        
                        {categoriesData.map((cat) => {
                          const matchedItems = cat.items.filter(item => selectedPhysicalSymptoms.includes(item));
                          if (matchedItems.length === 0) return null;

                          return (
                            <div key={cat.category} className="flex flex-wrap items-center gap-3">
                              <span className="font-bold text-[var(--color-Gris1-SOREA)] text-sm">{cat.category} :</span>
                              <div className="flex flex-wrap gap-2">
                                {matchedItems.map((item) => (
                                  <div key={item} className="relative group/physitem inline-flex items-center">
                                    <span className="px-3 py-1.5 rounded-full text-xs font-medium border border-gray-300 bg-white text-gray-800 shadow-sm pr-6">
                                      {item}
                                    </span>
                                    <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPhysicalSymptoms(prev => prev.filter(i => i !== item));
                                    setTempSelectedPhysicalSymptoms(prev => prev.filter(i => i !== item));
                                    setIsPhysicalValidated(false);
                                  }}
                                  className="absolute right-1 w-3.5 h-3.5 rounded-full bg-gray-200 text-gray-600 hover:bg-[var(--color-SOREA-Red)] hover:text-white flex items-center justify-center text-[13px] font-bold opacity-0 group-hover/physitem:opacity-100 transition-opacity cursor-pointer"
                                >
                                  ×
                                </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}

                        {/* Affichage des éléments "Autre" personnalisés */}
                        {customPhysicalsList.filter(cp => selectedPhysicalSymptoms.includes(cp)).length > 0 && (
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-bold text-[var(--color-Gris1-SOREA)] text-sm">Autre :</span>
                            <div className="flex flex-wrap gap-2">
                              {customPhysicalsList
                                .filter(cp => selectedPhysicalSymptoms.includes(cp))
                                .map((cp) => (
                                  <div key={cp} className="relative group/customphys inline-flex items-center">
                                    <span className="px-3 py-1.5 rounded-full text-xs font-medium border border-gray-300 bg-white text-gray-800 shadow-sm pr-6">
                                      {cp}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedPhysicalSymptoms(prev => prev.filter(i => i !== cp));
                                        setTempSelectedPhysicalSymptoms(prev => prev.filter(i => i !== cp));
                                        setIsPhysicalValidated(false);
                                      }}
                                      className="absolute right-1 w-3.5 h-3.5 rounded-full bg-gray-200 text-gray-600 hover:bg-[var(--color-SOREA-Red)] hover:text-white flex items-center justify-center text-[13px] font-bold opacity-0 group-hover/customphys:opacity-100 transition-opacity cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {confirmedFlux && (
                      <div>
                        <h4 className="text-lg font-bold text-SOREA-V1 mb-3">Flux</h4>
                        <div className="flex flex-col gap-3">
                          <div className="flex items-center gap-6 text-sm">
                            <span className="font-bold text-[var(--color-Gris1-SOREA)]">Mon flux est</span>
                            <span className=" text-[var(--color-SOREA-R1)]">{confirmedFlux}</span>
                            <span className="font-bold text-[var(--color-Gris1-SOREA)]">à</span>
                            <span className="text-gray-800">{fluxTime}</span>
                          </div>
                          {fluxCustom.trim() && (
                            <div className="flex flex-wrap gap-2">
                              <span className="px-4 py-1.5 rounded-[0px] text-xs font-medium border border-[var(--color-SOREA-R1)] bg-white text-gray-800 shadow-sm">
                                {fluxCustom.trim()}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div>
                      {/* Grossesse, ménopause, post-partum : pas de période menstruelle, on parle de la journée */}
                      <h4 className="text-lg font-bold text-SOREA-V1 mb-3">
                        {situationSansCycle ? "Comment s’est passée ta journée ?" : "Comment s’est passée ta période menstruelle ?"}
                      </h4>
                      <div className="p-4 rounded-2xl border border-gray-300 bg-white">
                        <textarea
                          rows={3}
                          placeholder={
                            situationSansCycle
                              ? "Aujourd’hui, je me suis sentie..."
                              : "Ma période menstruelle s’est accompagnée de..."
                          }
                          value={resultatSummary}
                          onChange={(e) => setResultatSummary(e.target.value)}
                          className="w-full text-sm outline-none text-gray-800 placeholder-gray-400 bg-transparent resize-none"
                        />
                      </div>
                    </div>

                    {/* Désactivé tant que rien n'a changé par rapport à la synthèse déjà enregistrée pour ce jour */}
                    <button
                      onClick={async () => {
                        // Flux : celui validé dans l'onglet Flux (affiché dans Résultat), sinon aucun
                        const nouveauLog = syntheseAEnregistrer();

                        setSymptomLog(nouveauLog);
                        setErreurSynthese(false);
                        const ok = await saveSymptom(nouveauLog);
                        // Échec (connexion coupée, serveur indisponible…) : la fenêtre reste ouverte, avec ses choix,
                        // et un message propose de réessayer
                        if (!ok) {
                          setErreurSynthese(true);
                          return;
                        }
                        setSelectedDate(null);
                        setLogEnregistre(nouveauLog);
                        // Badge turquoise sur « Mon espace » puis sur « Suivi » de la barre latérale
                        signalerSyntheseEnregistree();
                        // Prévient la page /dashboard/suivi, qui relit les synthèses en base
                        window.dispatchEvent(new Event('sorea_summary_update'));
                      }}
                      disabled={isSavingSymptom || !syntheseModifiee()}
                      className={`w-full py-4 rounded-2xl font-bold shadow-lg transition-all text-base ${
                        isSavingSymptom || !syntheseModifiee()
                          ? 'bg-[#C4B5FD] text-white cursor-default'
                          : 'bg-SOREA-V1 text-white hover:bg-[#7535e6] cursor-pointer'
                      }`}
                    >
                      {isSavingSymptom ? 'Enregistrement...' : 'Enregistrer les symptômes'}
                    </button>
                    {erreurSynthese && (
                      <p role="alert" className="text-sm text-center text-[var(--color-SOREA-Red)] bg-red-50 rounded-2xl px-4 py-3">
                        Tes symptômes n&apos;ont pas pu être enregistrés. Vérifie ta connexion internet, puis réessaie : tes choix sont gardés.
                      </p>
                    )}
                  </div>
                );
              })()}

            </div>

          </div>
        </div>
      );
      })()}

      {showSettings && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 shadow-2xl w-full max-w-lg relative border-2 border-SOREA-V1">
            <button onClick={() => setShowSettings(false)} className="absolute top-4 right-4 p-2 text-gray-400 hover:text-[var(--text-Ecriture)] transition-colors cursor-pointer">
              <X className="w-6 h-6" />
            </button>
            
            <div className="space-y-8 my-2">
              {isActiveForm && (
                <div className="space-y-6 animate-in fade-in slide-in-from-top-4 duration-300">
                  {/* Titre et Input nombre de jours avec flèches */}
                  <div className="space-y-4">
                    <label className="block text-lg font-bold text-SOREA-V1 text-center font-boska">
                      Combien de jours durent vos règles ?
                    </label>
                    <div className="flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => { setPeriodLengthForm((v) => Math.max(1, Number(v) - 1)); setPeriodMode("exact"); }}
                        className="w-10 h-10 rounded-full border border-SOREA-V1 text-SOREA-V1 font-bold text-lg bg-white hover:bg-[#F4EBFF] transition-all cursor-pointer"
                        aria-label="Diminuer la durée des règles"
                      >
                        −
                      </button>
                      <div className="w-16 h-12 mx-3 border border-gray-400 rounded-lg bg-white text-[var(--text-Ecriture)] flex items-center justify-center font-bold text-base shadow-sm select-none pointer-events-none">
                        {periodLengthForm}
                      </div>
                      <button
                        type="button"
                        onClick={() => { setPeriodLengthForm((v) => Math.min(10, Number(v) + 1)); setPeriodMode("exact"); }}
                        className="w-10 h-10 rounded-full border border-SOREA-V1 text-SOREA-V1 font-bold text-lg bg-white hover:bg-[#F4EBFF] transition-all cursor-pointer"
                        aria-label="Augmenter la durée des règles"
                      >
                        +
                      </button>
                    </div>

                    {/* Boutons "Je ne sais pas" et "C'est variable" */}
                    <div className="flex items-center justify-center gap-4 pt-2">
                      <button
                        type="button"
                        onClick={() => { setPeriodLengthForm(5); setPeriodMode("unknown"); }}
                        className={`px-5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer shadow-sm ${
                          periodMode === "unknown"
                            ? "border-SOREA-V1 bg-[#F4EBFF] text-SOREA-V1"
                            : "border-[var(--color-SOREA-R1)] bg-white text-SOREA-V1 hover:bg-pink-50"
                        }`}
                      >
                        Je ne sais pas
                      </button>
                      <button
                        type="button"
                        onClick={() => { setPeriodLengthForm(5); setPeriodMode("variable"); }}
                        className={`px-5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer shadow-sm ${
                          periodMode === "variable"
                            ? "border-SOREA-V1 bg-[#F4EBFF] text-SOREA-V1"
                            : "border-[var(--color-SOREA-R1)] bg-white text-SOREA-V1 hover:bg-pink-50"
                        }`}
                      >
                        C’est variable
                      </button>
                    </div>
                    {periodMode === "unknown" && (
                      <p className="text-xs text-gray-500 text-center">
                        Pas de souci : on part sur 5 jours, la durée moyenne des règles.
                      </p>
                    )}
                    {periodMode === "variable" && (
                      <p className="text-xs text-gray-500 text-center">
                        Pas de souci : on part sur 5 jours en moyenne, tu pourras ajuster quand tu veux.
                      </p>
                    )}
                  </div>

                  {/* Début des dernières règles */}
                  <div className="space-y-2 pt-2">
                    <label className="block text-lg font-bold text-SOREA-V1 text-center font-boska">
                      Début des dernières règles
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="relative flex-1">
                        <input
                          type="date"
                          value={lastPeriodStartForm}
                          onChange={(e) => {
                            setLastPeriodStartForm(e.target.value);
                            setDebutPreRempli("");
                          }}
                          className="w-full px-4 py-3 border border-gray-300 rounded-2xl bg-white text-[var(--text-Ecriture)] focus:border-SOREA-V1 outline-none transition-all shadow-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLastPeriodStartForm("");
                          setCycleLengthForm(28);
                        }}
                        className={`shrink-0 px-4 py-3 rounded-2xl border text-xs font-semibold transition-all cursor-pointer shadow-sm ${
                          lastPeriodStartForm === ""
                            ? "border-SOREA-V1 bg-[#F4EBFF] text-SOREA-V1"
                            : "border-[var(--color-SOREA-R1)] bg-white text-SOREA-V1 hover:bg-pink-50"
                        }`}
                      >
                        Je ne sais pas
                      </button>
                    </div>
                    {lastPeriodStartForm === "" && (
                      <p className="text-xs text-gray-500 text-center">
                        Pas de souci : on part sur un cycle de 28 jours.
                      </p>
                    )}
                    {debutPreRempli && lastPeriodStartForm === debutPreRempli && (
                      <p className="text-xs text-gray-500 text-center">
                        Reprise de tes dernières règles enregistrées dans le calendrier. Modifie-la si elle n&apos;est pas juste.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <button
                onClick={saveSettings}
                className="w-full py-4 bg-white border-2 border-SOREA-V1 text-SOREA-V1 rounded-2xl font-bold shadow-md hover:bg-[#F4EBFF] transition-all text-base cursor-pointer"
              >
                Enregistrer
              </button>

              {/* Ligne du bas : Bouton Précédent à gauche et indicateur 2/3 à droite */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    setShowSurveyModal(true);
                  }}
                  className="text-xs font-semibold text-gray-500 hover:text-SOREA-V1 hover:underline transition-all cursor-pointer"
                >
                  ← Précédent
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale "Vous êtes..." s'ouvre à l'activation du suivi */}
      {showSurveyModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 shadow-2xl w-full max-w-lg relative border-2 border-SOREA-V1">
            <button 
              onClick={() => setShowSurveyModal(false)} 
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-[var(--text-Ecriture)] transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
            <h3 className="text-2xl font-bold mb-8 text-SOREA-V1 text-center font-boska">Vous êtes...</h3>
            
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8 ${surveyView === 'principal' ? '' : 'hidden'}`}>
              <button
                type="button"
                onClick={() => {
                  setSituation('reglee');
                  setShowSurveyModal(false);
                  // Dernières règles déjà connues (moins de 90 jours) : on les propose au lieu de « Je ne sais pas »
                  const ecart = derniereRegleConnue ? dayDiff(derniereRegleConnue, localDay(new Date())) : -1;
                  if (!lastPeriodStartForm && ecart >= 0 && ecart <= 90) {
                    setLastPeriodStartForm(derniereRegleConnue);
                    setDebutPreRempli(derniereRegleConnue);
                  } else {
                    setDebutPreRempli("");
                  }
                  setShowSettings(true); // Ouvre la modale des paramètres (2e image)
                }}
                className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
              >
                Réglée
              </button>
              <button
                type="button"
                onClick={() => choisirSituation('enceinte')}
                className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
              >
                Enceinte
              </button>
              <button
                type="button"
                onClick={() => choisirSituation('menopausee')}
                className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
              >
                Ménopausée
              </button>
              <button
                type="button"
                onClick={() => setSurveyView('autres')}
                className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
              >
                Autres
              </button>
            </div>

            {/* Seconde vue : s'affiche après un clic sur « Autres » (boutons pas encore fonctionnels) */}
            {surveyView === 'autres' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
                <button
                  type="button"
                  onClick={() => {
                    setSituation('projet');
                    setShowSurveyModal(false);
                    setShowSettings(true); // même parcours que « Réglée » : on renseigne le début des dernières règles
                  }}
                  className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
                >
                  En projet de grossesse
                </button>
                <button
                  type="button"
                  onClick={() => choisirSituation('postpartum')}
                  className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
                >
                  post-partum / Allaitante
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSituation('perimenopause');
                    setShowSurveyModal(false);
                    setShowSettings(true); // même parcours que « Réglée » : on renseigne le début des dernières règles
                  }}
                  className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
                >
                  Périménopausée
                </button>
                <button
                  type="button"
                  onClick={() => setSurveyView('principal')}
                  className="p-5 rounded-xl border-2 border-SOREA-V1 bg-white text-[var(--text-Ecriture)] font-semibold text-base hover:bg-[#F4EBFF] transition-all cursor-pointer text-center shadow-sm"
                >
                  Autres
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Modale GROSSESSE : date des dernières règles ou date prévue d'accouchement */}
      {showPregnancyModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 shadow-2xl w-full max-w-lg relative border-2 border-SOREA-V1">
            <h3 className="text-2xl font-bold mb-2 text-SOREA-V1 text-center font-boska">Ma grossesse</h3>
            <p className="text-sm text-gray-600 text-center mb-6">
              Renseigne l'une des deux dates pour suivre ta semaine de grossesse et ton trimestre.
            </p>

            <div className="flex flex-col gap-4 mb-4">
              <label className="flex flex-col gap-1.5 text-sm font-bold text-gray-900">
                Date de mes dernières règles
                <input
                  type="date"
                  value={ddrForm}
                  max={localDay(new Date())}
                  onChange={(e) => { setDdrForm(e.target.value); setDdrPreRemplie(""); if (e.target.value) setDpaForm(""); }}
                  className="w-full bg-white border border-purple-200 rounded-xl px-4 py-3 text-gray-800 font-normal focus:outline-none focus:ring-2 focus:ring-SOREA-V1"
                />
                {ddrPreRemplie && ddrForm === ddrPreRemplie && (
                  <span className="text-xs font-normal text-[var(--color-Gris1-SOREA)]">
                    Reprise de tes dernières règles enregistrées dans le calendrier. Modifie-la si elle n&apos;est pas juste.
                  </span>
                )}
              </label>
              <p className="text-xs text-gray-400 text-center">ou</p>
              <label className="flex flex-col gap-1.5 text-sm font-bold text-gray-900">
                Mois prévu d'accouchement
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  placeholder="mm/aaaa"
                  value={dpaForm}
                  onChange={(e) => {
                    const chiffres = e.target.value.replace(/\D/g, "").slice(0, 6);
                    const formate = chiffres.length > 2 ? `${chiffres.slice(0, 2)}/${chiffres.slice(2)}` : chiffres;
                    setDpaForm(formate);
                    if (formate) setDdrForm("");
                  }}
                  className="w-full bg-white border border-purple-200 rounded-xl px-4 py-3 text-gray-800 font-normal focus:outline-none focus:ring-2 focus:ring-SOREA-V1"
                />
              </label>
            </div>

            {pregnancyError && <p className="text-sm font-semibold text-[var(--color-SOREA-Red)] mb-4">{pregnancyError}</p>}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  // La situation ne change qu'au clic sur « Valider » : annuler laisse tout en l'état
                  setShowPregnancyModal(false);
                }}
                className="px-5 py-2 rounded-xl text-gray-600 hover:bg-gray-200 font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={validerGrossesse}
                className="bg-SOREA-V1 text-white px-6 py-2 rounded-xl font-bold shadow-md hover:bg-[#7535e6] transition-colors cursor-pointer"
              >
                Valider
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale POST-PARTUM : date d'accouchement + allaitement */}
      {showPostpartumModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 shadow-2xl w-full max-w-lg relative border-2 border-SOREA-V1">
            <h3 className="text-2xl font-bold mb-2 text-SOREA-V1 text-center font-boska">Mon post-partum</h3>
            <p className="text-sm text-gray-600 text-center mb-6">
              Renseigne la date de ton accouchement pour suivre tes semaines et le retour de tes règles.
            </p>

            <div className="flex flex-col gap-4 mb-4">
              <label className="flex flex-col gap-1.5 text-sm font-bold text-gray-900">
                Date de mon accouchement
                <input
                  type="date"
                  value={accouchementForm}
                  max={localDay(new Date())}
                  onChange={(e) => setAccouchementForm(e.target.value)}
                  className="w-full bg-white border border-purple-200 rounded-xl px-4 py-3 text-gray-800 font-normal focus:outline-none focus:ring-2 focus:ring-SOREA-V1"
                />
              </label>
              <div className="flex flex-col gap-1.5 text-sm font-bold text-gray-900">
                J'allaite
                <div className="grid grid-cols-2 gap-3">
                  {(['oui', 'non'] as const).map((choix) => (
                    <button
                      key={choix}
                      type="button"
                      onClick={() => setAllaitementForm(choix)}
                      className={`p-3 rounded-xl border-2 font-semibold transition-all cursor-pointer ${
                        allaitementForm === choix
                          ? 'border-SOREA-V1 bg-[#F4EBFF] text-[#5B3ABC]'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-SOREA-V1'
                      }`}
                    >
                      {choix === 'oui' ? 'Oui' : 'Non'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {postpartumError && <p className="text-sm font-semibold text-[var(--color-SOREA-Red)] mb-4">{postpartumError}</p>}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowPostpartumModal(false);
                  if (!dateAccouchement) setSituation('autres');
                }}
                className="px-5 py-2 rounded-xl text-gray-600 hover:bg-gray-200 font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={validerPostpartum}
                className="bg-SOREA-V1 text-white px-6 py-2 rounded-xl font-bold shadow-md hover:bg-[#7535e6] transition-colors cursor-pointer"
              >
                Valider
              </button>
            </div>
          </div>
        </div>
      )}

      {/*NOUVEAU : Modale d'aide détaillée pour le Calendrier Menstruel */}
      {showCalendarHelpModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white p-8 rounded-xl shadow-2xl w-full max-w-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            <button 
              onClick={() => setShowCalendarHelpModal(false)} 
              className="absolute top-0 right-0 p-2 text-gray-400 hover:text-[var(--text-Ecriture)] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5 " />
            </button>

            <div className="space-y-4">
              {/* Consigne principale sur fond bg-gray-800 et texte blanc */}
              <div className="bg-gray-800 text-white p-4 rounded-[5px] text-sm leading-relaxed shadow-md">
                <p>→ Au-dessus de ton calendrier menstruel, clique sur une ou plusieurs phases pour filtrer l'affichage du calendrier et repérer tes périodes en un coup d'œil.</p>
                
                <p className="mt-2">→ Indique ton cycle menstruel dans les paramètres et tes symptômes directement dans les dates du calendrier.</p>
              </div>

              {/* Grille explicative des 4 phases */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-0 pt-2 relative">

                {/*Ligne horizontale centrale (limitée proprement entre les cartes) */}
  <div className="absolute left-2 right-2 top-[235px] h-[2px] bg-SOREA-V1 -translate-y-1/2 pointer-events-none hidden md:block z-10"></div>
  
  {/*Ligne verticale centrale (limitée proprement du haut en bas) */}
  <div className="absolute top-4 bottom-2 left-1/2 w-[2px] bg-SOREA-V1 -translate-x-1/2 pointer-events-none hidden md:block z-10"></div>
                
                {/* Phase Printemps / Folliculaire */}
                <div className=" p-4 rounded-2xl flex flex-col items-center">
                  <div className="w-8 h-8 mb-2">
                    <img src={phaseIcons["Printemps"]} alt="Printemps" className="w-full h-full object-contain" />
                  </div>
                  <h4 className="font-bold text-SOREA-V1 text-base mb-1 text-center">Phase Folliculaire <br /> <span className="block font-bold text-sm">(Le Printemps du cycle)</span></h4>
                  <p className="text-xs text-gray-700 leading-relaxed mt-2">
                    Le corps se prépare à libérer un ovule et l'utérus commence à fabriquer une nouvelle muqueuse irriguée par le sang. Durant cette période l'énergie remonte doucement, favorisant un sentiment de dynamisme.
                  </p>
                </div>

                {/* Phase Été / Ovulatoire */}
                <div className=" p-4 rounded-2xl flex flex-col items-center">
                  <div className="w-8 h-8 mb-2">
                    <img src={phaseIcons["Été"]} alt="Été" className="w-full h-full object-contain" />
                  </div>
                  <h4 className="font-bold text-SOREA-V1 text-base mb-1 text-center">Phase Ovulatoire <br /> <span className="block font-bold text-sm">(L'Été du cycle)</span></h4>
                  <p className="text-xs text-gray-700 leading-relaxed mt-2">
                    C'est le moment où l'ovaire libère l'ovule pour la fécondation. Cette phase correspond généralement à un pic d'énergie maximale, facilitant la communication, le rayonnement et l'assurance.
                  </p>
                </div>

                {/* Phase Automne / Prémenstruelle */}
                <div className=" p-4 rounded-2xl flex flex-col items-center">
                  <div className="w-8 h-8 mb-2">
                    <img src={phaseIcons["Automne"]} alt="Automne" className="w-full h-full object-contain" />
                  </div>
                  <h4 className="font-bold text-SOREA-V1 text-base mb-1 text-center">Phase Lutéale <br /> <span className="block font-bold text-sm">(L'Automne du cycle)</span></h4>
                  <p className="text-xs text-gray-700 leading-relaxed mt-2">
                    L'ovule libéré n'a pas été fécondé. Les niveaux d'énergie commencent à baisser, incitant naturellement à se tourner vers soi. Les premiers signes du syndrome prémenstruel (SPM) peuvent faire leur apparition chez certaines personnes.
                  </p>
                </div>

                {/* Phase Hiver / Menstruelle (avec gestion dynamique de l'icône flocon selon le mode) */}
                <div className="p-4 rounded-2xl flex flex-col items-center ">
                  <div className="w-8 h-8 mb-2">
                    <img 
                      src={isSnowflakeMode ? "/image_icone/Flocon.svg" : phaseIcons["Hiver"]} 
                      alt="Hiver" 
                      className="w-full h-full object-contain" 
                    />
                  </div>
                  <h4 className="font-bold text-SOREA-V1 text-base mb-1 text-center">Phase Menstruelle <br /> <span className="block font-bold text-sm">(L'Hiver du cycle)</span></h4>
                  <p className="text-xs text-gray-700 leading-relaxed mt-2">
                    Cette période correspond au début des règles et au "nettoyage" de l'utérus. Le corps exprime un besoin accru de repos, de douceur et d'un rythme plus lent pour se régénérer pleinement.
                  </p>
                </div>

              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}