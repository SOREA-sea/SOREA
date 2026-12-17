"use client";

import { preparerJeuDuFilRouge } from "@/lib/reglagesFilRouge";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import {
  EVENEMENT_PARCOURS,
  EVENEMENT_RECOMMENCER_JEU,
  EVENEMENT_ETOILE_BLOQUEE,
  EVENEMENT_FIL_ROUGE_PROTEGE,
  EtatEngagement,
  JOURS_ENGAGEMENT,
  annulerParcours,
  arreterSerie,
  aujourdhuiTexte,
  continuerSerie,
  choisirCourant,
  lireCourant,
  sEngager,
  type ModeParcours,
  etatEngagement,
  serieAChoisir,
  ParcoursFilRouge as Parcours,
  cheminJeu,
  lienJeu,
  lireParcours,
  parcoursTermine,
  lireSerieRompue,
  oublierSerieRompue,
  type SerieRompue,
} from "@/lib/parcoursFilRouge";
import { NOM_JEU } from "@/components/FilRougeVedette";
import { getAllFilRouges } from "@/lib/favorites-store";
import { synchroniserFilRouge } from "@/lib/syncFilRouge";
import { synchroniserWS, verrouDuJour } from "@/lib/wheelSpinnerServeur";
import { EXTENSION_DROITE, EXTENSION_ECART, EXTENSION_HAUT, EXTENSION_TAILLE, useExtensionAmbianceVisible } from "@/components/ExtensionAmbiance";
import { synchroniserFuseau } from "@/lib/fuseauCompte";

const VIOLET = "var(--color-SOREA-V1)";
const nomJeu = (cle: string) => NOM_JEU[cle] ?? cle;

// libre : parcours joué librement (« Je me lance ! ») : pas de série, pas de journée validée
// « Jeu accompli » : à chaque jeu compté comme terminé (prochain : jeu suivant, absent pour le dernier jeu)
type Message =
  | { type: "accompli"; jeu: string; prochain?: string; termines: number; total: number; titre: string; libre: boolean }
  | { type: "fin"; titre: string; libre: boolean };

// Parcours Fil Rouge, sur toutes les pages (layout) :
// - témoin FilRouge123Bold sous la navbar à droite pendant l'engagement de 7 jours (pas en jeu libre) ;
// - félicitations quand un jeu est terminé (jeu suivant, ou Fil Rouge terminé ; journée validée si engagée) ;
// - avertissement si elle quitte la page du jeu de son Fil Rouge engagé avant de l'avoir terminé.
// « 7 décembre » (jour AAAA-MM-JJ)
const jourLisible = (jour: string) => {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(a, m - 1, j).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
};

// « 1 jeu terminé », « 2 jeux terminés » (0 et 1 : singulier)
const jeuxTermines = (n: number) => (n > 1 ? "jeux terminés" : "jeu terminé");

