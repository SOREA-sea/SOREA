"use client";

import InfoBulleBientot from "@/components/InfoBulleBientot";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import DailyEncouragement from "@/components/DailyEncouragement";
import { useRouter } from "next/navigation";
import {
  getFavoriFilRouge,
  FilRougeItem,
  getFavoriWheel,
  WheelCategory,
} from "../../lib/favorites-store";
import FilRougeVedette from "../../components/FilRougeVedette";
import AuthRequiredModal from "@/components/AuthRequiredModal";

const wheelDataConfig = {
  "bien-etre": {
    img: "/image_Design-SOREA/image_Wheel-Spinner/WS_BienEtre_Pastel.svg",
    title: "Cultive ta paix intérieure",
    desc: "Développe un bien-être durable en apprenant à mieux te connaître, à renforcer ton équilibre émotionnel et à cultiver des habitudes positives qui permettront de révéler ton plein potentiel.",
    href: "/Wheel-Spinner/BienEtre",
  },
  sport: {
    img: "/image_Design-SOREA/image_Wheel-Spinner/WS_Sport_Pastel.svg",
    title: "Active ton corps",
    desc: "Fait du mouvement ton allié du bien-être. Bouge à ton rythme, renforce ton corps et booste ton énergie pour révéler pleinement ton potentiel.",
    href: "/Wheel-Spinner/Sport",
  },
  nutrition: {
    img: "/image_Design-SOREA/image_Wheel-Spinner/WS_Nutrition_Pastel.svg",
    title: "Nourri ton équilibre",
    desc: "Écoute ton corps et adopte une alimentation bienveillante pour découvrir ce qui te fait du bien. Repère tes besoins, sans pression ni culpabilité.",
    href: "/Wheel-Spinner/Nutrition",
  },
};

