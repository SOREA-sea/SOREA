"use client"
import { useState } from "react";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CarnetC from "@/components/CarnetC";
import CarnetG from "@/components/CarnetG";

// Présentation des deux carnets (Challenge et Gratitude), en damier : un panneau coloré avec le carnet
// et son étiquette manuscrite, à côté d'un bloc de texte. Cliquer « Ouvrir mon carnet » ouvre le carnet.
export default function CarnetPage() {
    const [openCarnet, setOpenCarnet] = useState<string | null>(null);

    // Un carnet est ouvert : on l'affiche seul, centré.
    if (openCarnet === "carnet1" || openCarnet === "carnet2") {
        return (
            <div className="min-h-screen bg-[#f3eefb]">
                <Navbar />
                <div className="h-[78px]" aria-hidden />
                <main className="flex justify-center px-6 py-12">
                    {openCarnet === "carnet1"
                        ? <CarnetC onClose={() => setOpenCarnet(null)} />
                        : <CarnetG onClose={() => setOpenCarnet(null)} />}
                </main>
                <Footer />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white">
            <Navbar />
            <div className="h-[78px]" aria-hidden />

            {/* Bandeau titre */}
            <section className="w-full bg-[#D8CFF2] py-[72px] px-6 text-center">
                <h1 className="section-title text-4xl md:text-5xl font-bold text-[var(--text-Ecriture)] tracking-[0.06em] mb-5">MON CARNET</h1>
                <p className="text-xl text-[#3a3550] tracking-wide">Ouvre ton cœur, trace ton chemin et aligne toi à ta valeur</p>
            </section>

            {/* Les deux carnets, en damier, écarts de 100px */}
            <main className="w-full max-w-[1200px] mx-auto px-6 lg:px-[100px] py-[100px]">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-[100px] items-stretch">

                    {/* Ligne 1 — panneau cyan (carnet Challenge) */}
                    <div className="relative bg-[#C7EFE9] rounded-sm flex items-center justify-center min-h-[380px] p-10">
                        <span className="homemade-apple absolute top-10 left-8 text-[#6a18a4] text-xl">Choisi moi</span>
                        <Image src="/image_carnet/up-arrow 1.svg" alt="" width={60} height={60}
                               className="absolute top-[88px] left-10 rotate-[135deg]" />
                        <Image src="/image_carnet/carnet_1.svg" alt="Carnet Challenge" width={230} height={290}
                               className="drop-shadow-xl" />
                    </div>

                    {/* Ligne 1 — texte Carnet Challenge */}
                    <div className="flex flex-col justify-center gap-6 lg:pr-10">
                        <h2 className="section-title text-3xl md:text-4xl font-bold text-[var(--text-Ecriture)] tracking-[0.04em]">CARNET CHALLENGE</h2>
                        <p className="text-lg text-[#555] leading-relaxed max-w-[420px]">
                            Relève des défis personnels et suis ta progression au quotidien.
                        </p>
                        <div className="flex flex-col items-start gap-3">
                            <button onClick={() => setOpenCarnet("carnet1")}
                                    className="bg-SOREA-V1 text-white font-medium px-8 py-3.5 rounded-lg shadow-md hover:bg-[#6a18a4] transition-colors cursor-pointer">
                                Ouvrir mon carnet
                            </button>
                            <a href="/shop" className="text-SOREA-V1 font-medium hover:underline inline-flex items-center gap-2">
                                Aussi disponible en version physique <span aria-hidden>→</span>
                            </a>
                        </div>
                    </div>

                    {/* Ligne 2 — texte Carnet Gratitude */}
                    <div className="flex flex-col justify-center gap-6 lg:order-none order-2 lg:pr-10">
                        <h2 className="section-title text-3xl md:text-4xl font-bold text-[var(--text-Ecriture)] tracking-[0.04em]">CARNET GRATITUDE</h2>
                        <p className="text-lg text-[#555] leading-relaxed max-w-[420px]">
                            Note tes pensées, cultive la gratitude et nourris ton bien-être intérieur.
                        </p>
                        <div className="flex flex-col items-start gap-3">
                            <button onClick={() => setOpenCarnet("carnet2")}
                                    className="bg-SOREA-V1 text-white font-medium px-8 py-3.5 rounded-lg shadow-md hover:bg-[#6a18a4] transition-colors cursor-pointer">
                                Ouvrir mon carnet
                            </button>
                            <a href="/shop" className="text-SOREA-V1 font-medium hover:underline inline-flex items-center gap-2">
                                Aussi disponible en version physique <span aria-hidden>→</span>
                            </a>
                        </div>
                    </div>

                    {/* Ligne 2 — panneau rose (carnet Gratitude) */}
                    <div className="relative bg-[#F7D8E7] rounded-sm flex items-center justify-center min-h-[380px] p-10 lg:order-none order-1">
                        <span className="homemade-apple absolute top-10 right-8 text-[#6a18a4] text-xl">Plutôt moi !</span>
                        <Image src="/image_carnet/scribble 1.svg" alt="" width={70} height={70}
                               className="absolute top-[84px] right-10" />
                        <Image src="/image_carnet/carnet_2.svg" alt="Carnet Gratitude" width={230} height={290}
                               className="drop-shadow-xl" />
                    </div>
                </div>
            </main>

            <Footer />
        </div>
    );
}
