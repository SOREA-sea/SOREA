"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const VIOLET = "var(--color-SOREA-V1)";
const VIOLET_FONCE = "var(--color-SOREA-V1)";

// Un bloc « menu déroulant » : titre violet centré et cliquable ; son texte s'ouvre et se ferme au clic
function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <section className="border-t border-purple-100">
      <button
        type="button"
        onClick={() => setOuvert((v) => !v)}
        aria-expanded={ouvert}
        className="w-full flex items-center justify-center gap-2 py-3 cursor-pointer"
      >
        <h3 className="text-lg font-bold text-center" style={{ color: VIOLET }}>
          {titre}
        </h3>
        <span
          aria-hidden
          className="text-xs transition-transform duration-200"
          style={{ color: VIOLET, transform: ouvert ? "rotate(180deg)" : "none" }}
        >
          ▼
        </span>
      </button>
      {ouvert && <div className="text-sm text-gray-700 leading-relaxed pb-4">{children}</div>}
    </section>
  );
}

// Icône d'aide à droite du titre de /fil_rouge : explique ce qu'est un Fil Rouge, son lien avec SOREA,
// ce qui le différencie d'une to-do list, pourquoi l'utiliser et les règles de la série (streak).
export default function AideFilRouge() {
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOuvert(false);
    };
    window.addEventListener("keydown", surTouche, true);
    return () => window.removeEventListener("keydown", surTouche, true);
  }, [ouvert]);

  const section = (titre: string, contenu: React.ReactNode) => (
    <Bloc titre={titre}>{contenu}</Bloc>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        title="C'est quoi, un Fil Rouge ?"
        aria-label="Aide : c'est quoi, un Fil Rouge ?"
        className="shrink-0 cursor-pointer transition-transform hover:scale-110"
        style={{ marginLeft: 14 }}
      >
        <img src="/image_icone/Help.svg" alt="" className="object-contain" style={{ width: 24, height: 24 }} />
      </button>

      {ouvert &&
        createPortal(
          <div
            className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            style={{ zIndex: 1000 }}
            onClick={() => setOuvert(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="aide-fil-rouge-titre"
          >
            <div
              className="bg-white w-full max-w-2xl rounded-3xl border border-purple-100 shadow-2xl relative flex flex-col text-left"
              style={{ maxHeight: "88vh" }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setOuvert(false)}
                aria-label="Fermer"
                className="absolute top-4 right-5 text-2xl leading-none text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                ×
              </button>

              <div className="overflow-y-auto" style={{ padding: "36px 40px 22px" }}>
              <div className="flex items-center gap-3">
                <img src="/image_icone/FilRouge123Bold.svg" alt="" className="object-contain" style={{ width: 58, height: 38 }} />
                <h2 id="aide-fil-rouge-titre" className="text-3xl font-black" style={{ color: VIOLET_FONCE }}>
                  C&apos;est quoi, un Fil Rouge ?
                </h2>
              </div>

              <p className="mt-5 text-sm text-gray-700 leading-relaxed">
                À l&apos;origine, un fil rouge, c&apos;est ce lien invisible qui traverse toute une histoire et la tient
                d&apos;un bout à l&apos;autre, sans jamais se rompre. Ici, c&apos;est le tien : le fil que tu déroules
                jour après jour, celui qui relie tes petits rituels et te ramène, chaque matin, à l&apos;essentiel. Chaque
                jeu que tu enfiles est une perle de plus sur ce fil, et au bout du chemin, c&apos;est une évidence :{" "}
                <strong style={{ color: VIOLET }}>tu es la perle de ton fil rouge.</strong>
              </p>

              {section(
                "Ton parcours SOREA",
                <p>
                  Un Fil Rouge, c&apos;est un enchaînement de jeux SOREA (Miroir, Visualise-toi, Spinner…) que tu choisis
                  dans l&apos;ordre qui te ressemble, pour un objectif précis. Il relie les outils de SOREA entre eux : au lieu
                  de les tester au hasard, tu suis chaque jour <strong>ton</strong> parcours, celui qui prend soin de toi,
                  de ton corps et de ton mental.
                </p>
              )}

              {section(
                "Pas une to-do list",
                <p>
                  Une to-do list, ce sont des tâches à cocher, une par une, sans lien entre elles. Le Fil Rouge, lui, est un
                  rituel : les jeux s&apos;enchaînent dans un ordre précis, chacun prépare le suivant, et ce qui compte,
                  c&apos;est d&apos;aller au bout du parcours, jour après jour. On ne coche pas, on avance.
                </p>
              )}

              {section(
                "Pourquoi l'utiliser ?",
                <p>
                  Parce que la régularité fait la différence. En revenant chaque jour sur ton Fil Rouge, tu installes une
                  routine qui te fait du bien, et ta série te montre tout le chemin parcouru.{" "}
                  <strong style={{ color: "var(--color-SOREA-R1)" }}>#renforcer_sa_discipline</strong>
                </p>
              )}

              {section(
                "Ton engagement de 7 jours",
                <ul className="flex flex-col gap-2 list-disc pl-5">
                  <li>
                    Choisis ton Fil Rouge favori avec l&apos;étoile, puis clique sur <strong>« Je m&apos;engage »</strong>{" "}
                    sur sa carte : tu t&apos;engages avec lui pour <strong>7 jours</strong>. Il s&apos;ajoute tout seul à
                    ton Quotidien : il est dans ta Todo-List chaque jour, avec ta progression du jour (par exemple{" "}
                    <strong style={{ color: "var(--color-SOREA-Red)" }}>1/3</strong>), et ton bouton devient « Continuer mon Fil Rouge ».
                  </li>
                  <li>
                    Pendant ces 7 jours, cette tâche ne se supprime pas et ne se retire pas, et ton favori ne change pas.
                  </li>
                  <li>
                    Tu peux toujours jouer à un autre Fil Rouge avec « Je me lance ! » : tu enchaînes ses jeux librement,
                    et il s&apos;ajoute à ta Todo-List du jour (tu peux ensuite le passer au Quotidien depuis le
                    calendrier), mais il ne compte pas dans ta série.
                  </li>
                  <li>
                    Le témoin en haut à droite (le symbole 123) t&apos;accompagne : il montre ton jour d&apos;engagement,
                    tes jeux du jour, et te permet de reprendre ton jeu.
                  </li>
                </ul>
              )}

              {section(
                "Les règles de ta série",
                <ul className="flex flex-col gap-2 list-disc pl-5">
                  <li>
                    Chaque jeu terminé est enregistré : si tu quittes en cours de route, tu retrouves le jeu où tu
                    t&apos;étais arrêtée.
                  </li>
                  <li>
                    Ta journée est validée, et ta série grandit, quand <strong>tous</strong> les jeux de ton Fil Rouge sont
                    terminés dans la journée.
                  </li>
                  <li>
                    Si minuit arrive avant la fin de ton Fil Rouge, la journée n&apos;est pas validée : ta série repart de
                    zéro, ton engagement s&apos;arrête et tu pourras en recommencer un.
                  </li>
                  <li>
                    Si tu modifies ton Fil Rouge pendant ton engagement, tout est annulé dès que tu enregistres : ton
                    engagement s&apos;arrête et ta série repart de zéro.
                  </li>
                  <li>Pas de joker : chaque jour compte.</li>
                </ul>
              )}

              {section(
                "Ta médaille, et après ?",
                <ul className="flex flex-col gap-2 list-disc pl-5">
                  <li>
                    Le 7e jour porte une médaille dans ton agenda Todo-List. Elle devient dorée quand tu valides ce dernier
                    jour : ta série de 7 jours est réussie, et la médaille reste dans ton agenda.
                  </li>
                  <li>
                    Tu choisis alors : <strong>continuer ta série</strong>{" "}avec le même Fil Rouge pour 7 nouveaux jours,
                    ou t&apos;arrêter et, si tu le veux, choisir un autre Fil Rouge.
                  </li>
                </ul>
              )}

              {section(
                "Besoin d'arrêter ?",
                <p>
                  Ouvre le témoin en haut à droite et choisis <strong>« Abandonner mon Fil Rouge du jour »</strong>. Ton
                  engagement s&apos;arrête : la tâche quitte ton Quotidien et la médaille du 7e jour disparaît. Tes jours
                  déjà validés restent, mais ta série repartira de zéro.
                </p>
              )}

              </div>

              <div className="shrink-0 border-t border-purple-100" style={{ padding: "14px 24px" }}>
                <p
                  className="text-center text-base font-bold rounded-2xl py-3 px-5"
                  style={{ color: VIOLET, backgroundColor: "rgba(127,77,197,0.1)" }}
                >
                  Engage-toi dès que tu te sens prête 🤗💜
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