export default function MiroirDesAffirmations() {
  const router = useRouter();

  const [favori, setFavori] = useState<FilRougeItem | null>(null);
  const [favoriWheel, setFavoriWheel] = useState<WheelCategory>("bien-etre");
  const [isLoaded, setIsLoaded] = useState(false);
  const [estConnecte, setEstConnecte] = useState<boolean | null>(null); // null = vérification en cours
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Même vérification que la Navbar : /api/auth/me
  useEffect(() => {
    let annule = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        return data.user ?? null;
      })
      .then((user) => {
        if (!annule) setEstConnecte(!!user);
      })
      .catch(() => {
        if (!annule) setEstConnecte(false);
      });
    return () => {
      annule = true;
    };
  }, []);

  // Clic sur un outil bien-être : sans connexion confirmée, on affiche la fenêtre au lieu d'ouvrir la page
  const protegerClic = (e: React.MouseEvent) => {
    if (estConnecte !== true) {
      e.preventDefault();
      setShowAuthModal(true);
    }
  };

  useEffect(() => {
    setFavori(getFavoriFilRouge());
    setFavoriWheel(getFavoriWheel());
    setIsLoaded(true);
  }, []);

  const currentWheelData =
    wheelDataConfig[favoriWheel] || wheelDataConfig["bien-etre"];

  const sections = [
    {
      img: "/image_Design-SOREA/miroir.svg",
      alt: "miroir",
      imgWidth: "280px",
      title: "Miroir mon beau miroir",
      href: "mirror/welcomemirror",
      description: (
        <>
          Affirme ta lumière intérieure face à un miroir virtuel.{" "}
          <span className="text-[var(--color-SOREA-V1)] font-semibold">
            Répète des phrases positives
          </span>
          pour reprogrammer ton for intérieur et renforcer ton estime de toi.
        </>
      ),
      decouverte: true, // ouvert sans compte : on découvre la page, les fonctionnalités demandent un compte
    },

    {
      img: "/image_Design-SOREA/Appareil_photo.svg",
      alt: "Visualisation de mes possibles",
      imgWidth: "280px",
      title: "Ma projection",
      href: "visualization/welcomevisualization",
      description: (
        <>
          Ajoute tes images inspirantes,{" "}
          <span className="text-[var(--color-SOREA-V1)] font-semibold">
            visualise toi et projette toi
          </span>{" "}
          vers ce que tu souhaite réaliser et vers la personne que tu souhaite
          incarner : voyages, projets, instants de gratitude…
        </>
      ),
      decouverte: true, // ouvert sans compte : on découvre la page, les fonctionnalités demandent un compte
    },
    {
      img: "/image_Design-SOREA/Carnet.svg",
      alt: "Carnet",
      imgWidth: "280px",
      title: "Mon jardin de gratitude",
      href: "/carnet",
      description: (
        <>
          Prends un instant pour toi, dépose tes pensées et cultive la gratitude
          au fil des jours. Écris tes ressentis,{" "}
          <span className="text-[var(--color-SOREA-V1)] font-semibold">
            célèbre les petits bonheurs
          </span>{" "}
          et apprécie chaque étape de ton cheminement.
        </>
      ),
      locked: true,
    },

    {
      img: "/image_Design-SOREA/Design_Respiration.png",
      alt: "Mon souffle, mon équilibre",
      imgWidth: "180px",
      title: "Mon souffle, mon équilibre",
      href: "/wim-hof",
      description: (
        <>
          Plonge dans une expérience de respiration consciente.
          <span className="text-[var(--color-SOREA-V1)] font-semibold"> Apaise toi, </span>
          retrouve ton équilibre intérieur et harmonise ton corps au rythme de
          ton cycle.
        </>
      ),
      locked: true,
    },

    // « Mon potentiel intérieur » : mis en commentaire
    /*
    {
      img: "/image_Design-SOREA/image_Wheel-Spinner/WS_BienEtreHead_Pastel.svg",
      alt: "Wheel-Spinner",
      imgWidth: "280px",
      title: "Mon potentiel intérieur",
      description: (
        <>
          Choisis ton défi bien-être parmi <span className="text-[var(--color-SOREA-V1)] font-semibold">plusieurs roues à thèmes</span> et retrouve calme et sérénité grâce aux défis qui te seront proposés. Chaque tirage est une nouvelle occasion de prendre soin de toi, à ton rythme.{" "}
        </>
      ),
    },
    */
  ];

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden">
      <link
        href="https://fonts.googleapis.com/css2?family=Inria+Sans:wght@400;700&display=swap"
        rel="stylesheet"
      />

      <div className="w-full max-w-[1440px] px-6 lg:px-[96px] mx-auto pb-[24px] gap-[50px] pt-8">
        <Navbar />
      </div>

      <main className="flex flex-col mx-auto w-full max-w-[1440px] px-6 lg:px-[96px] gap-[72px] py-12">
        {/*WS */}

        <section className="grid grid-cols-1 xl:grid-cols-[1fr_360px_1fr] items-center gap-12">
          <div className="flex flex-col items-start gap-7">
            <p className="text-[var(--color-SOREA-V1)] font-bold tracking-[0.32em] uppercase text-sm">
              Challenge SOREA
            </p>
            <h1 className="w-full text-left text-4xl lg:text-4xl font-bold tracking-[0.02em] text-black leading-tight">
              Mon potentiel intérieur
            </h1>
            <p className="text-[#4b3b5c] text-xl leading-relaxed max-w-[390px]">
              Relève des défis inspirants au fil des jours. Explore tes
              capacités et révèle progressivement la personne que tu souhaites
              devenir.
            </p>
            <Link href="/Wheel-Spinner">
              <button className="bg-SOREA-V1 text-white font-bold px-10 py-5 rounded-xl shadow-md transition-all duration-300 hover:scale-105 hover:shadow-xl tracking-[0.18em] uppercase cursor-pointer">
                Découvrir
              </button>
            </Link>
          </div>

          <div className="flex items-center justify-center">
            {isLoaded && (
              <img
                src={currentWheelData.img}
                alt="roue"
                style={{ width: "280px", display: "block" }}
              />
            )}
          </div>

          <Link
            href={currentWheelData.href}
            onClick={protegerClic}
            className="group block"
          >
            <article
              className="flex flex-col bg-white/60 border border-[var(--color-SOREA-V1)]/20 shadow-sm p-8 gap-5 transition-all duration-300 relative hover:scale-105 hover:shadow-xl max-md:hover:border-[var(--color-SOREA-V1)]/55"
            >
              {isLoaded && (
                <>
                  <h2 className="text-3xl font-bold text-black">
                    {currentWheelData.title}
                  </h2>
                  <p className="bg-[#F4EBFF] rounded-2xl p-5 text-[#4b3b5c] leading-relaxed">
                    {currentWheelData.desc}
                  </p>
                  <div className="text-right text-[var(--color-SOREA-V1)] font-bold tracking-wider pt-2">
                    Tourner →
                  </div>
                </>
              )}
            </article>
          </Link>
        </section>

        {/* MIROIR */}
        {/*
<section className="grid grid-cols-1 md:grid-cols-[auto_1fr] items-center gap-12">
          <div className="flex items-center justify-center">
            <img src="/image_Design-SOREA/miroir.svg" alt="Miroir affirmation" style={{ width: "280px", display: "block" }} />
          </div>
          <article
            className="flex flex-col border-2 border-[var(--color-SOREA-V1)] rounded-2xl p-8 gap-5"
            style={{ background: "radial-gradient(ellipse at center, var(--color-Rose-feature) 0%, #FFFFFF 100%)" }}
          >
          <div className="flex flex-col items-start gap-7">
            <p className="text-[var(--color-SOREA-V1)] font-bold tracking-[0.32em] uppercase text-sm">Challenge SOREA</p>
            <h1 className="text-6xl font-bold tracking-[0.08em] text-black">MON REFLET</h1>
            <p className="text-[#4b3b5c] text-xl leading-relaxed max-w-[390px]">
              Choisis ton défi bien-être du jour et avance avec douceur, une action après l&apos;autre.
            </p>
            <Link href='mirror/welcomemirror'>
              <button className="bg-SOREA-V1 text-white font-bold px-10 py-5 rounded-2xl shadow-md transition-all duration-300 hover:scale-105 hover:shadow-xl tracking-[0.18em] uppercase cursor-pointer">
                M'affirmer
              </button>
            </Link>
          </div>
          </article>

</section>*/}

        <section className="flex flex-col gap-8">
          <div className="text-center">
            <h2 className="text-4xl font-bold tracking-[0.16em] text-black">
              Défis bien-être
            </h2>
            <p className="mt-5 text-[var(--color-SOREA-V1)] font-bold tracking-[0.32em] uppercase text-sm">
              Offre-toi un moment rien que pour toi.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {sections.map((section, i) => (
              <Link
                key={i}
                href={section.locked ? "#" : section.href}
                onClick={(e) => {
                  if (section.locked) {
                    e.preventDefault();
                    return;
                  }
                  if (!section.decouverte) protegerClic(e);
                }}
                aria-label={`Ouvrir ${section.title}`}
                className={`group relative grid grid-cols-[96px_minmax(0,1fr)] lg:grid-cols-[120px_minmax(0,1fr)] items-center gap-4 bg-white/60 px-4 py-4 shadow-sm border border-[var(--color-SOREA-V1)]/20 transition-all duration-300 ${
                  section.locked
                    ? "cursor-default"
                    : "hover:scale-105 hover:shadow-xl max-md:hover:border-[var(--color-SOREA-V1)]/55"
                } focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-SOREA-V1)]/50 ${
                  sections.length % 2 === 1 && i === sections.length - 1
                    ? "md:col-span-2"
                    : ""
                }`}
              >
                {section.locked && (
                  <div className="absolute inset-0 bg-black/20 backdrop-grayscale backdrop-blur-[1px] z-20 flex flex-col items-center justify-center">
                    <img
                      src="/image_icone/ClosedPadlockWhite.svg"
                      alt="Cadenas"
                      className="w-10 h-10 drop-shadow-md"
                    />
                    <InfoBulleBientot />
                  </div>
                )}
                <div
                  className="flex-shrink-0 flex items-center justify-center"
                  style={{ width: "100%" }}
                >
                  <img
                    src={section.img}
                    alt={section.alt}
                    style={{
                      width: section.imgWidth,
                      maxWidth: "100%",
                      display: "block",
                    }}
                  />
                </div>

                <div className="flex flex-col items-center gap-4 min-w-0">
                  <h3 className="text-xl lg:text-2xl font-bold text-black text-center tracking-[0.12em]">
                    {section.title}
                  </h3>
                  <p className="w-full bg-[#F4EBFF] rounded-xl px-4 py-3 text-center text-black text-sm lg:text-base leading-relaxed">
                    {section.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-8">
          <div className="group relative bg-white/60 border border-[var(--color-SOREA-V1)]/20 shadow-sm overflow-hidden p-8 transition-all duration-300 hover:scale-105 hover:shadow-xl max-md:hover:border-[var(--color-SOREA-V1)]/55">
            <div className="text-center pb-6 mb-8 border-b border-[var(--color-SOREA-V1)]/15">
              <h2 className="text-4xl font-bold tracking-[0.16em] text-black">
                Mon Fil rouge
              </h2>
              <p className="mt-5 text-[var(--color-SOREA-V1)] font-bold tracking-[0.32em] uppercase text-sm">
                Ta routine douce, jour après jour.
              </p>
            </div>
            {isLoaded ? (
              favori ? (
                <div className="flex flex-col gap-6">
                  {/* Fil Rouge favori mis en avant (design « VOTRE FIL ROUGE SOREA ») */}
                  {/* Un clic ouvre le volet : « Je m'engage / Continuer mon Fil Rouge » (sans compte : « Connecte-toi
                    pour continuer ») et « Explorer les Fils Rouges » (/fil_rouge) */}
                  <FilRougeVedette item={favori} />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-6 py-10">
                  <p className="text-purple-300 italic">
                    Tu n&apos;as pas encore de Fil Rouge favori.
                  </p>
                  <button
                    onClick={() => router.push("/fil_rouge")}
                    className="flex items-center gap-2 bg-[var(--color-SOREA-V1)] text-white font-bold text-lg px-10 py-4 rounded-full shadow-lg shadow-purple-200 hover:-translate-y-1 transition-transform"
                  >
                    <Sparkles size={20} /> Découvrir
                  </button>
                </div>
              )
            ) : (
              <div className="py-10 text-center text-purple-400">
                Chargement de ton Fil Rouge...
              </div>
            )}
          </div>
        </section>
      </main>

      <div
        className="w-full py-20 relative z-10 flex justify-center"
        style={{
          background:
            "linear-gradient(to bottom, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 1) 20%, rgba(255, 255, 255, 1) 80%, rgba(255, 255, 255, 0) 100%)",
        }}
      >
        <div className="w-full max-w-[1228px] px-4 justify-center">
          <DailyEncouragement />
        </div>
      </div>

      <div className="w-full max-w-[1440px] px-6 lg:px-[96px] mx-auto">
        <Footer />
      </div>

      <AuthRequiredModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </div>
  );
}
