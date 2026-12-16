"use client";

import { useState, useEffect } from "react";
import { PorteConsentementSante } from "@/components/MesDonnees";
import { Download, Stethoscope } from "lucide-react";
import { lireModeDiscret } from "@/lib/modeDiscret";
import { humeurActuelle } from "@/lib/humeurs";
import { phasePourJour } from "@/lib/phasesCalendrier";
import VisionneuseDocuments, { type DocumentA4 } from "@/components/VisionneuseDocuments";
import AideDocumentsSuivi, { type DestinataireDocument } from "@/components/AideDocumentsSuivi";
import {
  localDay,
  addDays,
  dayDiff,
  entryPeriodLength,
  estCycleReel,
  dureeCycleHabituelle,
  CYCLE_MIN,
  CYCLE_MAX,
  type PeriodEntry,
} from "@/lib/cycleCalc";

// Une synthèse quotidienne = ce que l'utilisatrice a enregistré pour un jour (table SymptomLog)
type JourSynthese = {
  id: number;
  day: string; // "AAAA-MM-JJ"
  flow: string | null;
  mood: string | null;
  physicalSymptoms: string | null;
  note: string | null; // « Comment s'est passé ta période ? »
  updatedAt: string;
};

// Un cycle = du 1er jour des règles à la veille des règles suivantes
type Cycle = {
  key: string;
  start: string;
  end: string | null; // null = cycle en cours
  enCours: boolean;
  avantSuivi: boolean; // synthèses enregistrées avant les premières règles connues
  dureeCycle: number | null; // en jours, seulement pour un cycle terminé
  dureeRegles: number | null;
  reglesEstimees: boolean; // fin des règles non renseignée : durée moyenne du profil
  jours: JourSynthese[];
  titre?: string; // groupes hors cycle (grossesse, ménopause, post-partum) : titre et détail imposés
  detail?: string;
};

// Situation choisie dans le calendrier (modale « Vous êtes... »), enregistrée en base dans le profil menstruel
type SituationSuivi = { type: string; ddr: string; accouchement: string; allaitement: boolean };
const SITUATION_PAR_DEFAUT: SituationSuivi = { type: "reglee", ddr: "", accouchement: "", allaitement: false };
type ProfilSituation = {
  situation?: string | null;
  pregnancyStartDate?: string | null;
  deliveryDate?: string | null;
  breastfeeding?: boolean;
};
const lireSituation = (p: ProfilSituation | null | undefined): SituationSuivi =>
  p
    ? {
        type: p.situation || "reglee",
        ddr: p.pregnancyStartDate ? String(p.pregnancyStartDate).slice(0, 10) : "",
        accouchement: p.deliveryDate ? String(p.deliveryDate).slice(0, 10) : "",
        allaitement: !!p.breastfeeding,
      }
    : SITUATION_PAR_DEFAUT;
// Situations où il n'y a pas de cycle menstruel à regrouper
const SITUATIONS_SANS_CYCLE = ["enceinte", "menopausee", "postpartum"];
// Titre de la page et des PDF, cohérent avec l'en-tête du calendrier
const titreSuivi = (type: string) =>
  type === "enceinte" ? "Suivi de grossesse" : type === "menopausee" ? "Suivi ménopause" : type === "postpartum" ? "Suivi post-partum" : "Suivi Menstruel";

// ── Petits utilitaires de dates ("AAAA-MM-JJ") ────────────────────────────────
const enDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const formatJour = (day: string) => {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
};
const formatJourCourt = (day: string) => {
  const [, m, d] = day.split("-");
  return `${d}/${m}`;
};
const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
const formatJourLong = (day: string) =>
  majuscule(enDate(day).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }));
const debutMois = (day: string) => `${day.slice(0, 7)}-01`;
const finMois = (day: string) => {
  const [y, m] = day.split("-").map(Number);
  return localDay(new Date(y, m, 0));
};
const decalerMois = (day: string, n: number) => {
  const [y, m] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1 + n, 1));
};

// ── Utilitaires de contenu ───────────────────────────────────────────────────
const listeValeurs = (valeur: string | null) =>
  valeur ? valeur.split(",").map((v) => v.trim()).filter(Boolean) : [];

// Échappe le texte saisi par l'utilisatrice avant de l'écrire dans le document PDF
const esc = (valeur: unknown) =>
  String(valeur ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );

// Nombre de jours où chaque valeur (symptôme, humeur, flux) apparaît, du plus fréquent au moins fréquent
const compter = (jours: JourSynthese[], champ: "mood" | "physicalSymptoms" | "flow") => {
  const totaux = new Map<string, number>();
  jours.forEach((j) => {
    // Humeurs : anciens noms (« Vitalité »…) comptés avec leur nouvelle forme
    const valeurs = listeValeurs(j[champ]).map((v) => (champ === "mood" ? humeurActuelle(v) : v));
    new Set(valeurs).forEach((v) => totaux.set(v, (totaux.get(v) ?? 0) + 1));
  });
  return [...totaux.entries()].sort((a, b) => b[1] - a[1]);
};

const moyenne = (valeurs: number[]) =>
  valeurs.length ? Math.round((valeurs.reduce((s, v) => s + v, 0) / valeurs.length) * 10) / 10 : null;

const AVERTISSEMENT =
  "Ces informations sont fournies à titre purement indicatif. Pour obtenir un diagnostic ou un avis médical, consultez un professionnel.";

// Données de santé : sans accord explicite, la demande de consentement remplace les synthèses
export default function SuiviPage() {
  return (
    <PorteConsentementSante>
      <SuiviContenu />
    </PorteConsentementSante>
  );
}

// Cartes de téléchargement vers lesquelles l'aide « Le montrer à qui ? » peut mener
type CarteDocument = "rapport" | "cycle" | "periode";

// Contour turquoise (var(--color-SOREA-B1)) qui clignote autour d'une carte ciblée par l'aide
const STYLE_CONTOUR_AIDE = `
@keyframes contour-aide-cible {
  0%, 100% { box-shadow: 0 0 0 3px rgba(0, 206, 201, 1); }
  50% { box-shadow: 0 0 0 3px rgba(0, 206, 201, 0.15); }
}
.contour-aide-cible { animation: contour-aide-cible 1.2s ease-in-out infinite; }
`;

