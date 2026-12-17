"use client";
import Footer from '../../components/Footer';
import Navbar from '../../components/Navbar';
import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import {
  getAllFilRouges,
  toggleFavori,
  deleteFilRouge,
  reordonnerFilRouges,
  upsertFilRouge,
  allFeatures,
  getFeature,
  FilRougeItem,
} from "../../lib/favorites-store";
import FilRougeClaire from "../../components/FilRougeClaire";
import { MenuFilRouge } from "../../components/MenuFilRouge";
import FilRougeVedette, { NOM_JEU } from "../../components/FilRougeVedette";
import StreakTracker from "../../components/StreakTracker";
import AideFilRouge from "../../components/AideFilRouge";
import ReglageJeuFilRouge from "../../components/ReglageJeuFilRouge";
import { jeuReglable, reglagesDe, type ReglageJeu, type ReglagesJeux } from "../../lib/reglagesJeux";
import {
  EVENEMENT_PARCOURS,
  annulerParcours,
  annulerParcoursLibre,
  etatEngagement,
  etoileBloquee,
  filRougeEngage,
  filRougeProtege,
  aujourdhuiTexte,
  lancerLibre,
  type EtatEngagement,
} from "../../lib/parcoursFilRouge";
import { ajouterTacheFilRougeDuJour } from "../../lib/todoServeur";

