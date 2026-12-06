import React from "react";
import { Check } from "lucide-react";

// Marque d'une carte de la Boutique déjà achetée (pellicule de la Visualisation, affirmation du Miroir) : elle est
// déjà dans l'album / la galerie, elle ne se met donc pas en favori depuis la Boutique et ne se paie pas deux fois.
export default function BadgeAchete({ grand = false }: { grand?: boolean }) {
  return (
    <span
      title="Déjà achetée : elle est dans ta collection"
      className={`inline-flex items-center gap-0.5 rounded-full bg-[#7F4DC5] text-white font-bold leading-none whitespace-nowrap ${
        grand ? "text-[11px] px-2 py-1" : "text-[9px] px-1.5 py-0.5"
      }`}
    >
      <Check className={grand ? "w-3 h-3" : "w-2.5 h-2.5"} strokeWidth={3} />
      Achetée
    </span>
  );
}

// Carte de la Boutique déjà achetée : sa copie est dans la collection (ou sa Corbeille), avec le même numéro et le
// même titre (le numéro seul ne suffit pas : les cartes de départ « 1 », « 2 »… ont des numéros de la Boutique)
export function estAchetee(carte: { id: string; title?: string }, collection: { id: string; title?: string }[]) {
  return collection.some((c) => c.id === carte.id && (c.title ?? "") === (carte.title ?? ""));
}
