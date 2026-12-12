"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// Les fichiers sont dans public/sons/ : « id » = nom du fichier sans « .mp3 »
// Ordre de la maquette : la grille de /dashboard/admin/ambiance se remplit ligne par ligne (2 colonnes),
// donc les sons alternent colonne gauche / colonne droite.
export const SONS = [
  { id: "Rain", titre: "Douce averse" },
  { id: "Fireplace", titre: "Feu de cheminée" },
  { id: "Droplet", titre: "Gouttes de pluie" },
  { id: "ShimmeringGlitter", titre: "Paillettes scintillantes" },
  { id: "Birdsong", titre: "Chants d'oiseaux" },
  { id: "KalimbaLullaby", titre: "Berceuse kalimba" },
  { id: "CalmZenMusic", titre: "Le calme" },
  { id: "VacuumCleaner", titre: "Aspirateur" },
  { id: "Space", titre: "Voie lactée" },
  { id: "432Hz", titre: "Fréquence 432 Hertz" },
];

const CLE_SONS = "sorea_ambiance_sons"; // sons actifs et leur volume, ex : {"Rain":0.7,"Fireplace":0.4}

// Fond sonore de SOREA : les sons « Gouttes de pluie », « Chants d'oiseaux » et « Le calme » mélangés en un seul
// fichier (chacun à 70 %), joué en boucle pour toute membre connectée. Activé par défaut ; réglable dans
// « Mon compte » (volume, arrêt) et, si elle l'installe, depuis l'extension sous la navbar.
export const FICHIER_FOND_SONORE = "/sons/AmbianceSOREA.mp3";
const CLE_FOND = "sorea_fond_sonore"; // par compte : {"actif":true,"volume":0.7,"extension":false}
export interface FondSonore {
  actif: boolean;
  volume: number; // 0 à 1
  extension: boolean; // bouton du fond sonore affiché sous la navbar
}
const FOND_PAR_DEFAUT: FondSonore = { actif: true, volume: 0.7, extension: false };
const VOLUME_PAR_DEFAUT = 0.7;
const PAUSE_ENTRE_LECTURES_MS = 3000; // pause avant de relancer un son terminé

type Volumes = Record<string, number>;

interface AmbianceContextType {
  sonsActifs: Volumes; // id du son → son volume (0 à 1) ; un son absent n'est pas en cours
  erreur: string | null;
  basculer: (id: string) => void;
  arreter: () => void; // arrête tous les sons
  changerVolume: (id: string, v: number) => void;
  connecte: boolean; // une membre est connectée (le fond sonore ne joue que pour elle)
  fond: FondSonore;
  changerFond: (modif: Partial<FondSonore>) => void;
}

const AmbianceContext = createContext<AmbianceContextType | null>(null);

// Pour les composants qui peuvent se trouver hors du fournisseur : null au lieu d'une erreur
export function useAmbianceOptionnelle() {
  return useContext(AmbianceContext);
}

export function useAmbiance() {
  const ctx = useContext(AmbianceContext);
  if (!ctx) throw new Error("useAmbiance doit être utilisé à l'intérieur de <AmbianceProvider>");
  return ctx;
}

