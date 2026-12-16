"use client";

import React from "react";

// Tableau associant chaque image à son message personnalisé
const encouragementData = [
  { image: "/image_photo/Encouragement1.png", message: "Chaque petit défi compte. Tu avances déjà." },
  { image: "/image_photo/Encouragement2.png", message: "Prends un instant pour respirer et célébrer tes progrès." },
  { image: "/image_photo/Encouragement3.png", message: "Ta force intérieure est plus grande que tes obstacles." },
  { image: "/image_photo/Encouragement4.png", message: "Ose briller et faire résonner ta propre voix." },
  { image: "/image_photo/Encouragement5.png", message: "Un pas après l'autre, construis ton équilibre." },
  { image: "/image_photo/Encouragement6.png", message: "Accueille ta journée avec douceur et confiance." },
  { image: "/image_photo/Encouragement7.png", message: "Tu es capable de grandes choses, crois en ton potentiel." },
  { image: "/image_photo/Encouragement8.png", message: "Cultive la bienveillance envers toi-même aujourd'hui." },
  { image: "/image_photo/Encouragement9.png", message: "Tes efforts d'aujourd'hui façonnent ton bien-être de demain." },
  { image: "/image_photo/Encouragement10.png", message: "Laisse s'exprimer la magnifique énergie qui est en toi." },
  { image: "/image_photo/Encouragement11.png", message: "Chaque jour est une nouvelle chance d'évoluer." },
  { image: "/image_photo/Encouragement12.png", message: "Fie-toi à ton intuition pour avancer, pas à pas, vers ce qui te ressemble." },
  { image: "/image_photo/Encouragement13.png", message: "Entoure toi de bonnes personnes." },
];

export default function DailyEncouragement() {
  // Le jour (nombre de jours depuis le 1er janvier) est calculé côté serveur au fuseau enregistré du compte
  // (comme le Wheel-Spinner et le Fil Rouge), via /api/encouragement : la citation change au minuit de SON
  // fuseau, pas à celui de l'appareil. En attendant la réponse, on affiche la 1re citation (rendu stable, pas
  // de décalage d'hydratation). Non connectée : le serveur utilise Europe/Paris.
  const [jours, setJours] = React.useState<number | null>(null);
  React.useEffect(() => {
    let actif = true;
    fetch("/api/encouragement", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (actif && d && typeof d.jours === "number") setJours(d.jours); })
      .catch(() => {});
    return () => { actif = false; };
  }, []);

  const len = encouragementData.length;
  const index = jours === null ? 0 : ((jours % len) + len) % len;
  const currentItem = encouragementData[index];

  return (
    <section 
      className="relative w-full max-w-[1228px] h-[110px] mx-auto rounded-2xl overflow-hidden px-6 text-center bg-cover bg-center shadow-md transition-all duration-500 flex items-center justify-center"
      style={{ backgroundImage: `url('${currentItem.image}')` }}
    >
      <p 
        className={`relative z-10 text-xl font-bold text-white drop-shadow-sm px-6 py-2 ${currentItem.image.includes("Encouragement8.png") || currentItem.image.includes("Encouragement11.png") ? "bg-black/40 backdrop-blur-sm" : ""}`}
        style={
          currentItem.image.includes("Encouragement8.png") || currentItem.image.includes("Encouragement11.png")
            ? {
                WebkitMaskImage: "linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 15%, rgba(0,0,0,1) 85%, rgba(0,0,0,0) 100%)",
                maskImage: "linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 15%, rgba(0,0,0,1) 85%, rgba(0,0,0,0) 100%)",
              }
            : undefined
        }
      >
        {currentItem.message}
      </p>
    </section>
  );
}