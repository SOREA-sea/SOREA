"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useAmbiance } from "@/components/AmbianceProvider";

// Interrupteur (même logique qu'une case à cocher, dessiné en pilule)
function Interrupteur({ id, actif, onChange, libelle }: { id: string; actif: boolean; onChange: (v: boolean) => void; libelle: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={libelle}
      onClick={() => onChange(!actif)}
      className="relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer"
      style={{ background: actif ? "var(--color-SOREA-V1)" : "#D1D5DB" }}
    >
      <span
        className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform"
        style={{ transform: actif ? "translateX(20px)" : "translateX(0)" }}
      />
    </button>
  );
}

// Rubrique « Fond sonore » de Mon compte : le mélange pluie, oiseaux et calme qui accompagne la membre sur le site
export default function RubriqueFondSonore() {
  const { fond, changerFond } = useAmbiance();
  const pct = Math.round(fond.volume * 100);

  return (
    <section id="fond-sonore" className="space-y-5 scroll-mt-24">
      <h2 className="text-2xl font-black section-title">Fond sonore</h2>

      <div className="glass-panel rounded-3xl p-8 space-y-6">
        <p className="text-sm text-foreground/60">
          Gouttes de pluie, chants d&apos;oiseaux et une musique calme t&apos;accompagnent pendant ta visite sur SOREA.
          Si ton navigateur bloque le son à l&apos;arrivée sur le site, il démarre dès ton premier clic.
        </p>

        {/* Activer / couper */}
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="fond-actif" className="flex items-center gap-3 font-semibold cursor-pointer">
            {fond.actif ? <Volume2 className="w-5 h-5 text-[var(--color-SOREA-V1)]" /> : <VolumeX className="w-5 h-5 text-gray-400" />}
            {fond.actif ? "Fond sonore activé" : "Fond sonore coupé"}
          </label>
          <Interrupteur id="fond-actif" actif={fond.actif} onChange={(v) => changerFond({ actif: v })} libelle="Fond sonore" />
        </div>

        {/* Volume */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="fond-volume" className="text-sm font-semibold text-foreground/70">Volume</label>
            <span className="text-sm font-bold text-[var(--color-SOREA-V1)]">{pct}%</span>
          </div>
          <input
            id="fond-volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={fond.volume}
            onChange={(e) => changerFond({ volume: parseFloat(e.target.value) })}
            className="w-full cursor-pointer accent-[var(--color-SOREA-V1)]"
          />
        </div>

        {/* Extension sous la navbar */}
        <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/40">
          <label htmlFor="fond-extension" className="cursor-pointer">
            <span className="font-semibold block">Extension du fond sonore</span>
            <span className="text-xs text-foreground/50 block mt-1">
              Un petit bouton sous le menu, en haut à droite, pour activer ou couper le son sans revenir ici.
            </span>
          </label>
          <Interrupteur
            id="fond-extension"
            actif={fond.extension}
            onChange={(v) => changerFond({ extension: v })}
            libelle="Extension du fond sonore"
          />
        </div>
      </div>
    </section>
  );
}