// À placer dans le layout racine : il n'est jamais démonté quand on change de page,
// donc les sons continuent de jouer pendant toute la navigation.
export function AmbianceProvider({ children }: { children: React.ReactNode }) {
  const audiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const volumesRef = useRef<Volumes>({});
  const utilisateurRef = useRef<string | null>(null); // compte dont on joue les sons (null = personne)
  const verifRef = useRef(0); // numéro de la dernière vérification du compte
  const pathname = usePathname();

  const [sonsActifs, setSonsActifs] = useState<Volumes>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [connecte, setConnecte] = useState(false);
  const [fond, setFond] = useState<FondSonore>(FOND_PAR_DEFAUT);
  const fondAudioRef = useRef<HTMLAudioElement | null>(null);

  const sauvegarder = useCallback(() => {
    try {
      if (!utilisateurRef.current) return;
      localStorage.setItem(`${CLE_SONS}_${utilisateurRef.current}`, JSON.stringify(volumesRef.current));
    } catch {}
  }, []);

  const effacerTimer = useCallback((id: string) => {
    const t = timersRef.current.get(id);
    if (t) clearTimeout(t);
    timersRef.current.delete(id);
  }, []);

  // Arrête un son et le retire de la liste des sons actifs
  const retirer = useCallback(
    (id: string, sauver = true) => {
      effacerTimer(id);
      audiosRef.current.get(id)?.pause();
      audiosRef.current.delete(id);
      delete volumesRef.current[id];
      setSonsActifs({ ...volumesRef.current });
      if (sauver) sauvegarder();
    },
    [effacerTimer, sauvegarder]
  );

  // Le navigateur refuse de lancer un son sans action de l'utilisateur (ex : après un rechargement) :
  // on attend alors le premier clic / la première touche pour le démarrer.
  const attendreInteraction = useCallback((audio: HTMLAudioElement, id: string) => {
    const reprendre = () => {
      window.removeEventListener("pointerdown", reprendre);
      window.removeEventListener("keydown", reprendre);
      if (audiosRef.current.get(id) === audio) audio.play().catch(() => {});
    };
    window.addEventListener("pointerdown", reprendre);
    window.addEventListener("keydown", reprendre);
  }, []);

  const jouer = useCallback(
    (audio: HTMLAudioElement, id: string) => {
      audio.play().catch((e) => {
        if (audiosRef.current.get(id) !== audio) return;
        if (e && e.name === "NotAllowedError") {
          attendreInteraction(audio, id);
          return;
        }
        console.error("Lecture impossible :", e);
        retirer(id);
        setErreur(`Impossible de lire ce son. Vérifie que le fichier /sons/${id}.mp3 existe.`);
      });
    },
    [attendreInteraction, retirer]
  );

  const lancer = useCallback(
    (id: string, volume: number) => {
      effacerTimer(id);
      audiosRef.current.get(id)?.pause();

      const audio = new Audio(`/sons/${id}.mp3`);
      audio.volume = volume;
      // Quand le son se termine : 3 secondes de pause, puis il recommence
      audio.onended = () => {
        if (audiosRef.current.get(id) !== audio) return;
        timersRef.current.set(
          id,
          setTimeout(() => {
            if (audiosRef.current.get(id) !== audio) return;
            audio.currentTime = 0;
            jouer(audio, id);
          }, PAUSE_ENTRE_LECTURES_MS)
        );
      };
      audiosRef.current.set(id, audio);
      jouer(audio, id);
    },
    [effacerTimer, jouer]
  );

  const basculer = useCallback(
    (id: string) => {
      setErreur(null);
      // Re-clic sur un son en cours : on l'arrête (les autres continuent)
      if (volumesRef.current[id] !== undefined) {
        retirer(id);
        return;
      }
      volumesRef.current[id] = VOLUME_PAR_DEFAUT;
      setSonsActifs({ ...volumesRef.current });
      sauvegarder();
      lancer(id, VOLUME_PAR_DEFAUT);
    },
    [retirer, sauvegarder, lancer]
  );

  const arreter = useCallback(() => {
    Object.keys(volumesRef.current).forEach((id) => retirer(id, false));
    sauvegarder();
  }, [retirer, sauvegarder]);

  const changerVolume = useCallback(
    (id: string, v: number) => {
      if (volumesRef.current[id] === undefined) return;
      volumesRef.current[id] = v;
      const audio = audiosRef.current.get(id);
      if (audio) audio.volume = v;
      setSonsActifs({ ...volumesRef.current });
      sauvegarder();
    },
    [sauvegarder]
  );

  // Coupe tous les sons sans toucher à l'enregistrement (utilisé quand le compte change)
  const toutCouper = useCallback(() => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
    audiosRef.current.forEach((a) => a.pause());
    audiosRef.current.clear();
    volumesRef.current = {};
    setSonsActifs({});
  }, []);

  // Vérifie quel compte est connecté. Si ça a changé (connexion, déconnexion, autre compte),
  // on coupe les sons en cours et on relance ceux enregistrés pour ce compte.
  const synchroniser = useCallback(async () => {
    const numero = ++verifRef.current;
    let id: string | null = null;
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        id = data.user?.id ? String(data.user.id) : null;
      }
    } catch {}
    if (numero !== verifRef.current) return; // une vérification plus récente a pris le relais
    if (id === utilisateurRef.current) return; // même compte : rien à changer

    toutCouper();
    utilisateurRef.current = id;
    setErreur(null);
    setConnecte(!!id);
    if (!id) return; // déconnecté : silence

    // Réglages du fond sonore de ce compte (activé par défaut)
    try {
      const brutFond = localStorage.getItem(`${CLE_FOND}_${id}`);
      const f = brutFond ? (JSON.parse(brutFond) as Partial<FondSonore>) : {};
      setFond({
        actif: typeof f.actif === "boolean" ? f.actif : FOND_PAR_DEFAUT.actif,
        volume: typeof f.volume === "number" && f.volume >= 0 && f.volume <= 1 ? f.volume : FOND_PAR_DEFAUT.volume,
        extension: typeof f.extension === "boolean" ? f.extension : FOND_PAR_DEFAUT.extension,
      });
    } catch {
      setFond(FOND_PAR_DEFAUT);
    }

    try {
      const brut = localStorage.getItem(`${CLE_SONS}_${id}`);
      const enregistres: Volumes = brut ? JSON.parse(brut) : {};
      const restaures: Volumes = {};
      SONS.forEach((s) => {
        const v = enregistres[s.id];
        if (typeof v === "number" && v >= 0 && v <= 1) restaures[s.id] = v;
      });
      volumesRef.current = restaures;
      setSonsActifs({ ...restaures });
      Object.entries(restaures).forEach(([idSon, v]) => lancer(idSon, v));
    } catch {}
  }, [lancer, toutCouper]);

  // Fond sonore : réglages enregistrés pour le compte, appliqués aussitôt
  const changerFond = useCallback((modif: Partial<FondSonore>) => {
    setFond((avant) => {
      const apres = { ...avant, ...modif };
      try {
        if (utilisateurRef.current) localStorage.setItem(`${CLE_FOND}_${utilisateurRef.current}`, JSON.stringify(apres));
      } catch {}
      return apres;
    });
  }, []);

  // Fond sonore : joue en boucle tant qu'il est activé et qu'une membre est connectée
  useEffect(() => {
    if (!connecte || !fond.actif) {
      fondAudioRef.current?.pause();
      return;
    }
    let audio = fondAudioRef.current;
    if (!audio) {
      audio = new Audio(FICHIER_FOND_SONORE);
      audio.loop = true;
      fondAudioRef.current = audio;
    }
    audio.volume = fond.volume;
    if (!audio.paused) return;
    const a = audio;
    // Le navigateur refuse un son sans action de la personne (arrivée sur le site, rechargement) :
    // il démarre alors au premier clic ou à la première touche
    const reprendre = () => {
      retirerEcoute();
      if (fondAudioRef.current === a) a.play().catch(() => {});
    };
    const retirerEcoute = () => {
      window.removeEventListener("pointerdown", reprendre);
      window.removeEventListener("keydown", reprendre);
    };
    a.play().catch((e) => {
      if (e && e.name === "NotAllowedError") {
        window.addEventListener("pointerdown", reprendre);
        window.addEventListener("keydown", reprendre);
      }
    });
    return retirerEcoute;
  }, [connecte, fond.actif, fond.volume]);

  // Au chargement, puis à chaque changement de page : on vérifie le compte connecté
  useEffect(() => {
    synchroniser();
  }, [pathname, synchroniser]);

  // À la fermeture complète de l'application : on arrête tout
  useEffect(() => {
    const audios = audiosRef.current;
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      audios.forEach((a) => a.pause());
      audios.clear();
      fondAudioRef.current?.pause();
    };
  }, []);

  return (
    <AmbianceContext.Provider value={{ sonsActifs, erreur, basculer, arreter, changerVolume, connecte, fond, changerFond }}>
      {children}
    </AmbianceContext.Provider>
  );
}