export default function FilRougeDiscoverPage() {
  const router = useRouter();
  
  const [filRouges, setFilRougesState] = useState<FilRougeItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  // Fil Rouge que l'utilisatrice veut mettre en favori : fenêtre d'engagement avant de changer
  const [engagement, setEngagement] = useState<FilRougeItem | null>(null);
  // Streak caché (glissé hors de l'écran, à gauche) dès qu'il touche le footer
  const streakRef = useRef<HTMLElement>(null);
  const [streakCache, setStreakCache] = useState(false);
  // Bouton « Créer mon Fil Rouge » : carré flottant en bas à droite, long bouton une fois arrivé à sa place
  const repereCreerRef = useRef<HTMLDivElement>(null);
  const [creerPose, setCreerPose] = useState(false);
  // Glisser-déposer des Fils Rouges (le favori reste en tête et ne se déplace pas)
  const [glisseId, setGlisseId] = useState<string | null>(null);
  const [survolId, setSurvolId] = useState<string | null>(null);

  useEffect(() => {
    const repere = repereCreerRef.current;
    if (!isLoaded || !repere) return;
    // La place du long bouton est visible : on est arrivé entre le dernier Fil Rouge et le footer
    const observateur = new IntersectionObserver(([entree]) => setCreerPose(entree.isIntersecting), { threshold: 0.6 });
    observateur.observe(repere);
    return () => observateur.disconnect();
  }, [isLoaded, showCreate]);

  useEffect(() => {
    if (!isLoaded) return;
    const verifier = () => {
      const footer = document.querySelector("footer");
      const streak = streakRef.current;
      if (!footer || !streak) return;
      setStreakCache(footer.getBoundingClientRect().top < streak.getBoundingClientRect().bottom + 8);
    };
    verifier();
    window.addEventListener("scroll", verifier, { passive: true });
    window.addEventListener("resize", verifier);
    return () => {
      window.removeEventListener("scroll", verifier);
      window.removeEventListener("resize", verifier);
    };
  }, [isLoaded]);

  useEffect(() => {
    setFilRougesState(getAllFilRouges());
    setIsLoaded(true);
  }, []);

  const refresh = () => setFilRougesState([...getAllFilRouges()]);

  // Engagement Fil Rouge (7 jours) : c'est lui que suit le streak. Relu dès qu'un jeu est terminé,
  // pour que la série monte d'un niveau quand le Fil Rouge du jour est fini en entier.
  const [engagementFR, setEngagementFR] = useState<EtatEngagement | null>(null);
  useEffect(() => {
    const lire = () => {
      setEngagementFR(etatEngagement());
      setFilRougesState([...getAllFilRouges()]);
    };
    lire();
    window.addEventListener(EVENEMENT_PARCOURS, lire);
    window.addEventListener("storage", lire);
    window.addEventListener("focus", lire);
    return () => {
      window.removeEventListener(EVENEMENT_PARCOURS, lire);
      window.removeEventListener("storage", lire);
      window.removeEventListener("focus", lire);
    };
  }, []);

  // Étoile d'un autre Fil Rouge : on propose d'abord de s'engager. Changer de favori n'efface rien (jours validés
  // gardés) ; pendant une série (engagement de 7 jours en cours), l'étoile est bloquée avec un avertissement
  const handleToggleFavori = (id: string) => {
    const choisi = filRouges.find((f) => f.id === id);
    if (!choisi || choisi.favori) return; // le favori actuel ne se retire pas
    if (etoileBloquee()) return; // engagement de 7 jours en cours : avertissement en douceur
    setEngagement(choisi);
  };

  const confirmerEngagement = () => {
    if (!engagement) return;
    toggleFavori(engagement.id);
    setEngagement(null);
    refresh();
  };

  // Le streak compte le Fil Rouge de l'engagement en cours (ou qui vient de se terminer) ; sinon, le favori
  const favoriActuel = filRouges.find((f) => f.favori) ?? null;
  const filRougeSerie = (engagementFR && filRouges.find((f) => f.id === engagementFR.filRougeId)) || favoriActuel;
  // Seuls les jours validés de l'engagement en cours comptent : abandonné (ou sans engagement), plus de série,
  // même si l'historique des jours validés reste gardé
  const joursSerie = engagementFR
    ? [...new Set(filRougeSerie?.datesValides ?? [])].filter((d) => d >= engagementFR.debut && d <= engagementFR.fin)
    : [];

  // Dépôt d'un Fil Rouge sur un autre : les deux échangent leur place (le favori, en tête, n'est jamais concerné)
  const deposerSur = (cibleId: string, ordreAffiche: FilRougeItem[]) => {
    if (!glisseId || glisseId === cibleId) return;
    const ids = ordreAffiche.map((f) => f.id);
    const depuis = ids.indexOf(glisseId);
    const vers = ids.indexOf(cibleId);
    if (depuis === -1 || vers === -1) return;
    [ids[depuis], ids[vers]] = [ids[vers], ids[depuis]];
    reordonnerFilRouges(ids);
    refresh();
  };

  const handleDelete = (id: string) => {
    if (filRougeProtege(id, "supprimer")) return; // Fil Rouge engagé : avertissement en douceur
    deleteFilRouge(id);
    annulerParcours(id); // Fil Rouge en cours supprimé : son parcours du jour est annulé
    annulerParcoursLibre(id);
    refresh();
  };

  const handleSave = (item: FilRougeItem) => {
    // Fil Rouge engagé réellement modifié : tout est annulé (engagement, Fil Rouge du jour), la série repart de zéro
    const avant = filRouges.find((f) => f.id === item.id);
    const contenu = (f: FilRougeItem) => JSON.stringify([f.title, f.objectif ?? "", f.steps]);
    if (avant && contenu(avant) !== contenu(item) && filRougeEngage(item.id)) {
      annulerParcours(item.id);
      annulerParcoursLibre(item.id);
    }
    upsertFilRouge(item);
    refresh();
    setEditingId(null);
    setShowCreate(false);
  };

  if (!isLoaded) return <div className="text-center py-20 text-purple-400">Chargement...</div>;

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />

      {/* Étoile : changer de Fil Rouge favori (mis en avant) ; l'engagement, lui, commence au lancement */}
      {engagement && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          style={{ zIndex: 1000 }}
          onClick={() => setEngagement(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="engagement-titre"
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-8 text-center relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEngagement(null)}
              aria-label="Fermer"
              className="absolute top-4 right-4 p-2 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
            <img src="/image_Design-SOREA/Sakura.svg" alt="" className="w-14 h-14 mx-auto mb-4 object-contain" />
            <h2 id="engagement-titre" className="text-2xl font-bold text-[var(--color-SOREA-V1)]">
              {`Faire de « ${engagement.title || "Sans titre"} » ton favori ?`}
            </h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              Ton favori est mis en avant sur la page Challenges et en tête de « Ma Routine ».
            </p>
            <p className="text-xs text-gray-500 mt-3 leading-relaxed">
              Ton engagement de 7 jours commencera quand tu cliqueras sur « Je m&apos;engage » sur sa carte : sa tâche
              s&apos;ajoutera à ton Quotidien, le témoin apparaîtra et ta série démarrera.
            </p>
            <div className="flex gap-3 mt-7">
              <button
                type="button"
                onClick={() => setEngagement(null)}
                className="flex-1 rounded-2xl border border-SOREA-V1 text-SOREA-V1 font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmerEngagement}
                className="flex-1 rounded-2xl bg-SOREA-V1 text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
              >
                Mettre en favori
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Streak du Fil Rouge favori (le seul qui fait avancer la série), à la verticale, centré sur le côté gauche,
          il suit le défilement ; dès qu'il touche le footer, il glisse hors de l'écran vers la gauche */}
      <aside
        ref={streakRef}
        className="hidden xl:block fixed z-30"
        style={{
          left: 24,
          top: "calc(50% + 44px)", // centré dans l'espace sous la navbar (78 px)
          transform: `translateY(-50%) translateX(${streakCache ? "calc(-100% - 40px)" : "0"})`,
          opacity: streakCache ? 0 : 1,
          transition: "transform 450ms ease, opacity 450ms ease",
          pointerEvents: streakCache ? "none" : undefined,
        }}
        aria-label="Streak du Fil Rouge"
        aria-hidden={streakCache || undefined}
      >
        <StreakTracker
          datesValides={joursSerie}
          debutSerie={engagementFR && filRougeSerie?.id === engagementFR.filRougeId ? engagementFR.debut : undefined}
        />
      </aside>

      {/* Le contenu commence sous la navbar fixe (78 px) : le titre est visible tout en haut de la page */}
      {/* xl:px-[240px] : marge symétrique qui dégage à la fois le streak (gauche) et le bouton Ajouter (droite), tous deux à 24px du bord ; les cartes (max 960) se centrent dans la fenêtre, d'où un espace identique de chaque côté */}
      <main className="flex-1 mx-auto w-full px-4 xl:px-[240px] pb-10" style={{ paddingTop: 110 }} /* sous la navbar fixe (78 px) ; px xl : marge symétrique streak/Ajouter */>
      {/* Titre et icône d'aide (explication du Fil Rouge) à sa droite */}
      <div className="flex items-center justify-center mb-12">
        <h1 className="text-[40px] font-bold" style={{ color: "var(--text-Ecriture)" }}>Ta Routine, ton Fil Rouge</h1>
        <AideFilRouge />
      </div>

      <div className="flex flex-col gap-8">
        {/* Le Fil Rouge favori en tête, séparé des autres par le fil FilRougeSOREA ;
            les autres se déplacent par glisser-déposer (pas le favori) */}
        {[...filRouges]
          .sort((a, b) => Number(b.favori) - Number(a.favori))
          .map((item, index, liste) => {
            const deplacable = !item.favori && editingId !== item.id;
            return (
              <React.Fragment key={item.id}>
                <div
                  draggable={deplacable}
                  onDragStart={(e) => {
                    if (!deplacable) return;
                    setGlisseId(item.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!glisseId || item.favori) return; // rien ne se dépose sur le favori
                    e.preventDefault();
                    setSurvolId(item.id);
                  }}
                  onDragLeave={() => setSurvolId((id) => (id === item.id ? null : id))}
                  onDrop={(e) => {
                    e.preventDefault();
                    deposerSur(item.id, liste);
                    setGlisseId(null);
                    setSurvolId(null);
                  }}
                  onDragEnd={() => {
                    setGlisseId(null);
                    setSurvolId(null);
                  }}
                  title={deplacable ? "Maintenir pour déplacer ce Fil Rouge" : undefined}
                  className={`rounded-[28px] transition-all ${deplacable ? "cursor-grab active:cursor-grabbing" : ""}`}
                  style={{
                    opacity: glisseId === item.id ? 0.45 : 1,
                    outline: survolId === item.id && glisseId !== item.id ? "3px dashed #C0ACFF" : "none",
                    outlineOffset: 6,
                  }}
                >
                  {editingId === item.id ? (
                    <FilRougeEditor initial={item} onCancel={() => setEditingId(null)} onSave={handleSave} />
                  ) : item.favori ? (
                    // Le favori : même carte que sur /challenge, actions dans le menu « … »
                    <FilRougeVedette
                      item={item}
                      onDelete={() => handleDelete(item.id)}
                      onEdit={() => !filRougeProtege(item.id, "modifier", () => setEditingId(item.id)) && setEditingId(item.id)}
                    />
                  ) : (
                    // Les autres : la carte claire (la même que dans /suivi), actions dans le menu « … » ;
                    // « Je me lance ! » joue librement (sans témoin, sans série) et ajoute sa tâche dans la Todo-List
                    // du jour du calendrier (la même que si elle y avait été ajoutée), avec le badge de notification
                    <FilRougeClaire
                      item={item}
                      onFavori={() => handleToggleFavori(item.id)}
                      coinHautDroit={
                        <MenuFilRouge
                          libelleLancer={item.steps.length > 0 ? "Je me lance !" : undefined}
                          onLancer={async () => {
                            // La tâche part d'abord en base : l'ouverture du jeu ne l'interrompt pas
                            await ajouterTacheFilRougeDuJour(item.title || "Sans titre", item.objectif, aujourdhuiTexte());
                            const lien = lancerLibre(item);
                            if (lien) router.push(lien);
                          }}
                          onDelete={() => handleDelete(item.id)}
                          onEdit={() => !filRougeProtege(item.id, "modifier", () => setEditingId(item.id)) && setEditingId(item.id)}
                          fondBouton="rgba(255,255,255,0.75)"
                          couleurBouton="var(--color-SOREA-V1)"
                          style={{ top: 14, right: 14 }}
                        />
                      }
                    />
                  )}
                </div>
                {index === 0 && item.favori && liste.length > 1 && (
                  // Fil séparateur, plus large et aplati (le SVG s'étire : preserveAspectRatio="none") ;
                  // il change pendant un engagement (série en cours)
                  <img
                    src={
                      engagementFR?.statut === "actif"
                        ? "/image_Design-SOREA/FilRougeSOREA2.svg"
                        : "/image_Design-SOREA/FilRougeSOREA.svg"
                    }
                    alt=""
                    aria-hidden="true"
                    className="mx-auto"
                    style={{ width: "100%", height: 38 }}
                  />
                )}
              </React.Fragment>
            );
          })}

        {showCreate ? (
          <FilRougeEditor
            initial={{ id: `custom-${Date.now()}`, title: "", objectif: "", favori: false, steps: [] }}
            onCancel={() => setShowCreate(false)}
            onSave={handleSave}
          />
        ) : (
          <>
            {/* Carré flottant « Ajouter », en bas à droite de l'écran (comme le streak à gauche) */}
            <button
              onClick={() => setShowCreate(true)}
              aria-label="Créer mon Fil Rouge"
              aria-hidden={creerPose || undefined}
              tabIndex={creerPose ? -1 : 0}
              className="fixed z-30 border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer"
              style={{
                right: 24,
                bottom: 24,
                width: 210, /* même largeur que le streak à gauche */
                height: 150,
                borderRadius: 24,
                borderColor: "#D8B4FE",
                backgroundColor: "var(--color-FondApaisant)",
                color: "#C084FC",
                boxShadow: "0 10px 30px rgba(127,77,197,0.18)",
                // Arrivé entre le dernier Fil Rouge et le footer : il disparaît, le long bouton prend le relais
                opacity: creerPose ? 0 : 1,
                transform: creerPose ? "scale(0.6) translateY(30px)" : "none",
                pointerEvents: creerPose ? "none" : undefined,
                transition: "opacity 350ms ease, transform 450ms cubic-bezier(0.16,1,0.3,1)",
              }}
            >
              <Plus size={32} />
              <span className="font-bold">Ajouter</span>
            </button>

            {/* Place du long bouton, entre le dernier Fil Rouge et le footer : quand elle devient visible,
                le carré se transforme en long bouton « Créer mon Fil Rouge » (il s'élargit depuis la droite) */}
            <div ref={repereCreerRef} className="flex justify-end" style={{ height: 170 }}>
              <button
                onClick={() => setShowCreate(true)}
                aria-hidden={!creerPose || undefined}
                tabIndex={creerPose ? 0 : -1}
                className="border-2 border-dashed flex flex-col items-center justify-center gap-2 text-[#7d53b2] hover:bg-purple-50 cursor-pointer overflow-hidden"
                style={{
                  borderColor: "#E9D5FF",
                  width: creerPose ? "100%" : 150,
                  height: creerPose ? 170 : 150,
                  borderRadius: creerPose ? 28 : 24,
                  opacity: creerPose ? 1 : 0,
                  transition:
                    "width 650ms cubic-bezier(0.16,1,0.3,1), height 650ms cubic-bezier(0.16,1,0.3,1), border-radius 650ms ease, opacity 300ms ease",
                }}
              >
                <Plus size={32} />
                <span className="font-bold whitespace-nowrap">Créer mon Fil Rouge</span>
              </button>
            </div>
          </>
        )}
      </div>
    </main>
      <Footer />
    </div>
  );
}

