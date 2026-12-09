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
import FilRougeVedette from "../../components/FilRougeVedette";
import StreakTracker from "../../components/StreakTracker";
import AideFilRouge from "../../components/AideFilRouge";
import {
  EVENEMENT_PARCOURS,
  annulerParcours,
  annulerParcoursLibre,
  etatEngagement,
  etoileBloquee,
  filRougeEngage,
  filRougeProtege,
  lancerLibre,
  type EtatEngagement,
} from "../../lib/parcoursFilRouge";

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
            <h2 id="engagement-titre" className="text-2xl font-bold text-[#592592]">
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
                className="flex-1 rounded-2xl border border-[#8B47FF] text-[#8B47FF] font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmerEngagement}
                className="flex-1 rounded-2xl bg-[#8B47FF] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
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
      {/* xl:px-[240px] : place pour le streak flottant à gauche (210 px), contenu toujours centré */}
      <main className="flex-1 mx-auto w-full max-w-[1200px] px-4 xl:px-[240px] pb-10" style={{ paddingTop: 110 }} /* sous la navbar fixe (78 px) */>
      {/* Titre et icône d'aide (explication du Fil Rouge) à sa droite */}
      <div className="flex items-center justify-center mb-12">
        <h1 className="text-3xl md:text-4xl font-bold" style={{ color: "#212121" }}>Ta Routine, ton Fil Rouge</h1>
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
                    // « Je me lance ! » joue librement (sans tâche, sans témoin, sans série)
                    <FilRougeClaire
                      item={item}
                      onFavori={() => handleToggleFavori(item.id)}
                      coinHautDroit={
                        <MenuFilRouge
                          libelleLancer={item.steps.length > 0 ? "Je me lance !" : undefined}
                          onLancer={() => {
                            const lien = lancerLibre(item);
                            if (lien) router.push(lien);
                          }}
                          onDelete={() => handleDelete(item.id)}
                          onEdit={() => !filRougeProtege(item.id, "modifier", () => setEditingId(item.id)) && setEditingId(item.id)}
                          fondBouton="rgba(255,255,255,0.75)"
                          couleurBouton="#7F4DC5"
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
                width: 150,
                height: 150,
                borderRadius: 24,
                borderColor: "#D8B4FE",
                backgroundColor: "#FAF5FF",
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

  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  const toggleStep = (key: string) => {
    setSteps((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    setSteps((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return next;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleDragStart = (index: number) => {
    dragItem.current = index;
  };

  const handleDragEnter = (index: number) => {
    dragOverItem.current = index;
  };

  const handleDragEnd = () => {
    if (dragItem.current !== null && dragOverItem.current !== null && dragItem.current !== dragOverItem.current) {
      const newSteps = [...steps];
      const draggedItemContent = newSteps[dragItem.current];
      newSteps.splice(dragItem.current, 1);
      newSteps.splice(dragOverItem.current, 0, draggedItemContent);
      setSteps(newSteps);
    }
    dragItem.current = null;
    dragOverItem.current = null;
  };

  return (
    <div className="bg-white rounded-[28px] border-2 border-[#8B47FF]/30 shadow-lg p-8">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-bold text-[#592592]">{initial.title ? "Modifier le Fil Rouge" : "Nouveau Fil Rouge"}</h3>
        <button onClick={onCancel} className="p-1 rounded-full hover:bg-purple-50 text-gray-400 transition-colors">
          <X size={20} />
        </button>
      </div>

      <div className="flex flex-col gap-4 mb-6">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titre du Fil Rouge"
          className="border border-purple-300 bg-white text-gray-800 placeholder:text-gray-500 rounded-xl px-4 py-2 focus:outline-none focus:border-[#8B47FF] focus:ring-2 focus:ring-purple-200"
        />
        <input
          type="text"
          value={objectif}
          onChange={(e) => setObjectif(e.target.value)}
          placeholder="Objectif souhaité (optionnel)"
          className="border border-purple-300 bg-white text-gray-800 placeholder:text-gray-500 rounded-xl px-4 py-2 focus:outline-none focus:border-[#8B47FF] focus:ring-2 focus:ring-purple-200"
        />
      </div>

      <p className="text-sm font-semibold text-[#592592] mb-2">Choisis tes étapes en cliquant dessus :</p>
      <div className="flex gap-3 flex-wrap mb-8">
        {allFeatures.map((f) => (
          <button
            key={f.key}
            onClick={() => toggleStep(f.key)}
            className={`p-2 rounded-xl border transition-colors ${
              steps.includes(f.key) ? "border-[#8B47FF] bg-purple-50" : "border-purple-100 hover:bg-purple-50"
            }`}
          >
            <div className="relative w-10 h-10 pointer-events-none">
              <Image src={f.src} alt={f.alt} fill sizes="40px" className="object-contain" draggable={false} />
            </div>
          </button>
        ))}
      </div>

      {steps.length > 0 && (
        <div className="mb-6">
          <p className="text-sm text-gray-400 italic mb-4 font-medium text-center">
            Maintenez et glissez les icônes ci-dessous ou utilisez les flèches pour changer leur ordre.
          </p>
          <div className="flex items-center justify-center gap-4 flex-wrap">
            {steps.map((key, index) => {
              const feature = getFeature(key);
              return (
                <div
                  key={key}
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragEnter={() => handleDragEnter(index)}
                  onDragEnd={handleDragEnd}
                  onDragOver={(e) => e.preventDefault()}
                  className="cursor-grab active:cursor-grabbing flex flex-col items-center gap-1 hover:scale-105 transition-transform"
                  title="Glisser pour réorganiser"
                >
                  <div className="relative w-10 h-10 pointer-events-none">
                    <Image src={feature.src} alt={feature.alt} fill sizes="40px" className="object-contain" draggable={false} />
                  </div>
                  <div className="flex gap-2 mt-1">
                    <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); moveStep(index, -1); }} 
                      className="text-xs text-[#8B47FF] hover:text-purple-700 font-bold px-1"
                    >
                      ◀
                    </button>
                    <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); moveStep(index, 1); }} 
                      className="text-xs text-[#8B47FF] hover:text-purple-700 font-bold px-1"
                    >
                      ▶
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-3 mt-4">
        <button onClick={onCancel} className="px-5 py-2 rounded-full text-gray-500 hover:bg-gray-50 transition-colors">
          Annuler
        </button>
        <button
          onClick={() => onSave({ ...initial, title, objectif, steps })}
          disabled={!title || steps.length === 0}
          className="bg-[#8B47FF] text-white font-bold px-6 py-2 rounded-full disabled:opacity-40 hover:shadow-md transition-all"
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}