function SuiviContenu() {
  const [jours, setJours] = useState<JourSynthese[]>([]);
  const [nomComplet, setNomComplet] = useState("");
  const [chargement, setChargement] = useState(true);
  const [activeTab, setActiveTab] = useState<"Liste" | "Par date">("Liste");
  const [profile, setProfile] = useState<{ isActive?: boolean; cycleLength: number; periodLength: number; lastPeriodStartDate: string | null } | null>(null);
  const [history, setHistory] = useState<PeriodEntry[]>([]);
  const [modeDiscret, setModeDiscret] = useState(false); // mode discret (flocon), lu en base avec le profil
  const [sortOrder, setSortOrder] = useState<"Plus récents" | "Plus anciens">("Plus récents");
  const [cyclesOuverts, setCyclesOuverts] = useState<string[]>([]);
  const [nbCyclesRapport, setNbCyclesRapport] = useState<3 | 6 | 12>(3);
  const [situation, setSituation] = useState<SituationSuivi>(SITUATION_PAR_DEFAUT);
  const [joursRetard, setJoursRetard] = useState<string[]>([]); // « Mes règles sont en retard » validés dans le calendrier
  const modeSansCycle = SITUATIONS_SANS_CYCLE.includes(situation.type);

  const aujourdhui = localDay(new Date());
  const [periodeDu, setPeriodeDu] = useState(debutMois(aujourdhui));
  const [periodeAu, setPeriodeAu] = useState(finMois(aujourdhui));
  // Visionneuse des documents (id du document affiché, null = fermée)
  const [docAffiche, setDocAffiche] = useState<string | null>(null);
  // Aide « Le montrer à qui ? » et cartes à mettre en évidence après un clic sur un destinataire
  const [aideOuverte, setAideOuverte] = useState(false);
  const [cartesCiblees, setCartesCiblees] = useState<CarteDocument[]>([]);

  // Destinataire choisi dans l'aide → onglet à afficher et cartes de téléchargement à entourer
  const allerVersDocuments = (destinataire: DestinataireDocument) => {
    const choix: Record<DestinataireDocument, { onglet: "Liste" | "Par date"; cartes: CarteDocument[] }> = {
      toi: { onglet: "Liste", cartes: ["cycle"] },
      generaliste: { onglet: "Par date", cartes: ["rapport", "periode"] },
      gynecologue: { onglet: "Liste", cartes: ["rapport", "cycle"] },
    };
    setAideOuverte(false);
    setActiveTab(choix[destinataire].onglet);
    setCartesCiblees(choix[destinataire].cartes);
  };

  // Lien venu d'ailleurs (ex. message du calendrier « télécharger ta synthèse ») : /dashboard/suivi?pour=gynecologue
  // ouvre le bon onglet et met en évidence les documents à montrer, une fois les synthèses chargées
  useEffect(() => {
    if (chargement) return;
    const params = new URLSearchParams(window.location.search);
    const pour = params.get("pour");
    if (pour !== "toi" && pour !== "generaliste" && pour !== "gynecologue") return;
    allerVersDocuments(pour);
    params.delete("pour");
    const reste = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (reste ? `?${reste}` : "") + window.location.hash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chargement]);

  // Carte(s) ciblée(s) : la page défile jusqu'à la première, le contour clignote
  // jusqu'au prochain clic sur la page (ou au bout de 8 secondes)
  useEffect(() => {
    if (cartesCiblees.length === 0) return;
    const defilement = requestAnimationFrame(() =>
      document.getElementById(`carte-document-${cartesCiblees[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
    );
    const effacer = () => setCartesCiblees([]);
    const minuteur = window.setTimeout(effacer, 8000);
    // Écouté au tour suivant, pour ne pas compter le clic qui vient de choisir le destinataire
    const ecoute = window.setTimeout(() => document.addEventListener("pointerdown", effacer, { once: true }), 0);
    return () => {
      cancelAnimationFrame(defilement);
      window.clearTimeout(minuteur);
      window.clearTimeout(ecoute);
      document.removeEventListener("pointerdown", effacer);
    };
  }, [cartesCiblees]);
  const contourCible = (carte: CarteDocument) => (cartesCiblees.includes(carte) ? " contour-aide-cible" : "");

  // Profil menstruel (durées, historique des règles, situation) et retards signalés, lus en base.
  // Relus au retour sur l'onglet : la situation ou un retard a pu changer dans le calendrier.
  useEffect(() => {
    let actif = true;
    const chargerProfil = () => {
      fetch("/api/menstrual-profile")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!actif || !data) return;
          setProfile(data.profile);
          setHistory(data.history ?? []);
          setSituation(lireSituation(data.profile));
          setModeDiscret(lireModeDiscret(data.profile?.discreetMode));
        })
        .catch((e) => console.error(e));
      fetch("/api/cycle-days")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!actif || !data) return;
          setJoursRetard(
            (data.days ?? []).filter((d: { late: boolean }) => d.late).map((d: { day: string }) => d.day)
          );
        })
        .catch((e) => console.error(e));
    };
    chargerProfil();
    window.addEventListener("focus", chargerProfil);
    return () => {
      actif = false;
      window.removeEventListener("focus", chargerProfil);
    };
  }, []);

  // Synthèses quotidiennes : lues en base, propres au compte connecté
  useEffect(() => {
    let actif = true;
    const chargerSyntheses = () => {
      fetch("/api/symptoms/history")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!actif || !data) return;
          setJours(data.logs ?? []);
          if (data.user) {
            setNomComplet(`${data.user.firstName ?? ""} ${String(data.user.lastName ?? "").toUpperCase()}`.trim());
          }
        })
        .catch((e) => console.error(e))
        .finally(() => {
          if (actif) setChargement(false);
        });
    };

    chargerSyntheses();
    // Le bouton « Enregistrer les symptômes » du calendrier prévient la page après l'enregistrement
    window.addEventListener("sorea_summary_update", chargerSyntheses);
    return () => {
      actif = false;
      window.removeEventListener("sorea_summary_update", chargerSyntheses);
    };
  }, []);

  // Phase d'un jour : exactement celle du calendrier (même calcul partagé, src/lib/phasesCalendrier.ts : retard de
  // règles signalé, périménopause, situation). null : aucune phase (pas de profil, aucune date de règles, pas de cycle).
  // nomsMedicaux : documents PDF (lus par un médecin) → toujours les vrais noms des phases, même en mode discret
  const phaseDuJour = (day: string, nomsMedicaux = false): { name: string; icon: string } | null => {
    if (!profile) return null;
    const phase = phasePourJour(day, {
      situation: situation.type,
      isActive: !!profile.isActive,
      cycleLength: profile.cycleLength || 28,
      periodLength: profile.periodLength || 5,
      lastPeriodStartDate: profile.lastPeriodStartDate,
      history,
      joursRetard,
      aujourdhui,
    });
    if (!phase) return null;
    const isDiscret = modeDiscret && !nomsMedicaux;
    if (phase === "Hiver") {
      return isDiscret
        ? { name: "Hiver", icon: "/image_icone/Flocon.svg" }
        : { name: "Phase Menstruelle", icon: "/image_Design-SOREA/Hiver.svg" };
    }
    if (phase === "Printemps") {
      return isDiscret
        ? { name: "Printemps", icon: "/image_icone/Printemps.svg" }
        : { name: "Phase Folliculaire", icon: "/image_icone/Printemps.svg" };
    }
    if (phase === "Été") {
      return isDiscret
        ? { name: "Été", icon: "/image_icone/Ete.svg" }
        : { name: "Phase Ovulatoire", icon: "/image_icone/Ete.svg" };
    }
    return isDiscret
      ? { name: "Automne", icon: "/image_icone/Automne.svg" }
      : { name: "Phase Lutéale", icon: "/image_icone/Automne.svg" };
  };

  // ── Regroupement des synthèses par cycle ──────────────────────────────────
  // Débuts de règles enregistrés, du plus ancien au plus récent (doublons retirés)
  const debutsRegles = (): PeriodEntry[] => {
    const debuts: PeriodEntry[] = [];
    [...history]
      .filter((h) => h.startDate)
      .map((h) => ({ startDate: String(h.startDate).slice(0, 10), endDate: h.endDate ? String(h.endDate).slice(0, 10) : null }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .forEach((h) => {
        if (debuts[debuts.length - 1]?.startDate !== h.startDate) debuts.push(h);
      });
    return debuts;
  };

  const construireCycles = (): Cycle[] => {
    const debuts = debutsRegles();
    if (debuts.length === 0 && profile?.lastPeriodStartDate) {
      debuts.push({ startDate: String(profile.lastPeriodStartDate).slice(0, 10), endDate: null });
    }

    const cycles: Cycle[] = [];
    const vide = { enCours: false, dureeCycle: null, dureeRegles: null, reglesEstimees: false };

    // Aucune date de règles connue : toutes les synthèses dans un seul groupe
    if (debuts.length === 0) {
      if (jours.length > 0) {
        cycles.push({ ...vide, key: "sans-cycle", start: jours[0].day, end: jours[jours.length - 1].day, avantSuivi: true, jours: [...jours] });
      }
      return cycles;
    }

    const avant = jours.filter((j) => j.day < debuts[0].startDate);
    if (avant.length > 0) {
      cycles.push({ ...vide, key: "avant", start: avant[0].day, end: addDays(debuts[0].startDate, -1), avantSuivi: true, jours: avant });
    }

    debuts.forEach((entree, i) => {
      const suivant = debuts[i + 1];
      const end = suivant ? addDays(suivant.startDate, -1) : null;
      cycles.push({
        key: entree.startDate,
        start: entree.startDate,
        end,
        enCours: !suivant,
        avantSuivi: false,
        dureeCycle: suivant ? dayDiff(entree.startDate, suivant.startDate) : null,
        dureeRegles: entryPeriodLength(entree, profile?.periodLength || 5),
        reglesEstimees: !entree.endDate,
        jours: jours.filter((j) => j.day >= entree.startDate && (end === null || j.day <= end)),
      });
    });
    return cycles;
  };

  // ── Grossesse, ménopause, post-partum : regroupement sans cycle ──────────────
  const groupe = (key: string, start: string, end: string, liste: JourSynthese[], titre: string, detail: string, avantSuivi = false): Cycle => ({
    key, start, end, enCours: false, avantSuivi, dureeCycle: null, dureeRegles: null, reglesEstimees: false,
    jours: liste, titre, detail,
  });

  const nbJoursTexte = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

  // Un groupe par mois calendaire
  const groupesParMois = (liste: JourSynthese[]): Cycle[] => {
    const parMois = new Map<string, JourSynthese[]>();
    liste.forEach((j) => parMois.set(j.day.slice(0, 7), [...(parMois.get(j.day.slice(0, 7)) ?? []), j]));
    return [...parMois.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([mois, joursDuMois]) => {
        const debut = `${mois}-01`;
        return groupe(
          `mois-${mois}`,
          debut,
          finMois(debut),
          joursDuMois,
          majuscule(enDate(debut).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })),
          `Du ${formatJour(debut)} au ${formatJour(finMois(debut))}`
        );
      });
  };

  // Grossesse, ménopause, post-partum : l'historique d'avant reste rangé par cycle (comme le font les applis de suivi :
  // les anciens cycles ne disparaissent pas quand la situation change). Cycles terminés entre deux débuts de règles
  // enregistrés, avant « limite » (début de la nouvelle situation) ; le dernier va jusqu'à la veille de « limite »
  // s'il a une durée de cycle réelle. reste : les synthèses à ranger selon la nouvelle situation.
  const cyclesAvant = (limite: string | null): { groupes: Cycle[]; reste: JourSynthese[] } => {
    const debuts = debutsRegles().filter((d) => !limite || d.startDate < limite);
    if (debuts.length === 0) return { groupes: [], reste: jours };
    const bornes = debuts.map((d) => d.startDate);
    const finDernier = limite && estCycleReel(dayDiff(bornes[bornes.length - 1], limite)) ? limite : null;
    if (finDernier) bornes.push(finDernier);
    const groupes: Cycle[] = [];
    const avant = jours.filter((j) => j.day < bornes[0]);
    if (avant.length > 0) {
      groupes.push({
        key: "avant", start: avant[0].day, end: addDays(bornes[0], -1), enCours: false, avantSuivi: true,
        dureeCycle: null, dureeRegles: null, reglesEstimees: false, jours: avant,
      });
    }
    for (let i = 0; i + 1 < bornes.length; i++) {
      const start = bornes[i];
      const end = addDays(bornes[i + 1], -1);
      groupes.push({
        key: start, start, end, enCours: false, avantSuivi: false,
        dureeCycle: dayDiff(start, bornes[i + 1]),
        dureeRegles: entryPeriodLength(debuts[i], profile?.periodLength || 5),
        reglesEstimees: !debuts[i].endDate,
        jours: jours.filter((j) => j.day >= start && j.day <= end),
      });
    }
    const finCycles = bornes[bornes.length - 1];
    return { groupes, reste: jours.filter((j) => j.day >= finCycles) };
  };

  const construireGroupesSansCycle = (): Cycle[] => {
    // Enceinte : un groupe par trimestre (à partir du 1er jour des dernières règles, la DDR)
    if (situation.type === "enceinte" && situation.ddr) {
      const ddr = situation.ddr;
      // Avant la grossesse : les cycles enregistrés, sinon un seul groupe
      const groupes: Cycle[] = cyclesAvant(ddr).groupes.filter((g) => g.end! < ddr);
      const dejaRanges = groupes.length ? groupes[groupes.length - 1].end! : null;
      const avant = jours.filter((j) => j.day < ddr && (!dejaRanges || j.day > dejaRanges));
      if (avant.length > 0) {
        groupes.push(groupe("avant-grossesse", avant[0].day, addDays(ddr, -1), avant, "Avant la grossesse", `Jusqu’au ${formatJour(addDays(ddr, -1))}`, true));
      }
      [
        { numero: 1, debut: 0, fin: 97 },
        { numero: 2, debut: 98, fin: 195 },
        { numero: 3, debut: 196, fin: 294 },
      ].forEach(({ numero, debut, fin }) => {
        const start = addDays(ddr, debut);
        const end = addDays(ddr, fin);
        if (start > aujourdhui) return;
        groupes.push(
          groupe(
            `trimestre-${numero}`,
            start,
            end,
            jours.filter((j) => j.day >= start && j.day <= end),
            `${numero}${numero === 1 ? "er" : "e"} trimestre`,
            `Du ${formatJour(start)} au ${formatJour(end)} · ${Math.floor(debut / 7)} à ${Math.floor(fin / 7)} SA`
          )
        );
      });
      return [...groupes, ...groupesParMois(jours.filter((j) => j.day > addDays(ddr, 294)))];
    }

    // Post-partum : avant l'accouchement à part, puis un groupe par mois
    if (situation.type === "postpartum" && situation.accouchement) {
      const acc = situation.accouchement;
      // Cycles d'avant la grossesse, puis le reste jusqu'à l'accouchement en un groupe
      const cycles = cyclesAvant(acc).groupes.filter((g) => g.end! < acc);
      const dejaRanges = cycles.length ? cycles[cycles.length - 1].end! : null;
      const avant = jours.filter((j) => j.day < acc && (!dejaRanges || j.day > dejaRanges));
      return [
        ...cycles,
        ...(avant.length > 0
          ? [groupe("avant-accouchement", avant[0].day, addDays(acc, -1), avant, "Avant l’accouchement", `Jusqu’au ${formatJour(addDays(acc, -1))}`, true)]
          : []),
        ...groupesParMois(jours.filter((j) => j.day >= acc)),
      ];
    }

    // Ménopause (ou date manquante) : les cycles terminés enregistrés, puis un groupe par mois
    const { groupes, reste } = cyclesAvant(null);
    return [...groupes, ...groupesParMois(reste)];
  };

  const cycles = modeSansCycle ? construireGroupesSansCycle() : construireCycles();

  // Nom affiché de l'onglet « Liste », selon le regroupement qu'il montre :
  // par cycle (réglée), par trimestre (enceinte avec date des dernières règles), sinon par mois
  // (anciens cycles gardés après un changement de situation + trimestres ou mois : « Par période »)
  const nomOngletListe = !modeSansCycle
    ? "Par cycle"
    : cycles.some((c) => !c.titre && !c.avantSuivi)
      ? "Par période"
      : situation.type === "enceinte" && situation.ddr
        ? "Par trimestre"
        : "Par mois";

  // Cycle d'un jour (jamais un trimestre ni un mois : ces groupes ont un titre)
  const cycleDuJour = (day: string) =>
    cycles.find((c) => !c.avantSuivi && !c.titre && day >= c.start && (c.end === null || day <= c.end));

  const jourDuCycle = (day: string) => {
    const cycle = cycleDuJour(day);
    return cycle ? dayDiff(cycle.start, day) + 1 : null;
  };

  // Repère affiché sous la date d'une synthèse : jour du cycle, semaine de grossesse, semaines après l'accouchement
  const repereJour = (day: string): string | null => {
    if (situation.type === "enceinte" && situation.ddr) {
      const ecart = dayDiff(situation.ddr, day);
      if (ecart > 294) return null;
      if (ecart >= 0) {
        const trimestre = ecart < 98 ? 1 : ecart < 196 ? 2 : 3;
        return `${Math.floor(ecart / 7)} SA · ${trimestre}${trimestre === 1 ? "er" : "e"} trimestre`;
      }
    }
    if (situation.type === "postpartum" && situation.accouchement) {
      const ecart = dayDiff(situation.accouchement, day);
      const semaines = Math.floor(ecart / 7);
      if (ecart >= 0) return semaines === 0 ? "Semaine de l’accouchement" : `${semaines} semaine${semaines > 1 ? "s" : ""} après l’accouchement`;
    }
    const numero = jourDuCycle(day);
    return numero !== null ? `Jour ${numero} du cycle` : null;
  };

  const titreCycle = (cycle: Cycle) => {
    if (cycle.titre) return cycle.titre;
    if (cycle.key === "sans-cycle") return "Mes synthèses";
    if (cycle.avantSuivi) return "Avant le suivi des règles";
    if (cycle.enCours) return "Cycle en cours";
    return `Cycle du ${formatJourCourt(cycle.start)} au ${formatJour(cycle.end!)}`;
  };

  // Retard signalé pour la fin de ce cycle : règles prévues ce jour-là et pas venues.
  // Durée : jusqu'au début réel des règles suivantes (cycle terminé) ou jusqu'à aujourd'hui (cycle en cours).
  const retardDuCycle = (cycle: Cycle): { prevu: string; jours: number } | null => {
    if (cycle.avantSuivi || cycle.titre) return null;
    const prevu = joursRetard
      .filter((d) => d > cycle.start && (cycle.enCours ? d <= aujourdhui : d <= cycle.end!))
      .sort()[0];
    if (!prevu) return null;
    return { prevu, jours: dayDiff(prevu, cycle.enCours ? aujourdhui : cycle.end!) + 1 };
  };
  const texteRetard = (r: { prevu: string; jours: number }, enCours: boolean) =>
    `Règles en retard : prévues le ${formatJour(r.prevu)}, ${enCours ? "toujours pas arrivées après" : "arrivées avec"} ${r.jours} jour${r.jours > 1 ? "s" : ""} de retard`;

  const detailCycle = (cycle: Cycle) => {
    if (cycle.detail) return cycle.detail;
    if (cycle.avantSuivi) return `Du ${formatJour(cycle.start)} au ${formatJour(cycle.end!)}`;
    const regles = cycle.dureeRegles
      ? ` · règles ${cycle.dureeRegles} jour${cycle.dureeRegles > 1 ? "s" : ""}${cycle.reglesEstimees ? " (estimé)" : ""}`
      : "";
    if (cycle.enCours) {
      const jourActuel = dayDiff(cycle.start, aujourdhui) + 1;
      const finPrevue = addDays(cycle.start, (profile?.cycleLength || 28) - 1);
      return `Depuis le ${formatJour(cycle.start)} · jour ${jourActuel} · fin prévue vers le ${formatJourCourt(finPrevue)}${regles}`;
    }
    return `${cycle.dureeCycle} jours${regles}`;
  };

  // Jauge du cycle en cours (null pour les autres cycles et hors suivi des règles)
  const jaugeCycle = (cycle: Cycle) => {
    if (!cycle.enCours || cycle.avantSuivi || cycle.detail || modeSansCycle) return null;
    const duree = profile?.cycleLength || 28;
    const jour = dayDiff(cycle.start, aujourdhui) + 1;
    return {
      jour,
      duree,
      fin: addDays(cycle.start, duree - 1),
      pourcentage: Math.min(100, Math.max(0, (jour / duree) * 100)),
      depasse: jour > duree,
      regles: cycle.dureeRegles
        ? `Règles : ${cycle.dureeRegles} jour${cycle.dureeRegles > 1 ? "s" : ""}${cycle.reglesEstimees ? " (estimé)" : ""}`
        : null,
    };
  };

  // Ordre d'affichage : le libellé dit ce qui est affiché en premier
  const trierJours = (liste: JourSynthese[]) =>
    [...liste].sort((a, b) => (sortOrder === "Plus récents" ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)));
  const cyclesAffiches = sortOrder === "Plus récents" ? [...cycles].reverse() : cycles;

  const basculerCycle = (key: string) =>
    setCyclesOuverts((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  // ── Documents PDF (A4) ─────────────────────────────────────────────────────
  // Affichés d'abord dans la visionneuse (VisionneuseDocuments), téléchargés en PDF ou imprimés depuis elle.
  // Le nom du fichier (titre du document) ne contient jamais le nom de l'utilisatrice.
  // Mise en page commune : en-tête centré, bandeau d'identité, chiffres clés, titres de partie centrés (var(--color-SOREA-V1)).
  const construireDocument = (
    id: string,
    theme: string,
    nomFichier: string,
    titreDoc: string,
    contexte: string,
    corps: string
  ): DocumentA4 => {
    const maintenant = new Date();
    const genere = `Généré le ${maintenant.toLocaleDateString("fr-FR")} à ${maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
    const html = `
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <title>${esc(nomFichier)}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm 0; }
          html, body { margin: 0; padding: 0; background: var(--color-Blanc-Violet); }
        </style>
        <style id="styles-feuille">
          /* Toutes les règles commencent par .feuille : la visionneuse peut recopier la feuille dans la page pour
             fabriquer le PDF (texte, pas image) sans rien changer au reste de la page */
          @font-face { font-family: "Satoshi"; font-weight: 400; font-style: normal; src: url("/fonts/Satoshi_Complete/Fonts/WEB/fonts/Satoshi-Regular.ttf") format("truetype"); }
          @font-face { font-family: "Satoshi"; font-weight: 400; font-style: italic; src: url("/fonts/Satoshi_Complete/Fonts/WEB/fonts/Satoshi-Italic.ttf") format("truetype"); }
          @font-face { font-family: "Satoshi"; font-weight: 700; font-style: normal; src: url("/fonts/Satoshi_Complete/Fonts/WEB/fonts/Satoshi-Bold.ttf") format("truetype"); }
          @font-face { font-family: "Boska"; font-weight: 700; font-style: normal; src: url("/fonts/Boska_Complete/Fonts/WEB/fonts/Boska-Bold.ttf") format("truetype"); }
          .feuille, .feuille * { box-sizing: border-box; }
          /* Feuille A4 : 210 mm de large (794 px à l'écran), marges de 16 mm sur les côtés.
             Polices de SOREA : Satoshi pour le texte, Boska pour les titres */
          .feuille { width: 794px; margin: 0 auto; padding: 14mm 16mm 12mm; background: var(--color-Blanc-Violet); font-family: "Satoshi", Arial, sans-serif; font-weight: 400; color: var(--text-Ecriture); font-size: 11.5px; line-height: 1.45; text-align: left; }
          .feuille b, .feuille th, .feuille h4 { font-weight: 700; }
          .feuille p { margin: 0; }
          @media print { .feuille { width: auto; padding: 0 16mm; } }

          .feuille .entete { text-align: center; padding-bottom: 10px; border-bottom: 2px solid #E3D5FF; }
          .feuille .logo { font-size: 26px; font-weight: bold; color: var(--color-SOREA-V1); letter-spacing: 2px; }
          .feuille .titre-doc { font-size: 16px; font-weight: bold; color: var(--color-SOREA-V1); margin-top: 2px; }
          .feuille .identite { display: flex; justify-content: space-between; gap: 12px; background: #FAF8FC; border-radius: 0 0 10px 10px; padding: 7px 12px; font-size: 10.5px; color: var(--color-Gris1-SOREA); margin-bottom: 16px; }
          .feuille .identite b { color: var(--text-Ecriture); }

          .feuille .tuiles { display: flex; gap: 10px; }
          .feuille .tuile { flex: 1; background: #FAF8FC; border: 1px solid #E2DBEF; border-radius: 12px; padding: 10px 6px; text-align: center; }
          .feuille .tuile b { display: block; font-size: 19px; color: var(--color-SOREA-V1); line-height: 1.2; }
          .feuille .tuile b.petit { font-size: 14px; padding: 3px 0; }
          .feuille .tuile span { display: block; font-size: 10px; color: var(--color-Gris1-SOREA); margin-top: 2px; }
          .feuille .tuile small { display: block; font-size: 9.5px; color: var(--color-Gris2-SOREA); }
          .feuille .ligne-info { text-align: center; font-size: 10.5px; color: var(--color-Gris1-SOREA); margin-top: 8px; }
          .feuille .alerte { background: #FCEFF7; color: #B03A8A; border-radius: 10px; padding: 7px 12px; text-align: center; font-size: 11px; margin-top: 10px; }
          .feuille .vide { color: var(--color-Gris2-SOREA); font-style: italic; text-align: center; }

          .feuille .section { background: #F4EBFF; border-radius: 8px; padding: 7px; text-align: center; color: var(--color-SOREA-V1); font-weight: bold; font-size: 13px; margin: 20px 0 10px; }

          /* Historique : pastilles reliées par un trait, 4 par ligne au plus */
          .feuille .historique { display: flex; flex-wrap: wrap; row-gap: 14px; }
          .feuille .etape { position: relative; text-align: center; padding: 0 4px; }
          .feuille .etape:before { content: ""; position: absolute; left: 0; right: 0; top: 11px; height: 2px; background: #E3D5FF; }
          .feuille .etape.premiere:before { left: 50%; }
          .feuille .etape.derniere:before { right: 50%; }
          .feuille .pastille { position: relative; display: inline-block; border: 1px solid #CDB6FF; background: #F4EBFF; color: #5B2DB0; border-radius: 99px; padding: 3px 10px; font-weight: bold; font-size: 10.5px; }
          .feuille .pastille.active { background: var(--color-SOREA-V1); border-color: var(--color-SOREA-V1); color: var(--color-Blanc-Violet); }
          .feuille .etape .info { margin-top: 5px; font-size: 10.5px; color: var(--text-Ecriture); }
          .feuille .etape .info div { color: var(--color-Gris1-SOREA); }
          .feuille .etape .info .retard { color: var(--color-SOREA-R1); font-weight: bold; }

          /* Frise des phases (seule jauge des documents) */
          .feuille .frise { position: relative; display: flex; height: 16px; border-radius: 99px; overflow: hidden; }
          .feuille .frise div { height: 16px; }
          .feuille .legende-frise { display: flex; font-size: 9.5px; color: var(--color-Gris1-SOREA); margin-top: 4px; text-align: center; }
          .feuille .repere { position: absolute; top: -4px; width: 3px; height: 24px; background: #5B2DB0; border-radius: 2px; }
          .feuille .cadre-frise { position: relative; padding-top: 4px; }

          /* Ce qui revient le plus souvent : trois colonnes d'étiquettes */
          .feuille .colonnes { display: flex; gap: 10px; }
          .feuille .colonne { flex: 1; border: 1px solid #EEE6FA; border-radius: 12px; padding: 9px 8px; text-align: center; }
          .feuille .colonne h4 { margin: 0 0 7px; font-size: 11px; color: var(--color-SOREA-V1); }
          .feuille .puce { display: inline-block; border-radius: 99px; padding: 2px 9px; margin: 2px; font-size: 10.5px; }
          .feuille .puce b { font-weight: bold; }

          .feuille .type-symptome { background: #EFE8FF; color: #5B2DB0; }
          .feuille .type-humeur { background: #FCE3F1; color: #8A2D6B; }
          .feuille .type-flux { background: #FFE3E3; color: #9A2B2B; }
          .feuille .tag { display: inline-block; border-radius: 99px; padding: 1px 8px; font-size: 10px; }

          .feuille table { width: 100%; border-collapse: collapse; }
          .feuille th { background: #FAF8FC; color: var(--color-SOREA-V1); text-align: left; font-size: 10.5px; padding: 6px; border: 1px solid #E2DBEF; }
          .feuille td { font-size: 10.5px; padding: 6px; border: 1px solid #EEE6FA; vertical-align: top; }
          .feuille tr { page-break-inside: avoid; break-inside: avoid; }
          .feuille .c { text-align: center; }
          .feuille .sous { display: block; color: var(--color-Gris1-SOREA); font-size: 9.5px; }
          .feuille .ressenti { font-style: italic; color: #4A4458; white-space: pre-line; }

          .feuille .pied { text-align: center; font-size: 9.5px; color: var(--color-Gris1-SOREA); font-style: italic; border-top: 1px solid #EEE6FA; padding-top: 8px; margin-top: 22px; }
          .feuille .logo, .feuille .titre-doc, .feuille .section { font-family: "Boska", Georgia, serif; font-weight: 700; }
          /* PDF : jsPDF place le texte un peu trop bas dans les étiquettes arrondies → recentré (copie du PDF seulement) */
          .feuille.pour-pdf .pastille { padding: 1px 10px 5px; }
          .feuille.pour-pdf .tag { padding: 0 8px 2px; }
          .feuille.pour-pdf .puce { padding: 0 9px 4px; }
        </style>
      </head>
      <body>
        <div class="feuille">
          <div class="entete">
            <div class="logo">SOREA</div>
            <div class="titre-doc">${esc(titreDoc)}</div>
          </div>
          <div class="identite">
            <span>${nomComplet ? `<b>${esc(nomComplet)}</b>` : ""}</span>
            <span>${esc(contexte)}</span>
            <span>${esc(genere)}</span>
          </div>
          ${corps}
          <div class="pied">${esc(AVERTISSEMENT)}</div>
        </div>
      </body>
      </html>
    `;
    return { id, theme, nomFichier, html };
  };

  // ── Briques communes des documents ─────────────────────────────────────────
  type Tuile = { valeur: string; label: string; detail?: string; petit?: boolean };
  const blocTuiles = (tuiles: Tuile[]) =>
    `<div class="tuiles">${tuiles
      .map(
        (t) => `<div class="tuile">
          <b${t.petit ? ' class="petit"' : ""}>${esc(t.valeur)}</b>
          <span>${esc(t.label)}</span>
          ${t.detail ? `<small>${esc(t.detail)}</small>` : ""}
        </div>`
      )
      .join("")}</div>`;

  const section = (titre: string) => `<div class="section">${esc(titre)}</div>`;

  // Historique en pastilles reliées (cycles ou mois), 4 par ligne au plus
  const blocHistorique = (etapes: { pastille: string; active?: boolean; lignes: string[] }[]) => {
    const parLigne = Math.min(4, Math.max(1, etapes.length));
    return `<div class="historique">${etapes
      .map((e, i) => {
        const classes = [
          "etape",
          i % parLigne === 0 ? "premiere" : "",
          i % parLigne === parLigne - 1 || i === etapes.length - 1 ? "derniere" : "",
        ].join(" ");
        return `<div class="${classes}" style="width: ${100 / parLigne}%;">
          <span class="pastille${e.active ? " active" : ""}">${esc(e.pastille)}</span>
          <div class="info">${e.lignes.join("")}</div>
        </div>`;
      })
      .join("")}</div>`;
  };

  // « — » : aucune phase connue ce jour-là. Documents : toujours les noms médicaux (jamais les saisons du mode discret)
  const nomPhaseCourt = (day: string) => phaseDuJour(day, true)?.name.replace("Phase ", "") ?? "—";

  // Couleur d'une phase dans la frise (mêmes couleurs que les saisons du calendrier)
  const couleurPhase = (nom: string) =>
    nom === "—" ? "#E5E7EB" : /Menstruelle/.test(nom) ? "#F4A3CF" : /Folliculaire/.test(nom) ? "#B9E3C6" : /Ovulatoire/.test(nom) ? "#FFD98A" : "#F2C9A0";

  // Frise des phases d'un cycle (seule jauge des documents) + repère du jour actuel pour le cycle en cours
  const blocFrise = (cycle: Cycle) => {
    const duree = cycle.enCours
      ? Math.max(profile?.cycleLength || 28, dayDiff(cycle.start, aujourdhui) + 1)
      : cycle.dureeCycle ?? 0;
    if (duree <= 0) return "";
    const segments: { nom: string; jours: number }[] = [];
    for (let i = 0; i < duree; i++) {
      const nom = nomPhaseCourt(addDays(cycle.start, i));
      const dernier = segments[segments.length - 1];
      if (dernier && dernier.nom === nom) dernier.jours++;
      else segments.push({ nom, jours: 1 });
    }
    const repere = cycle.enCours
      ? `<div class="repere" style="left: calc(${((dayDiff(cycle.start, aujourdhui) + 0.5) / duree) * 100}% - 1px);"></div>`
      : "";
    return `
      <div class="cadre-frise">
        <div class="frise">${segments
          .map((s) => `<div style="width: ${(s.jours / duree) * 100}%; background: ${couleurPhase(s.nom)};"></div>`)
          .join("")}</div>
        ${repere}
      </div>
      <div class="legende-frise">${segments
        .map(
          (s) =>
            `<div style="width: ${(s.jours / duree) * 100}%;">${s.jours / duree >= 0.08 ? `${esc(s.nom)}<br>${s.jours} j` : ""}</div>`
        )
        .join("")}</div>
      ${cycle.enCours ? `<div class="ligne-info">Le trait violet marque aujourd’hui (jour ${dayDiff(cycle.start, aujourdhui) + 1}).</div>` : ""}
    `;
  };

  // Ce qui revient le plus souvent : étiquettes « valeur · n j » (symptômes, humeur, flux)
  const blocFrequences = (liste: JourSynthese[]) => {
    const colonne = (titre: string, classe: string, valeurs: [string, number][]) =>
      `<div class="colonne">
        <h4>${titre}</h4>
        ${
          valeurs.length
            ? valeurs
                .slice(0, 12)
                .map(([v, n]) => `<span class="puce ${classe}">${esc(v)} <b>· ${n} j</b></span>`)
                .join("")
            : `<div class="vide">Rien de renseigné</div>`
        }
      </div>`;
    return `<div class="colonnes">
      ${colonne("Symptômes physiques", "type-symptome", compter(liste, "physicalSymptoms"))}
      ${colonne("Humeur", "type-humeur", compter(liste, "mood"))}
      ${colonne("Flux", "type-flux", compter(liste, "flow"))}
    </div>`;
  };

  // Rapport médecin : un tableau qui réunit symptômes, humeurs et flux (nombre de jours, phase où ils reviennent)
  const tableauElements = (liste: JourSynthese[], avecPhase: boolean) => {
    const lignes = (
      [
        ["physicalSymptoms", "Symptôme", "type-symptome"],
        ["mood", "Humeur", "type-humeur"],
        ["flow", "Flux", "type-flux"],
      ] as const
    )
      .flatMap(([champ, type, classe]) => compter(liste, champ).map(([valeur, n]) => ({ valeur, n, type, classe, champ })))
      .sort((a, b) => b.n - a.n);
    if (lignes.length === 0) return `<p class="vide">Aucun symptôme, humeur ni flux renseigné.</p>`;
    const phasesPrincipales = (champ: "mood" | "physicalSymptoms" | "flow", valeur: string) => {
      const totaux = new Map<string, number>();
      liste
        .filter((j) => listeValeurs(j[champ]).includes(valeur))
        .forEach((j) => {
          const nom = nomPhaseCourt(j.day);
          totaux.set(nom, (totaux.get(nom) ?? 0) + 1);
        });
      const max = Math.max(...totaux.values());
      return [...totaux.entries()].filter(([, n]) => n === max).map(([nom]) => nom).join(", ");
    };
    return `<table>
      <thead><tr>
        <th>Élément</th><th>Type</th><th class="c">Jours</th>${avecPhase ? "<th>Phase où il revient le plus</th>" : ""}
      </tr></thead>
      <tbody>${lignes
        .map(
          (l) => `<tr>
            <td>${esc(l.valeur)}</td>
            <td><span class="tag ${l.classe}">${l.type}</span></td>
            <td class="c">${l.n}</td>
            ${avecPhase ? `<td>${esc(phasesPrincipales(l.champ, l.valeur))}</td>` : ""}
          </tr>`
        )
        .join("")}</tbody>
    </table>`;
  };

  // Tableau jour par jour (synthèses de cycle et de période)
  const tableauJours = (liste: JourSynthese[]) => {
    if (liste.length === 0) return `<p class="vide">Aucune synthèse enregistrée sur cette période.</p>`;
    const lignes = [...liste]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((j) => {
        const numero = jourDuCycle(j.day);
        const reperes = modeSansCycle
          ? `<td>${esc(repereJour(j.day) ?? "–")}</td>`
          : `<td>${esc(phaseDuJour(j.day, true)?.name ?? "–")}</td>`;
        return `<tr>
          <td>${formatJour(j.day)}${!modeSansCycle && numero !== null ? `<span class="sous">Jour ${numero}</span>` : ""}</td>
          ${reperes}
          <td>${esc(j.flow || "–")}</td>
          <td>${esc(j.mood ? listeValeurs(j.mood).map(humeurActuelle).join(", ") : "–")}</td>
          <td>${esc(j.physicalSymptoms || "–")}</td>
          <td class="ressenti">${esc(j.note || "–")}</td>
        </tr>`;
      })
      .join("");
    return `<table>
      <thead><tr>
        <th style="width: 72px;">Date</th><th style="width: 84px;">${modeSansCycle ? "Repère" : "Phase"}</th>
        <th>Flux</th><th>Humeur</th><th>Symptômes physiques</th><th>Ressenti</th>
      </tr></thead>
      <tbody>${lignes}</tbody>
    </table>`;
  };

  const rappelRessentis = (liste: JourSynthese[]) =>
    liste.some((j) => j.note)
      ? `<div class="alerte">Ce document contient des ressentis personnels : relis-les avant de le partager.</div>`
      : "";

  const texteRegles = (c: Cycle) =>
    c.dureeRegles ? `${c.dureeRegles} j${c.reglesEstimees ? " (estimé)" : ""}` : "–";

  // ── Synthèse d'un cycle (ou d'un groupe hors cycle : trimestre, mois…) ──────
  const docCycle = (cycle: Cycle): DocumentA4 => {
    const jauge = jaugeCycle(cycle);
    const groupeLibre = !!cycle.titre || cycle.avantSuivi;
    const retard = retardDuCycle(cycle);

    let tuiles: Tuile[];
    if (jauge) {
      tuiles = [
        { valeur: `Jour ${jauge.jour}`, label: `sur ~${jauge.duree} jours` },
        { valeur: texteRegles(cycle), label: "Durée des règles" },
        { valeur: `~${formatJourCourt(jauge.fin)}`, label: "Fin prévue" },
        { valeur: String(cycle.jours.length), label: "Jours renseignés" },
      ];
    } else if (groupeLibre || !cycle.end) {
      tuiles = [
        { valeur: formatJour(cycle.start), label: "Début", petit: true },
        { valeur: cycle.end ? formatJour(cycle.end) : "–", label: "Fin", petit: true },
        { valeur: cycle.end ? `${dayDiff(cycle.start, cycle.end) + 1} j` : "–", label: "Durée" },
        { valeur: String(cycle.jours.length), label: "Jours renseignés" },
      ];
    } else {
      tuiles = [
        { valeur: `${cycle.dureeCycle} j`, label: "Durée du cycle" },
        { valeur: texteRegles(cycle), label: "Durée des règles" },
        { valeur: `${formatJourCourt(cycle.start)} → ${formatJourCourt(cycle.end)}`, label: "Dates", petit: true },
        { valeur: String(cycle.jours.length), label: "Jours renseignés" },
      ];
    }

    const avecFrise = !modeSansCycle && !groupeLibre;
    // Ancien cycle gardé après un changement de situation (grossesse, ménopause…) : reste une synthèse de cycle
    const estCycle = !groupeLibre;
    const corps = `
      ${blocTuiles(tuiles)}
      ${groupeLibre || !jauge ? `<div class="ligne-info">${esc(detailCycle(cycle))}</div>` : ""}
      ${retard ? `<div class="alerte">${esc(texteRetard(retard, cycle.enCours))}</div>` : ""}
      ${avecFrise ? `${section(cycle.enCours ? "Où en est le cycle" : "Les phases du cycle")}${blocFrise(cycle)}` : ""}
      ${section("Ce qui revient le plus souvent")}
      ${blocFrequences(cycle.jours)}
      ${section("Jour par jour")}
      ${tableauJours(cycle.jours)}
      ${rappelRessentis(cycle.jours)}
    `;
    const contexte = cycle.enCours ? `Cycle en cours, depuis le ${formatJour(cycle.start)}` : titreCycle(cycle);
    return construireDocument(
      `cycle-${cycle.key}`,
      `Synthèse : ${titreCycle(cycle)}`,
      estCycle ? `SOREA_Synthese_cycle_${cycle.start}` : `SOREA_Synthese_${cycle.start}`,
      estCycle ? "Synthèse de cycle" : "Synthèse du suivi",
      contexte,
      corps
    );
  };

  // ── Rapport médecin hors cycle (grossesse, ménopause, post-partum) : les 3, 6 ou 12 derniers mois ──
  const docRapportSansCycle = (): DocumentA4 => {
    const debut = decalerMois(debutMois(aujourdhui), -(nbCyclesRapport - 1));
    const joursRapport = jours.filter((j) => j.day >= debut && j.day <= aujourdhui);
    const nbSyntheses: Tuile = { valeur: String(joursRapport.length), label: "Jours renseignés" };

    let tuiles: Tuile[];
    if (situation.type === "enceinte") {
      const ecart = situation.ddr ? dayDiff(situation.ddr, aujourdhui) : -1;
      tuiles = situation.ddr
        ? [
            { valeur: ecart >= 0 && ecart <= 294 ? `${Math.floor(ecart / 7)} SA` : "–", label: "Aujourd’hui" },
            { valeur: formatJour(situation.ddr), label: "Dernières règles (DDR)", petit: true },
            { valeur: formatJour(addDays(situation.ddr, 280)), label: "Terme prévu", petit: true },
            nbSyntheses,
          ]
        : [{ valeur: "Enceinte", label: "Situation", petit: true }, nbSyntheses];
    } else if (situation.type === "postpartum") {
      const semaines = situation.accouchement ? Math.floor(dayDiff(situation.accouchement, aujourdhui) / 7) : null;
      tuiles = [
        { valeur: situation.accouchement ? formatJour(situation.accouchement) : "–", label: "Accouchement", petit: true },
        { valeur: semaines !== null && semaines >= 0 ? `${semaines} sem.` : "–", label: "Depuis l’accouchement" },
        { valeur: situation.allaitement ? "Oui" : "Non", label: "Allaitement" },
        nbSyntheses,
      ];
    } else {
      tuiles = [
        { valeur: "Ménopausée", label: "Situation", petit: true },
        { valeur: `${nbCyclesRapport} mois`, label: "Période couverte" },
        nbSyntheses,
      ];
    }

    const mois = groupesParMois(joursRapport);
    const corps = `
      ${blocTuiles(tuiles)}
      <div class="ligne-info">Du ${formatJour(debut)} au ${formatJour(aujourdhui)}</div>
      ${section("Mois par mois")}
      ${
        mois.length
          ? blocHistorique(
              mois.map((g) => {
                const principaux = compter(g.jours, "physicalSymptoms").slice(0, 3).map(([v]) => esc(v)).join(", ");
                return {
                  pastille: g.titre ?? "",
                  active: g.start === debutMois(aujourdhui),
                  lignes: [`<b>${nbJoursTexte(g.jours.length)} renseigné${g.jours.length > 1 ? "s" : ""}</b>`, `<div>${principaux || "–"}</div>`],
                };
              })
            )
          : `<p class="vide">Aucune synthèse enregistrée sur cette période.</p>`
      }
      ${section("Symptômes, humeurs et flux enregistrés")}
      ${tableauElements(joursRapport, false)}
    `;
    return construireDocument(
      "rapport",
      "Rapport pour le médecin",
      `SOREA_Rapport_medecin_${aujourdhui}`,
      "Rapport de suivi pour le médecin",
      `Sur les ${nbCyclesRapport} derniers mois`,
      corps
    );
  };

  // ── Synthèse de la période choisie dans l'onglet « Par date » ───────────────
  const docPeriode = (liste: JourSynthese[]): DocumentA4 => {
    const duree = dayDiff(periodeDu, periodeAu) + 1;
    const cyclesConcernes = cycles.filter(
      (c) => !c.avantSuivi && c.start <= periodeAu && (c.end === null || c.end >= periodeDu)
    );
    const debutsRegles = cyclesConcernes.map((c) => c.start).filter((d) => d >= periodeDu && d <= periodeAu);
    const tuiles: Tuile[] = modeSansCycle
      ? [
          { valeur: `${duree} j`, label: "Durée de la période" },
          { valeur: String(liste.length), label: "Jours renseignés" },
          { valeur: titreSuivi(situation.type).replace("Suivi ", ""), label: "Situation", petit: true },
        ]
      : [
          { valeur: `${duree} j`, label: "Durée de la période" },
          { valeur: String(liste.length), label: "Jours renseignés" },
          {
            valeur: debutsRegles.length === 0 ? "–" : debutsRegles.length <= 2 ? debutsRegles.map(formatJourCourt).join(", ") : String(debutsRegles.length),
            label: debutsRegles.length > 2 ? "Débuts de règles" : "Règles commencées",
            petit: debutsRegles.length > 0 && debutsRegles.length <= 2,
          },
          { valeur: String(cyclesConcernes.length), label: `Cycle${cyclesConcernes.length > 1 ? "s" : ""} concerné${cyclesConcernes.length > 1 ? "s" : ""}` },
        ];
    const corps = `
      ${blocTuiles(tuiles)}
      ${section("Ce qui revient le plus souvent")}
      ${blocFrequences(liste)}
      ${section("Jour par jour")}
      ${tableauJours(liste)}
      ${rappelRessentis(liste)}
    `;
    return construireDocument(
      "periode",
      `Synthèse du ${formatJourCourt(periodeDu)} au ${formatJour(periodeAu)}`,
      `SOREA_Synthese_${periodeDu}_${periodeAu}`,
      "Synthèse de période",
      `Du ${formatJour(periodeDu)} au ${formatJour(periodeAu)}`,
      corps
    );
  };

  // ── Rapport médecin (suivi des règles) : les 3, 6 ou 12 derniers cycles terminés + le cycle en cours ──
  const docRapportMedecin = (): DocumentA4 => {
    if (modeSansCycle) return docRapportSansCycle();
    const cyclesReels = cycles.filter((c) => !c.avantSuivi);
    const termines = cyclesReels.filter((c) => !c.enCours);
    const retenus = termines.slice(-nbCyclesRapport);
    const enCours = cyclesReels.find((c) => c.enCours);
    const affiches = [...retenus, ...(enCours ? [enCours] : [])];

    // Moyenne, min–max et écart : seulement les cycles réels (20 à 90 jours), comme le calendrier.
    // Un écart hors limites vient presque toujours de règles non notées : montré dans l'historique, jamais compté.
    const durees = retenus.map((c) => c.dureeCycle!).filter(estCycleReel);
    const horsLimites = retenus.filter((c) => !estCycleReel(c.dureeCycle!)).length;
    // Durée habituelle : exactement celle du calendrier et de ses prévisions (durée du profil, remplacée par la médiane
    // des 6 derniers cycles réels à chaque enregistrement de règles)
    const habituelle = profile?.cycleLength || dureeCycleHabituelle(cyclesReels.map((c) => c.start));
    const regles = retenus.map((c) => c.dureeRegles!).filter((n) => n > 0);
    const reglesReelles = retenus.filter((c) => !c.reglesEstimees).length;
    const joursRapport = affiches.flatMap((c) => c.jours);
    const dernieres = cyclesReels[cyclesReels.length - 1];

    const tuiles: Tuile[] = [
      { valeur: habituelle ? `${habituelle} j` : "–", label: "Durée habituelle du cycle", detail: "celle du calendrier" },
      {
        valeur: durees.length ? `${moyenne(durees)} j` : "–",
        label: "Durée moyenne du cycle",
        detail: durees.length ? `de ${Math.min(...durees)} à ${Math.max(...durees)} j` : undefined,
      },
      { valeur: durees.length ? `${Math.max(...durees) - Math.min(...durees)} j` : "–", label: "Écart entre les cycles" },
      {
        valeur: regles.length ? `${moyenne(regles)} j` : "–",
        label: "Durée moyenne des règles",
        detail: regles.length && reglesReelles < retenus.length ? "en partie estimée" : undefined,
      },
      { valeur: dernieres ? formatJour(dernieres.start) : "–", label: "Dernières règles", petit: true },
    ];

    const historique = affiches.map((c) => {
      const retard = retardDuCycle(c);
      return {
        pastille: c.enCours ? `depuis le ${formatJourCourt(c.start)}` : `${formatJourCourt(c.start)} → ${formatJourCourt(c.end!)}`,
        active: c.enCours,
        lignes: [
          c.enCours
            ? `<b>en cours</b> · jour ${dayDiff(c.start, aujourdhui) + 1}`
            : `<b>${c.dureeCycle} j</b>`,
          !c.enCours && !estCycleReel(c.dureeCycle!) ? `<div class="retard">hors moyenne</div>` : "",
          `<div>règles ${esc(texteRegles(c))}</div>`,
          retard ? `<div class="retard">retard ${retard.jours} j${c.enCours ? " (en cours)" : ""}</div>` : "",
          `<div>${nbJoursTexte(c.jours.length)} renseigné${c.jours.length > 1 ? "s" : ""}</div>`,
        ],
      };
    });

    const corps = `
      ${blocTuiles(tuiles)}
      <div class="ligne-info">
        ${retenus.length} cycle${retenus.length > 1 ? "s" : ""} terminé${retenus.length > 1 ? "s" : ""}${retenus.length < nbCyclesRapport ? ` (sur les ${nbCyclesRapport} demandés : historique plus court)` : ""}${enCours ? " + le cycle en cours" : ""}
      </div>
      ${retenus.length === 0 ? `<div class="alerte">Pas encore de cycle terminé enregistré : les moyennes apparaîtront après les prochaines règles.</div>` : ""}
      ${
        horsLimites > 0
          ? `<div class="alerte">${horsLimites === 1 ? "Un cycle" : `${horsLimites} cycles`} hors de ${CYCLE_MIN} à ${CYCLE_MAX} jours ${horsLimites === 1 ? "n’est pas compté" : "ne sont pas comptés"} dans la moyenne et l’écart : probablement des règles non notées.</div>`
          : ""
      }
      ${section("Historique des cycles")}
      ${historique.length ? blocHistorique(historique) : `<p class="vide">Aucun cycle enregistré.</p>`}
      ${section("Symptômes, humeurs et flux enregistrés")}
      ${tableauElements(joursRapport, true)}
    `;
    return construireDocument(
      "rapport",
      "Rapport pour le médecin",
      `SOREA_Rapport_medecin_${aujourdhui}`,
      "Rapport de suivi menstruel pour le médecin",
      `Sur les ${nbCyclesRapport} derniers cycles`,
      corps
    );
  };

  // Période choisie dans l'onglet « Par date »
  const periodeValide = periodeDu <= periodeAu;
  const joursPeriode = periodeValide ? jours.filter((j) => j.day >= periodeDu && j.day <= periodeAu) : [];

  // Documents parcourus avec les flèches de la visionneuse, dans l'ordre de la page :
  // rapport, puis les synthèses de l'onglet affiché (cycles de la liste, ou période choisie)
  const documentsDisponibles = (): DocumentA4[] => [
    docRapportMedecin(),
    ...(activeTab === "Liste" ? cyclesAffiches.map(docCycle) : periodeValide ? [docPeriode(joursPeriode)] : []),
  ];
  const documents = docAffiche ? documentsDisponibles() : [];
  const indexAffiche = documents.findIndex((d) => d.id === docAffiche);

  // ── Affichage ──────────────────────────────────────────────────────────────
  // Un jour = une ligne de liste (séparée de la précédente par un trait fin), plus de carte dans la carte
  const carteJour = (j: JourSynthese, index: number) => {
    // Hors cycle (grossesse, ménopause, post-partum) : pas de phase menstruelle
    const phase = modeSansCycle ? null : phaseDuJour(j.day);
    const repere = repereJour(j.day);
    const vide = !j.flow && !j.mood && !j.physicalSymptoms && !j.note;
    return (
      <div
        key={j.id}
        className="py-4 flex flex-col gap-2 min-w-0 break-words"
        style={index > 0 ? { borderTop: "1px solid #EEE6FA" } : undefined}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-gray-900">{formatJourLong(j.day)}</p>
            {repere && <p className="text-xs text-gray-500">{repere}</p>}
          </div>
          {phase && (
            <div className="flex items-center gap-2 shrink-0">
              <img src={phase.icon} alt={phase.name} className="w-5 h-5 object-contain" />
              <span className="text-xs font-bold text-gray-900">{phase.name}</span>
            </div>
          )}
        </div>
        {vide ? (
          <p className="text-xs italic text-gray-400">Aucun symptôme renseigné ce jour-là.</p>
        ) : (
          <div className="flex flex-col gap-1 text-sm">
            {j.flow && (
              <p>
                <span className="font-bold text-[var(--color-Gris1-SOREA)]">Flux : </span>
                <span className="text-[var(--color-SOREA-R1)]">{j.flow}</span>
              </p>
            )}
            {j.mood && (
              <p>
                <span className="font-bold text-[var(--color-Gris1-SOREA)]">Humeur : </span>
                <span className="text-gray-800">{listeValeurs(j.mood).map(humeurActuelle).join(", ")}</span>
              </p>
            )}
            {j.physicalSymptoms && (
              <p>
                <span className="font-bold text-[var(--color-Gris1-SOREA)]">Symptômes : </span>
                <span className="text-gray-800">{j.physicalSymptoms}</span>
              </p>
            )}
            {j.note && (
              <p>
                <span className="font-bold text-[var(--color-Gris1-SOREA)]">Ressenti : </span>
                <span className="text-gray-800 whitespace-pre-line">{j.note}</span>
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const boutonTelecharger = (onClick: () => void, title: string) => (
    <button
      type="button"
      onClick={onClick}
      className="text-[var(--color-SOREA-R1)] hover:text-[#c73e99] hover:scale-110 transition-all cursor-pointer p-2"
      title={title}
    >
      <Download className="w-6 h-6" />
    </button>
  );

  const nbCyclesTermines = cycles.filter((c) => !c.avantSuivi && !c.enCours).length;

  return (
    <div className="space-y-6 pt-20 px-4 max-w-2xl mx-auto pb-12">
      <style>{STYLE_CONTOUR_AIDE}</style>
      {/* En-tête : titre + aide, puis une seule rangée (onglets + tri) */}
      <header className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-black section-title">{titreSuivi(situation.type)}</h1>
          {/* Aide « Le montrer à qui ? » */}
          <button
            type="button"
            onClick={() => setAideOuverte(true)}
            className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity"
            title="À qui s'adressent chacun de ces 3 synthèses ?"
            aria-label="Aide"
          >
            <img src="/image_icone/Help.svg" alt="" className="w-6 h-6 object-contain" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-white border border-SOREA-V1 rounded-full p-1.5 shadow-xs" style={{ flex: 1 }}>
            {(["Liste", "Par date"] as const).map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{ flex: 1 }}
                  className={`relative py-2.5 rounded-full text-base font-medium whitespace-nowrap transition-all duration-300 cursor-pointer ${
                    isActive
                      ? "text-gray-900 font-semibold"
                      : "text-gray-700 hover:text-purple-600"
                  }`}
                >
                  {isActive && (
                    <span className="absolute inset-0 bg-[#E3D5FF] rounded-full blur-[2px] opacity-90 -z-0 transition-all duration-300" />
                  )}
                  <span className="relative z-10">{tab === "Liste" ? nomOngletListe : tab}</span>
                </button>
              );
            })}
          </div>

          {/* Tri : le sens actuel s'affiche au survol */}
          <button
            type="button"
            onClick={() => setSortOrder(prev => prev === "Plus récents" ? "Plus anciens" : "Plus récents")}
            className="w-12 h-12 bg-white border border-SOREA-V1 rounded-full hover:bg-[#F4EBFF] transition-all shadow-xs cursor-pointer flex items-center justify-center shrink-0"
            title={`${sortOrder} d'abord (cliquer pour inverser)`}
            aria-label={`Tri : ${sortOrder} d'abord`}
          >
            <img
              src="/image_icone/Filter.svg"
              alt=""
              className="w-7 h-7 object-contain"
            />
          </button>
        </div>
      </header>

      {/* Rapport pour le médecin : une seule ligne (nombre de cycles + téléchargement) */}
      <div
        id="carte-document-rapport"
        className={`w-full bg-white rounded-xl border border-SOREA-V1 shadow-sm flex items-center gap-3${contourCible("rapport")}`}
        style={{ padding: "10px 12px 10px 18px" }}
      >
        <Stethoscope className="w-6 h-6 text-SOREA-V1 shrink-0" aria-hidden="true" />
        <div className="min-w-0" style={{ flex: 1 }}>
          <h3 className="text-lg font-bold text-SOREA-V1">Rapport pour le médecin</h3>
          <p className="text-xs text-gray-500">
            {modeSansCycle
              ? `${jours.length} synthèse${jours.length > 1 ? "s" : ""} enregistrée${jours.length > 1 ? "s" : ""}`
              : `${nbCyclesTermines} cycle${nbCyclesTermines > 1 ? "s" : ""} terminé${nbCyclesTermines > 1 ? "s" : ""} enregistré${nbCyclesTermines > 1 ? "s" : ""}`}
          </p>
        </div>
        <select
          value={nbCyclesRapport}
          onChange={(e) => setNbCyclesRapport(Number(e.target.value) as 3 | 6 | 12)}
          className="rounded-full border border-SOREA-V1 bg-[#F4EBFF] text-sm font-semibold text-gray-900 outline-none cursor-pointer shrink-0"
          style={{ padding: "6px 10px" }}
          aria-label={modeSansCycle ? "Nombre de mois du rapport" : "Nombre de cycles du rapport"}
        >
          {([3, 6, 12] as const).map((nb) => (
            <option key={nb} value={nb}>
              {nb} {modeSansCycle ? "mois" : "cycles"}
            </option>
          ))}
        </select>
        {boutonTelecharger(() => setDocAffiche("rapport"), "Voir et télécharger le rapport (PDF A4)")}
      </div>

      {chargement ? (
        <div className="text-center py-8 text-gray-500">Chargement de vos synthèses...</div>
      ) : activeTab === "Liste" ? (
        cyclesAffiches.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            Aucune synthèse enregistrée. Enregistrez vos symptômes depuis le calendrier pour les retrouver ici.
          </div>
        ) : (
          <div className="space-y-4">
            {cyclesAffiches.map((cycle, indexCycle) => {
              const ouvert = cyclesOuverts.includes(cycle.key);
              const phaseDebut = !cycle.avantSuivi && !modeSansCycle ? phaseDuJour(cycle.start) : null;
              // Rappel : tant que la fin des règles n'est pas indiquée, leur durée est estimée.
              // « Mes règles sont finies » se clique pendant les règles (à partir du 2e jour) ou le lendemain,
              // y compris après coup sur un jour passé.
              const joursDepuisDebut = dayDiff(cycle.start, aujourdhui);
              const rappelFinRegles =
                !modeSansCycle && cycle.enCours && cycle.reglesEstimees && joursDepuisDebut >= 1 &&
                joursDepuisDebut < (cycle.dureeRegles ?? profile?.periodLength ?? 5);
              return (
                // La première carte affichée est celle vers laquelle mène l'aide (synthèse de cycle)
                <div
                  key={cycle.key}
                  id={indexCycle === 0 ? "carte-document-cycle" : undefined}
                  className={`w-full bg-white rounded-xl border-2 border-SOREA-V1 p-6 shadow-sm flex flex-col gap-4 transition-all animate-in fade-in duration-300${indexCycle === 0 ? contourCible("cycle") : ""}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-xl font-bold text-SOREA-V1">{titreCycle(cycle)}</h3>
                      {!jaugeCycle(cycle) && <p className="text-sm font-semibold text-gray-800">{detailCycle(cycle)}</p>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-xs text-gray-500">
                        {cycle.jours.length} synthèse{cycle.jours.length > 1 ? "s" : ""}
                      </span>
                      {boutonTelecharger(
                        () => setDocAffiche(`cycle-${cycle.key}`),
                        modeSansCycle ? "Voir et télécharger la synthèse (PDF A4)" : "Voir et télécharger la synthèse du cycle (PDF A4)"
                      )}
                    </div>
                  </div>

                  {/* Cycle en cours : jauge indicative (jour actuel sur la durée habituelle du cycle) */}
                  {jaugeCycle(cycle) && (() => {
                    const j = jaugeCycle(cycle)!;
                    return (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-3 text-sm font-semibold text-gray-800">
                          <span>Depuis le {formatJour(cycle.start)} · jour {j.jour}</span>
                          <span className="text-gray-500 shrink-0">fin prévue vers le {formatJourCourt(j.fin)}</span>
                        </div>
                        <div
                          className="w-full rounded-full overflow-hidden"
                          style={{ height: 8, backgroundColor: "#EEE6FA" }}
                          role="progressbar"
                          aria-valuemin={1}
                          aria-valuemax={j.duree}
                          aria-valuenow={j.jour}
                          aria-label={`Jour ${j.jour} sur environ ${j.duree}`}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${j.pourcentage}%`, backgroundColor: j.depasse ? "var(--color-SOREA-R1)" : "#C0ACFF" }}
                          />
                        </div>
                        {j.regles && <p className="text-xs text-gray-500">{j.regles}</p>}
                      </div>
                    );
                  })()}

                  {retardDuCycle(cycle) && (
                    <p className="text-sm font-semibold text-[var(--color-SOREA-R1)]">{texteRetard(retardDuCycle(cycle)!, cycle.enCours)}</p>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    {phaseDebut ? (
                      <div className="flex items-center gap-3 py-1">
                        <img src={phaseDebut.icon} alt={phaseDebut.name} className="w-6 h-6 object-contain" />
                        <span className="text-sm font-bold text-gray-900">Début : {phaseDebut.name}</span>
                      </div>
                    ) : (
                      <span />
                    )}
                    {cycle.jours.length > 0 && (
                      <button
                        type="button"
                        onClick={() => basculerCycle(cycle.key)}
                        className="flex items-center gap-2 text-sm font-semibold text-SOREA-V1 hover:text-[#7535e6] transition-colors cursor-pointer"
                      >
                        {ouvert ? "Masquer les jours" : `Voir les ${cycle.jours.length} jour${cycle.jours.length > 1 ? "s" : ""}`}
                        <img
                          src="/image_icone/ArrowCarousel.svg"
                          alt=""
                          style={{ rotate: ouvert ? "180deg" : "0deg" }}
                          className="w-4 h-4 object-contain transition-all"
                        />
                      </button>
                    )}
                  </div>

                  {rappelFinRegles && (
                    <p className="text-xs text-[var(--color-Gris1-SOREA)] bg-[#FAF8FC] border border-[#E2DBEF] rounded-xl p-3">
                      La durée de vos règles est estimée. Quand elles s’arrêtent, ouvrez dans le calendrier le premier jour
                      sans règles et cliquez sur
                      <span className="font-bold text-SOREA-V1"> « Mes règles sont finies » </span>
                      (onglet Paramètre), même quelques jours plus tard : vos synthèses et votre rapport seront plus précis.
                    </p>
                  )}

                  {ouvert && (
                    <div className="flex flex-col border-t border-gray-100">
                      {trierJours(cycle.jours).map(carteJour)}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="text-[13px] text-gray-500 italic text-center">{AVERTISSEMENT}</div>
          </div>
        )
      ) : (
        (() => {
          // Onglet « Par date » : une période du … au … (les flèches avancent ou reculent d'un mois)
          const moisComplet = periodeDu === debutMois(periodeDu) && periodeAu === finMois(periodeDu);
          const titrePeriode = moisComplet
            ? majuscule(enDate(periodeDu).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }))
            : `Du ${formatJour(periodeDu)} au ${formatJour(periodeAu)}`;
          const changerMois = (n: number) => {
            const debut = decalerMois(periodeDu, n);
            setPeriodeDu(debut);
            setPeriodeAu(finMois(debut));
          };

          return (
            <div className="space-y-6">
              {/* Un seul bloc : mois (flèches), choix libre de la période, puis les jours */}
              <div
                id="carte-document-periode"
                className={`w-full bg-white rounded-xl border-2 border-SOREA-V1 p-6 shadow-sm flex flex-col gap-4${contourCible("periode")}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => changerMois(-1)}
                    className="p-1 transition-all cursor-pointer hover:scale-110 shrink-0"
                    title="Mois précédent"
                  >
                    <img
                      src="/image_icone/ArrowCarousel.svg"
                      alt="Précédent"
                      style={{ rotate: "90deg" }}
                      className="w-6 h-6 object-contain"
                    />
                  </button>
                  <h2 className="text-2xl font-bold text-SOREA-V1 text-center">{titrePeriode}</h2>
                  <button
                    type="button"
                    onClick={() => changerMois(1)}
                    className="p-1 transition-all cursor-pointer hover:scale-110 shrink-0"
                    title="Mois suivant"
                  >
                    <img
                      src="/image_icone/ArrowCarousel.svg"
                      alt="Suivant"
                      className="w-6 h-6 object-contain -rotate-90"
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-end gap-4 rounded-xl bg-[#FAF8FC]" style={{ padding: "12px 14px" }}>
                  <label className="flex flex-col gap-1 text-sm font-bold text-[var(--color-Gris1-SOREA)]">
                    Du
                    <input
                      type="date"
                      value={periodeDu}
                      max={periodeAu}
                      onChange={(e) => e.target.value && setPeriodeDu(e.target.value)}
                      className="px-4 py-2 rounded-full border border-SOREA-V1 bg-white text-sm font-medium text-gray-800 outline-none focus:bg-[#F4EBFF] cursor-pointer"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-bold text-[var(--color-Gris1-SOREA)]">
                    Au
                    <input
                      type="date"
                      value={periodeAu}
                      min={periodeDu}
                      onChange={(e) => e.target.value && setPeriodeAu(e.target.value)}
                      className="px-4 py-2 rounded-full border border-SOREA-V1 bg-white text-sm font-medium text-gray-800 outline-none focus:bg-[#F4EBFF] cursor-pointer"
                    />
                  </label>
                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-xs text-gray-500">
                      {joursPeriode.length} synthèse{joursPeriode.length > 1 ? "s" : ""}
                    </span>
                    {periodeValide && boutonTelecharger(() => setDocAffiche("periode"), "Voir et télécharger la période (PDF A4)")}
                  </div>
                </div>
                {!periodeValide && (
                  <p className="text-sm text-[var(--color-SOREA-R1)]">La date de début doit être avant la date de fin.</p>
                )}

                {joursPeriode.length === 0 ? (
                  <div className="text-center py-6 text-gray-500">Aucune synthèse enregistrée sur cette période.</div>
                ) : (
                  <div className="flex flex-col">{trierJours(joursPeriode).map(carteJour)}</div>
                )}
              </div>

              <div className="text-[13px] text-gray-500 italic text-center">{AVERTISSEMENT}</div>
            </div>
          );
        })()
      )}

      {aideOuverte && <AideDocumentsSuivi onChoisir={allerVersDocuments} onFermer={() => setAideOuverte(false)} />}

      {indexAffiche >= 0 && (
        <VisionneuseDocuments
          documents={documents}
          index={indexAffiche}
          onChangerIndex={(i) => setDocAffiche(documents[i].id)}
          onFermer={() => setDocAffiche(null)}
        />
      )}
    </div>
  );
}