// Éditeur d'un Fil Rouge (création ou modification), à la forme de la carte Fil Rouge (FilRougeClaire) :
// - à gauche, verre violet : titre, objectif (obligatoire) et les jeux encore disponibles (« Choisis tes étapes ») ;
// - à droite : numéros manuscrits violets (FilRougePurple1 à 5.svg, selon le nombre d'étapes) au-dessus des étapes
//   dans leur ordre, flèches ◁ ▷ pour changer l'ordre (ou glisser-déposer), « SOREA » à la verticale, Annuler /
//   Enregistrer. Sans étape, la partie droite reste vide (SOREA et les boutons seulement).
// Un jeu cliqué glisse d'un côté à l'autre : il n'est jamais des deux côtés à la fois (pas de doublon).
function FilRougeEditor({
  initial,
  onCancel,
  onSave,
}: {
  initial: FilRougeItem;
  onCancel: () => void;
  onSave: (item: FilRougeItem) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [objectif, setObjectif] = useState(initial.objectif || "");
  const [steps, setSteps] = useState<string[]>(initial.steps);
  // Point de départ de chaque jeu (Miroir, Photo, Roue) : gardé même si le jeu est retiré puis remis
  const [reglages, setReglages] = useState<ReglagesJeux>(() => reglagesDe(initial));
  const changerReglage = (cle: string, reglage: ReglageJeu | undefined) =>
    setReglages((prev) => {
      const suivants = { ...prev };
      if (reglage) suivants[cle] = reglage;
      else delete suivants[cle];
      return suivants;
    });
  const disponibles = allFeatures.filter((f) => !steps.includes(f.key));
  const pret = title.trim() !== "" && objectif.trim() !== "" && steps.length > 0;
  const manque = !title.trim()
    ? "Donne un titre à ton Fil Rouge"
    : !objectif.trim()
      ? "Écris l’objectif souhaité"
      : steps.length === 0
        ? "Choisis au moins une étape"
        : "";

  // Glissement d'un jeu d'un côté à l'autre : position de départ notée au clic, puis le jeu arrivé de l'autre côté
  // part de là et glisse jusqu'à sa place (et les autres étapes glissent vers leur nouvelle place)
  const departRef = useRef<Map<string, DOMRect>>(new Map());
  const editeurRef = useRef<HTMLDivElement>(null);
  const noterPositions = () => {
    const positions = new Map<string, DOMRect>();
    editeurRef.current?.querySelectorAll<HTMLElement>("[data-jeu]").forEach((el) => {
      positions.set(el.dataset.jeu!, el.getBoundingClientRect());
    });
    departRef.current = positions;
  };
  React.useLayoutEffect(() => {
    const depart = departRef.current;
    if (depart.size === 0) return;
    departRef.current = new Map();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    editeurRef.current?.querySelectorAll<HTMLElement>("[data-jeu]").forEach((el) => {
      const avant = depart.get(el.dataset.jeu!);
      if (!avant) return;
      const apres = el.getBoundingClientRect();
      const dx = avant.left + avant.width / 2 - (apres.left + apres.width / 2);
      const dy = avant.top + avant.height / 2 - (apres.top + apres.height / 2);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
        duration: 450,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      });
    });
  }, [steps]);

  const ajouter = (key: string) => {
    noterPositions();
    setSteps((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };
  const retirer = (key: string) => {
    noterPositions();
    setSteps((prev) => prev.filter((k) => k !== key));
  };
  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    noterPositions();
    setSteps((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  // Glisser-déposer pour changer l'ordre (en plus des flèches)
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);
  const handleDragEnd = () => {
    if (dragItem.current !== null && dragOverItem.current !== null && dragItem.current !== dragOverItem.current) {
      const newSteps = [...steps];
      const [deplace] = newSteps.splice(dragItem.current, 1);
      newSteps.splice(dragOverItem.current, 0, deplace);
      noterPositions();
      setSteps(newSteps);
    }
    dragItem.current = null;
    dragOverItem.current = null;
  };

  const numeros = steps.length >= 1 && steps.length <= 5 ? `/image_Design-SOREA/FilRougePurple${steps.length}.svg` : null;
  const champ =
    "w-full border border-SOREA-V1/40 bg-white/85 text-gray-800 placeholder:text-[var(--color-Gris1-SOREA)] rounded-xl px-4 py-2.5 focus:outline-none focus:border-SOREA-V1 focus:ring-2 focus:ring-purple-200";

  return (
    <div
      ref={editeurRef}
      className="relative w-full flex flex-col md:flex-row shadow-lg"
      style={{ backgroundColor: "var(--color-Blanc-Violet)", borderRadius: 20, minHeight: 300, border: "1px solid var(--color-SOREA-V1)", maxWidth: 960, marginInline: "auto" }}
    >
      {/* Deux halos doux derrière le verre, comme sur les cartes Fil Rouge : bleu en haut à gauche, violet en bas
          (rognés aux coins de la carte) */}
      <span aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none" style={{ borderRadius: 20 }}>
        <span
          className="absolute"
          style={{ left: -70, top: -80, width: 280, height: 280, borderRadius: "50%", background: "radial-gradient(circle, rgba(96,150,255,0.32) 0%, rgba(96,150,255,0) 70%)" }}
        />
        <span
          className="absolute"
          style={{ left: 200, bottom: -110, width: 260, height: 260, borderRadius: "50%", background: "radial-gradient(circle, rgba(139,71,255,0.24) 0%, rgba(139,71,255,0) 70%)" }}
        />
      </span>

      {/* PARTIE GAUCHE : verre violet, comme la carte Fil Rouge */}
      <div
        className="relative flex flex-col gap-4 md:shrink-0"
        style={{
          padding: "28px",
          backdropFilter: "blur(14px) saturate(140%)",
          WebkitBackdropFilter: "blur(14px) saturate(140%)",
          background: "linear-gradient(135deg, rgba(127,77,197,0.26) 0%, rgba(127,77,197,0.2) 45%, rgba(127,77,197,0.16) 100%)",
          borderRight: "1px solid rgba(127,77,197,0.25)",
          boxShadow: "inset 1px 1px 0 rgba(255,255,255,0.7), inset -1px -1px 0 rgba(127,77,197,0.08), inset 0 0 40px rgba(255,255,255,0.25)",
          flexBasis: "min(390px, 42%)",
          borderRadius: "20px 0 0 20px",
        }}
      >
        <h3 className="text-2xl font-bold text-[var(--color-SOREA-V1)]" style={{ fontFamily: "Boska, serif" }}>
          {initial.title ? "Modifier le Fil Rouge" : "Nouveau Fil Rouge"}
        </h3>
        <div className="flex flex-col gap-1">
          <input
            type="text"
            value={title}
            onChange={(e) => { if (e.target.value.replace(/\s/g, "").length <= 20) setTitle(e.target.value); }}
            placeholder="Titre du Fil Rouge"
            aria-label="Titre du Fil Rouge"
            className={champ}
          />
          <span className="self-end text-xs text-gray-500 font-medium">
            <span className={title.replace(/\s/g, "").length >= 10 ? "text-[var(--color-SOREA-Red)] font-bold" : ""}>
              {title.replace(/\s/g, "").length}
            </span>
            /20
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <input
            type="text"
            value={objectif}
            onChange={(e) => { if (e.target.value.replace(/\s/g, "").length <= 30) setObjectif(e.target.value); }}
            placeholder="Objectif souhaité"
            aria-label="Objectif souhaité"
            required
            className={champ}
          />
          <span className="self-end text-xs text-gray-500 font-medium">
            <span className={objectif.replace(/\s/g, "").length >= 20 ? "text-[var(--color-SOREA-Red)] font-bold" : ""}>
              {objectif.replace(/\s/g, "").length}
            </span>
            /30
          </span>
        </div>

        <div>
          <p className="text-sm font-semibold text-[var(--color-SOREA-V1)] mb-2">Choisis tes étapes</p>
          <div className="flex gap-3 flex-wrap" style={{ minHeight: 64 }}>
            {disponibles.map((f) => (
              <button
                key={f.key}
                type="button"
                data-jeu={f.key}
                onClick={() => ajouter(f.key)}
                title={`Ajouter « ${NOM_JEU[f.key] ?? f.alt} »`}
                aria-label={`Ajouter l'étape ${NOM_JEU[f.key] ?? f.alt}`}
                className="w-16 h-16 p-2 rounded-xl border border-SOREA-V1/30 bg-white/80 hover:bg-white hover:border-SOREA-V1 hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <div className="relative w-full h-full pointer-events-none">
                  <Image src={f.src} alt="" fill sizes="48px" className="object-contain" draggable={false} />
                </div>
              </button>
            ))}
            {disponibles.length === 0 && (
              <p className="text-sm italic text-[var(--color-Gris1-SOREA)] self-center">Toutes les étapes sont dans ton Fil Rouge.</p>
            )}
          </div>
        </div>
      </div>

      {/* PARTIE DROITE : les étapes dans l'ordre, sous les numéros violets */}
      <div className="relative flex-1 flex flex-col" style={{ padding: "24px 52px 20px 20px", minHeight: 300 }}>
        <span
          aria-hidden="true"
          className="absolute uppercase"
          style={{
            top: 20,
            right: 16,
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            letterSpacing: "0.35em",
            fontSize: 16,
            color: "var(--color-SOREA-V1)",
            opacity: 0.85,
          }}
        >
          SOREA
        </span>

        <div className="flex-1 flex flex-col items-center justify-center">
          {steps.length > 0 && (
            <div className="w-full flex flex-col items-center" style={{ maxWidth: 500 }}>
              {numeros && <img src={numeros} alt="" className="object-contain" style={{ width: "82%", maxHeight: 44 }} />}
              <div
                className="w-full grid items-start gap-x-2 mt-2"
                style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
              >
                {steps.map((key, index) => {
                  const jeu = getFeature(key);
                  const nom = NOM_JEU[key] ?? jeu.alt;
                  return (
                    <div
                      key={key}
                      data-jeu={key}
                      draggable
                      onDragStart={() => (dragItem.current = index)}
                      onDragEnter={() => (dragOverItem.current = index)}
                      onDragEnd={handleDragEnd}
                      onDragOver={(e) => e.preventDefault()}
                      className="flex flex-col items-center gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => retirer(key)}
                        title={`Retirer « ${nom} » (glisser pour changer l'ordre)`}
                        aria-label={`Retirer l'étape ${nom}`}
                        className="group relative w-[72px] h-[72px] p-2 rounded-xl border border-SOREA-V1/25 bg-white hover:border-[var(--color-SOREA-R1)] cursor-grab active:cursor-grabbing transition-colors"
                      >
                        <div className="relative w-full h-full pointer-events-none">
                          <Image src={jeu.src} alt="" fill sizes="56px" className="object-contain drop-shadow-md" draggable={false} />
                        </div>
                        <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[var(--color-SOREA-R1)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                          <X size={12} />
                        </span>
                      </button>
                      <span className="text-xs text-center leading-tight text-SOREA-V1">{nom}</span>
                      {jeuReglable(key) && (
                        <ReglageJeuFilRouge cle={key} nom={nom} reglage={reglages[key]} onChange={(r) => changerReglage(key, r)} />
                      )}
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => moveStep(index, -1)}
                          disabled={index === 0}
                          aria-label={`Avancer « ${nom} » d'une place`}
                          className="text-SOREA-V1 hover:text-[var(--color-SOREA-V1)] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        >
                          ◁
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStep(index, 1)}
                          disabled={index === steps.length - 1}
                          aria-label={`Reculer « ${nom} » d'une place`}
                          className="text-SOREA-V1 hover:text-[var(--color-SOREA-V1)] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        >
                          ▷
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end items-center gap-3 mt-4">
          {!pret && <span className="text-xs italic text-[var(--color-Gris1-SOREA)] mr-auto">{manque}</span>}
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2 rounded-full border border-SOREA-V1/40 text-SOREA-V1 hover:bg-purple-50 transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() =>
              pret &&
              onSave({
                ...initial,
                title: title.trim(),
                objectif: objectif.trim(),
                steps,
                // Réglages des seuls jeux gardés dans la routine
                reglages: Object.fromEntries(Object.entries(reglages).filter(([cle]) => steps.includes(cle))),
              })
            }
            disabled={!pret}
            className="bg-SOREA-V1 text-white font-bold px-6 py-2 rounded-full disabled:opacity-40 hover:shadow-md transition-all cursor-pointer disabled:cursor-default"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