export default function ParcoursFilRouge() {
  const pathname = usePathname();
  const extensionAmbiance = useExtensionAmbianceVisible();
  const router = useRouter();
  const [parcours, setParcours] = useState<Parcours | null>(null); // parcours engagé du jour
  const [courant, setCourant] = useState<ModeParcours>("engage"); // parcours lancé en dernier
  const [engagement, setEngagement] = useState<EtatEngagement | null>(null);
  const [etoile, setEtoile] = useState<string | null>(null); // titre du Fil Rouge engagé (étoile bloquée)
  const [serieRompue, setSerieRompue] = useState<SerieRompue | null>(null); // série rompue, à annoncer une fois
  // Suppression ou modification du Fil Rouge engagé tentée pendant l'engagement
  const [protege, setProtege] = useState<{ titre: string; action: "supprimer" | "modifier"; suite?: () => void } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [departVers, setDepartVers] = useState<string | null>(null); // lien cliqué pendant un jeu en cours
  // Dernier état connu de chaque parcours (pour ne féliciter qu'une fois par jeu terminé)
  const dejaVu = useRef<Record<ModeParcours, string>>({ engage: "", libre: "" });
  const [menuOuvert, setMenuOuvert] = useState(false); // menu du témoin (reprendre / abandonner)
  const [confirmerAbandon, setConfirmerAbandon] = useState(false);
  // Série de 7 jours réussie : continuer (même Fil Rouge) ? Sinon, choisir un autre Fil Rouge ?
  const [choixSerie, setChoixSerie] = useState<null | "question" | "oui" | "autre">(null);
  const [debutNouvelleSerie, setDebutNouvelleSerie] = useState<string | null>(null);
  const temoinRef = useRef<HTMLDivElement>(null);

  // Lecture du parcours et réaction aux jeux terminés
  useEffect(() => {
    const lire = (premiereLecture: boolean) => {
      const e = etatEngagement(); // avant lireParcours : une série rompue efface aussi le parcours
      setEngagement(e);
      setSerieRompue(lireSerieRompue()); // notée par etatEngagement quand un jour a été manqué
      const p = lireParcours("engage");
      setParcours(p);
      setCourant(lireCourant());
      // Série de 7 jours réussie et pas encore de choix : on lui demande si elle continue
      // (pas redemandé dans la même visite si elle a fermé la fenêtre sans choisir)
      const demander = serieAChoisir(e) && !sessionStorage.getItem(`sorea_serie_reportee_${e!.fin}`);
      if (demander) setChoixSerie((c) => c ?? "question");
      (["engage", "libre"] as ModeParcours[]).forEach((mode) => {
        const q = mode === "engage" ? p : lireParcours("libre");
        const etat = q ? `${q.filRougeId}-${q.date}-${q.termines}` : "";
        const libre = mode === "libre";
        const avance = !premiereLecture && q && etat !== dejaVu.current[mode] && q.dernierJeuTermine && q.termines > 0;
        if (avance && !(!libre && demander && parcoursTermine(q))) {
          setMessage({
            type: "accompli",
            jeu: q.dernierJeuTermine!,
            prochain: parcoursTermine(q) ? undefined : q.etapes[q.termines],
            termines: q.termines,
            total: q.etapes.length,
            titre: q.titre,
            libre,
          });
        }
        dejaVu.current[mode] = etat;
      });
    };
    lire(true);
    // Fil Rouge enregistré en base (connectée) : relu au chargement, au retour sur l'onglet et au retour
    // d'internet (les changements faits hors connexion partent alors en premier)
    // (le Wheel-Spinner aussi : roue bloquée du jour, défi en attente et tirages suivent le compte)
    const synchro = () => {
      void synchroniserFilRouge();
      void synchroniserWS();
    };
    synchro();
    window.addEventListener("focus", synchro);
    window.addEventListener("online", synchro);
    // Données relues depuis la base : comme une première lecture (pas de « Bravo » pour un jeu déjà fait ailleurs)
    const maj = (ev?: Event) => lire(!!(ev as CustomEvent | undefined)?.detail?.synchro);
    window.addEventListener(EVENEMENT_PARCOURS, maj);
    window.addEventListener("storage", maj);
    const bloquerEtoile = (ev: Event) => setEtoile(String((ev as CustomEvent).detail ?? ""));
    window.addEventListener(EVENEMENT_ETOILE_BLOQUEE, bloquerEtoile);
    const proteger = (ev: Event) => setProtege((ev as CustomEvent).detail ?? null);
    window.addEventListener(EVENEMENT_FIL_ROUGE_PROTEGE, proteger);
    return () => {
      window.removeEventListener(EVENEMENT_PARCOURS, maj);
      window.removeEventListener("storage", maj);
      window.removeEventListener("focus", synchro);
      window.removeEventListener("online", synchro);
      window.removeEventListener(EVENEMENT_ETOILE_BLOQUEE, bloquerEtoile);
      window.removeEventListener(EVENEMENT_FIL_ROUGE_PROTEGE, proteger);
    };
  }, []);

  // Engagement en cours (7 jours) : le témoin reste affiché, même avant le Fil Rouge du jour
  const engage = engagement?.statut === "actif" ? engagement : null;
  const parcoursEngage = engage && parcours?.filRougeId === engage.filRougeId ? parcours : null;
  const etapesEngage = parcoursEngage?.etapes ?? getAllFilRouges().find((f) => f.id === engage?.filRougeId)?.steps ?? [];
  const terminesAujourdhui = parcoursEngage?.termines ?? 0;
  const jourValide = !!parcoursEngage && parcoursTermine(parcoursEngage);

  // « En plein dans le jeu » de son Fil Rouge engagé : sur la page du jeu à faire (pas en jeu libre)
  const etapeEnCours = parcoursEngage?.etapes[parcoursEngage.termines];
  const defiRoueAccepte = (() => {
    if (etapeEnCours !== "roue" || typeof window === "undefined") return false;
    try {
      return verrouDuJour(JSON.parse(localStorage.getItem("sorea_ws_bienetre_lock") || "null"));
    } catch {
      return false;
    }
  })();
  const dansLeJeu =
    !!parcoursEngage &&
    !jourValide &&
    courant === "engage" &&
    !defiRoueAccepte &&
    pathname === cheminJeu(parcoursEngage.etapes[parcoursEngage.termines]);

  // Quitter la page du jeu en cours : avertissement (liens du site, puis fermeture ou rechargement de l'onglet)
  useEffect(() => {
    if (!dansLeJeu) return;
    const surClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const lien = (e.target as HTMLElement | null)?.closest?.("a");
      if (!lien || lien.target === "_blank") return;
      const href = lien.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setDepartVers(url.pathname + url.search + url.hash);
    };
    const avantFermeture = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("click", surClic, true);
    window.addEventListener("beforeunload", avantFermeture);
    return () => {
      document.removeEventListener("click", surClic, true);
      window.removeEventListener("beforeunload", avantFermeture);
    };
  }, [dansLeJeu]);

  // Au chargement (ce composant est monté sur toutes les pages) : met en cache le fuseau enregistré du compte,
  // pour que « aujourd'hui » (streak, calendrier, Todo-List, Fil Rouge) se calcule sur ce fuseau et non sur l'appareil.
  useEffect(() => {
    synchroniserFuseau();
  }, []);

  // Menu du témoin : se ferme au clic ailleurs ou avec Échap
  useEffect(() => {
    if (!menuOuvert) return;
    const surClic = (e: MouseEvent) => {
      if (!temoinRef.current?.contains(e.target as Node)) setMenuOuvert(false);
    };
    const surTouche = (e: KeyboardEvent) => e.key === "Escape" && setMenuOuvert(false);
    document.addEventListener("mousedown", surClic);
    document.addEventListener("keydown", surTouche);
    return () => {
      document.removeEventListener("mousedown", surClic);
      document.removeEventListener("keydown", surTouche);
    };
  }, [menuOuvert]);

  const abandonner = () => {
    setConfirmerAbandon(false);
    setMenuOuvert(false);
    annulerParcours(); // plus de témoin, d'avertissement ni de suivi pour aujourd'hui
  };

  const partirQuandMeme = () => {
    if (!departVers) return;
    const destination = departVers;
    setDepartVers(null);
    router.push(destination);
  };

  const continuer = (cle: string, libre: boolean) => {
    setMessage(null);
    choisirCourant(libre ? "libre" : "engage");
    preparerJeuDuFilRouge(lireParcours(libre ? "libre" : "engage")?.filRougeId, cle); // ouvert sur son réglage
    router.push(lienJeu(cle));
  };

  // « Recommencer » : le même jeu repart du début (sur sa page : le jeu est prévenu ; ailleurs : on y va)
  const recommencer = (cle: string, libre: boolean) => {
    setMessage(null);
    choisirCourant(libre ? "libre" : "engage");
    if (pathname === cheminJeu(cle)) window.dispatchEvent(new CustomEvent(EVENEMENT_RECOMMENCER_JEU, { detail: cle }));
    else {
      preparerJeuDuFilRouge(lireParcours(libre ? "libre" : "engage")?.filRougeId, cle);
      router.push(lienJeu(cle));
    }
  };

  const fermerSerieRompue = () => {
    oublierSerieRompue();
    setSerieRompue(null);
  };

  const fenetre = (contenu: React.ReactNode, onFermer: () => void) =>
    createPortal(
      <div
        className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        style={{ zIndex: 100001 }} /* au-dessus de la projection plein écran de la Visualisation (99999) */
        onClick={onFermer}
        role="dialog"
        aria-modal="true"
      >
        <div
          className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-8 text-center relative"
          onClick={(e) => e.stopPropagation()}
        >
          {contenu}
        </div>
      </div>,
      document.body
    );

  const boutons = (principal: { texte: string; action: () => void }, secondaire: { texte: string; action: () => void }) => (
    <div className="flex gap-3 mt-7">
      <button
        type="button"
        onClick={secondaire.action}
        className="flex-1 rounded-2xl border border-[var(--color-SOREA-V1)] text-[var(--color-SOREA-V1)] font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
      >
        {secondaire.texte}
      </button>
      <button
        type="button"
        onClick={principal.action}
        className="flex-1 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
      >
        {principal.texte}
      </button>
    </div>
  );

  return (
    <>
      {/* Témoin du Fil Rouge, flottant sous la navbar à droite : pendant tout l'engagement (7 jours) seulement.
          Au clic : reprendre ou abandonner */}
      {engage && (() => {
        const titre = engage.titre;
        const etapes = etapesEngage;
        const faits = terminesAujourdhui;
        const prochain = etapes[faits];
        return (
          <div
            ref={temoinRef}
            className="fixed flex flex-col items-end"
            style={{
              top: EXTENSION_HAUT,
              // Extension du fond sonore installée : le témoin se met à sa gauche
              right: extensionAmbiance ? EXTENSION_DROITE + EXTENSION_TAILLE + EXTENSION_ECART : EXTENSION_DROITE,
              zIndex: 45,
            }}
          >
            <button
              type="button"
              onClick={() => setMenuOuvert((o) => !o)}
              title={`Fil Rouge : ${titre} (${faits}/${etapes.length} ${jeuxTermines(faits)} aujourd'hui)`}
              aria-label={`Fil Rouge : ${titre}, ${faits} ${jeuxTermines(faits)} sur ${etapes.length} aujourd'hui`}
              aria-haspopup="menu"
              aria-expanded={menuOuvert}
              className="flex items-center gap-2 rounded-full bg-white/90 backdrop-blur shadow-lg border border-purple-100 cursor-pointer hover:scale-105 transition-transform"
              style={{ padding: "6px 14px 6px 10px" }}
            >
              <img src="/image_icone/FilRouge123Bold.svg" alt="" className="object-contain" style={{ width: 46, height: 30 }} />
              <span className="text-sm font-bold" style={{ color: VIOLET }}>
                {faits}/{etapes.length}
              </span>
            </button>

            {menuOuvert && (
              <div
                role="menu"
                className="mt-2 bg-white rounded-2xl shadow-xl border border-purple-100 overflow-hidden text-left"
                style={{ width: 290 }}
              >
                <div className="px-4 pt-3 pb-2 border-b border-purple-50">
                  <p className="text-sm font-bold" style={{ color: "var(--color-SOREA-V1)" }}>{titre}</p>
                  <p className="text-xs font-semibold mt-0.5" style={{ color: "var(--color-SOREA-R1)" }}>
                    {`Jour ${engage.jour}/${JOURS_ENGAGEMENT} de ton engagement`}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {jourValide
                      ? "Fil Rouge du jour terminé ✓"
                      : `${faits}/${etapes.length} ${jeuxTermines(faits)} · prochain : ${prochain ? nomJeu(prochain) : "—"}`}
                  </p>
                </div>
                {!dansLeJeu && !jourValide && prochain && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOuvert(false);
                      const item = getAllFilRouges().find((f) => f.id === engage.filRougeId);
                      const lien = item ? sEngager(item) : lienJeu(prochain);
                      if (lien) router.push(lien);
                    }}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold hover:bg-purple-50 cursor-pointer"
                    style={{ color: VIOLET }}
                  >
                    Reprendre mon jeu
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOuvert(false);
                    setConfirmerAbandon(true);
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm font-semibold hover:bg-pink-50 cursor-pointer"
                  style={{ color: "var(--color-SOREA-Red)" }}
                >
                  Abandonner mon Fil Rouge du jour
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Confirmation de l'abandon */}
      {confirmerAbandon &&
        engage &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Abandonner ton Fil Rouge ?</h2>
            {/* Espaces insécables autour du titre : les guillemets restent collés au titre, sans espace perdue */}
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              {jourValide
                ? `Ton engagement dans « ${engage.titre} » sera annulé : la tâche du Quotidien et la médaille du 7e jour disparaissent.`
                : `Ton engagement dans « ${engage.titre} » sera annulé : les jeux déjà faits aujourd'hui, la tâche du Quotidien et la médaille du 7e jour disparaissent.`}
            </p>
            {/* Fil Rouge du jour déjà terminé : la journée est validée et le reste (elle compte si elle se réengage
                aujourd'hui) ; sinon, la journée ne sera pas validée */}
            {jourValide ? (
              <p className="text-sm font-semibold mt-3 leading-relaxed text-[var(--color-SOREA-V1)]">
                ✓ Ta journée d&apos;aujourd&apos;hui est déjà validée : elle reste acquise, même si tu abandonnes.
              </p>
            ) : (
              <p className="text-sm font-semibold mt-3 leading-relaxed" style={{ color: "var(--color-SOREA-R1)" }}>
                ⚠️ Ta journée ne sera pas validée : sans Fil Rouge terminé avant minuit, ta série repartira de zéro.
              </p>
            )}
            {boutons({ texte: "Continuer mon Fil Rouge", action: () => setConfirmerAbandon(false) }, { texte: "Abandonner", action: abandonner })}
          </>,
          () => setConfirmerAbandon(false)
        )}

      {/* Étoile (favori) touchée pendant un engagement : petit rappel en douceur */}
      {etoile !== null &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Ton Fil Rouge t&apos;accompagne 💜</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              {`Pendant ton engagement de ${JOURS_ENGAGEMENT} jours, ton favori reste « ${etoile} » : c'est le Fil Rouge que tu suis en ce moment.`}
            </p>
            <p className="text-xs text-gray-500 mt-3 leading-relaxed">
              Tu pourras choisir ton favori à la fin de ta série, ou après avoir utilisé « Abandonner » dans le témoin en haut
              à droite (le symbole 123).
            </p>
            <button
              type="button"
              onClick={() => setEtoile(null)}
              className="w-full mt-7 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
            >
              J&apos;ai compris
            </button>
          </>,
          () => setEtoile(null)
        )}

      {/* Série rompue (un jour passé sans Fil Rouge terminé) : un petit mot, une seule fois */}
      {serieRompue &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Ta série s&apos;est arrêtée 💜</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              {`Ton Fil Rouge « ${serieRompue.titre} » n'a pas été terminé le ${jourLisible(serieRompue.jour)} : ton engagement s'arrête et ta série repart de zéro.`}
            </p>
            <p className="text-xs text-gray-500 mt-3 leading-relaxed">
              Ce n&apos;est pas grave : chaque jour est une nouvelle chance. Tu peux t&apos;engager de nouveau quand tu veux, depuis « Ma Routine ».
            </p>
            <button
              type="button"
              onClick={fermerSerieRompue}
              className="w-full mt-7 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
            >
              J&apos;ai compris
            </button>
          </>,
          fermerSerieRompue
        )}

      {/* Fil Rouge engagé modifié pendant l'engagement : la modification enregistrée annule tout */}
      {protege?.action === "modifier" &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Modifier ton Fil Rouge ?</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              {`« ${protege.titre} » fait partie de ton engagement de ${JOURS_ENGAGEMENT} jours. Si tu enregistres une modification, tout est annulé : ton engagement et ton Fil Rouge du jour s'arrêtent, et ta série repart de zéro.`}
            </p>
            <p className="text-xs text-gray-500 mt-3 leading-relaxed">
              Tant que tu n&apos;enregistres pas, rien n&apos;est annulé.
            </p>
            {boutons(
              { texte: "Garder mon Fil Rouge", action: () => setProtege(null) },
              {
                texte: "Modifier quand même",
                action: () => {
                  const suite = protege.suite;
                  setProtege(null);
                  suite?.();
                },
              }
            )}
          </>,
          () => setProtege(null)
        )}

      {/* Fil Rouge engagé : pas supprimé pendant l'engagement (petit rappel en douceur) */}
      {protege?.action === "supprimer" &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Ton Fil Rouge t&apos;accompagne 💜</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              {`« ${protege.titre} » fait partie de ton engagement de ${JOURS_ENGAGEMENT} jours : il ne se supprime pas pendant ton engagement.`}
            </p>
            <p className="text-xs text-gray-500 mt-3 leading-relaxed">
              Pour arrêter ton Fil Rouge, utilise « Abandonner » dans le témoin en haut à droite (le symbole 123).
            </p>
            <button
              type="button"
              onClick={() => setProtege(null)}
              className="w-full mt-7 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
            >
              J&apos;ai compris
            </button>
          </>,
          () => setProtege(null)
        )}

      {/* Félicitations : jeu suivant, ou Fil Rouge terminé */}
      {message?.type === "accompli" &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Jeu accompli ✨</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              <strong style={{ color: VIOLET }}>{nomJeu(message.jeu)}</strong>
              {` : ${message.termines} jeu${message.termines > 1 ? "x" : ""} sur ${message.total} de ton Fil Rouge.`}
              {message.prochain ? (
                <>
                  {" Prochain jeu : "}
                  <strong style={{ color: VIOLET }}>{nomJeu(message.prochain)}</strong>.
                </>
              ) : (
                " C'était le dernier jeu !"
              )}
            </p>
            {!message.libre && message.prochain && (
              <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                Termine tout ton Fil Rouge avant minuit pour valider ta journée et garder ta série.
              </p>
            )}
            {boutons(
              {
                texte: "Suivant",
                action: () =>
                  message.prochain
                    ? continuer(message.prochain, message.libre)
                    : setMessage({ type: "fin", titre: message.titre, libre: message.libre }),
              },
              { texte: "Recommencer", action: () => recommencer(message.jeu, message.libre) }
            )}
          </>,
          () => setMessage(null)
        )}
      {message?.type === "fin" &&
        fenetre(
          <>
            <div className="text-5xl mb-3" aria-hidden="true">🎉</div>
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Fil Rouge terminé !</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              {message.libre
                ? `Tu as terminé tous les jeux de « ${message.titre} ». Bravo 💜`
                : `Tu as terminé tous les jeux de « ${message.titre} » : ta journée est validée et ta série grandit. Bravo pour ta discipline 💜`}
            </p>
            {boutons(
              {
                texte: "Ma Routine",
                action: () => {
                  setMessage(null);
                  router.push("/fil_rouge");
                },
              },
              { texte: "Fermer", action: () => setMessage(null) }
            )}
          </>,
          () => setMessage(null)
        )}

      {/* Série de 7 jours réussie : continuer ou non, puis (si non) choisir un autre Fil Rouge */}
      {choixSerie &&
        engagement &&
        fenetre(
          choixSerie === "question" ? (
            <>
              <img src="/image_icone/MedalYes.svg" alt="" className="mx-auto mb-3 object-contain" style={{ width: 64, height: 64 }} />
              <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Série de 7 jours réussie !</h2>
              <p className="text-sm text-gray-700 mt-4 leading-relaxed">
                {`Tu as suivi « ${engagement.titre} » ${JOURS_ENGAGEMENT} jours d'affilée : ta médaille est gagnée, bravo pour ta discipline 💜`}
              </p>
              <p className="text-sm font-semibold mt-4" style={{ color: VIOLET }}>
                {`Veux-tu continuer ta série avec ce Fil Rouge pour ${JOURS_ENGAGEMENT} nouveaux jours ?`}
              </p>
              {boutons(
                {
                  texte: "Oui, je continue",
                  action: () => {
                    setDebutNouvelleSerie(continuerSerie());
                    setChoixSerie("oui");
                  },
                },
                {
                  texte: "Non",
                  action: () => {
                    arreterSerie();
                    setChoixSerie("autre");
                  },
                }
              )}
            </>
          ) : choixSerie === "oui" ? (
            <>
              <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
              <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">C&apos;est reparti ! ✨</h2>
              <p className="text-sm text-gray-700 mt-4 leading-relaxed">
                {`Ta nouvelle série de ${JOURS_ENGAGEMENT} jours avec « ${engagement.titre} » commence ${
                  debutNouvelleSerie && debutNouvelleSerie > aujourdhuiTexte() ? "demain" : "aujourd'hui"
                }. Ton Fil Rouge reste dans ton Quotidien et une nouvelle médaille t'attend au bout.`}
              </p>
              <button
                type="button"
                onClick={() => setChoixSerie(null)}
                className="w-full mt-7 rounded-2xl bg-[var(--color-SOREA-V1)] text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
              >
                Super !
              </button>
            </>
          ) : (
            <>
              <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
              <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Choisir un autre Fil Rouge ?</h2>
              <p className="text-sm text-gray-700 mt-4 leading-relaxed">
                Ta médaille reste dans ton agenda. Tu peux choisir un nouveau Fil Rouge maintenant, ou plus tard, quand tu te
                sentiras prête 🤗💜
              </p>
              {boutons(
                {
                  texte: "Choisir un Fil Rouge",
                  action: () => {
                    setChoixSerie(null);
                    router.push("/fil_rouge");
                  },
                },
                { texte: "Pas maintenant", action: () => setChoixSerie(null) }
              )}
            </>
          ),
          () => {
            // Fermée sans choisir : redemandé à la prochaine visite
            if (choixSerie === "question") sessionStorage.setItem(`sorea_serie_reportee_${engagement.fin}`, "1");
            setChoixSerie(null);
          }
        )}

      {/* Avertissement : quitter le jeu en cours du Fil Rouge */}
      {departVers &&
        parcours &&
        fenetre(
          <>
            <img src="/image_icone/FilRouge123Bold.svg" alt="" className="mx-auto mb-4 object-contain" style={{ width: 70, height: 46 }} />
            <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Tu quittes ton jeu en cours</h2>
            <p className="text-sm text-gray-700 mt-4 leading-relaxed">
              Le jeu <strong style={{ color: VIOLET }}>{nomJeu(parcours.etapes[parcours.termines])}</strong>{" "}n&apos;est pas encore
              terminé. Pas d&apos;inquiétude : les jeux déjà faits sont gardés et tu pourras reprendre ici quand tu veux.
            </p>
            <p className="text-sm text-gray-500 mt-3 leading-relaxed">
              Pour valider ta journée et faire grandir ta série, il te suffit de terminer ta routine avant la fin de la journée 💜
            </p>
            {boutons({ texte: "Continuer mon jeu", action: () => setDepartVers(null) }, { texte: "Sortir, je reviendrai", action: partirQuandMeme })}
          </>,
          () => setDepartVers(null)
        )}
    </>
  );
}
