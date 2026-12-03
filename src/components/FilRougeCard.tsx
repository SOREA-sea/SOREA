"use client";

import React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Trash2, Pencil, Star, Play } from "lucide-react";
import { FilRougeItem, getFeature } from "../lib/favorites-store";
import { lancerLibre, sEngager } from "../lib/parcoursFilRouge";
import ZoneReservee from "./ZoneReservee";

interface Props {
  item: FilRougeItem;
  readOnly?: boolean;
  onDelete?: () => void;
  onEdit?: () => void;
  onToggleFavori?: () => void;
  engage?: boolean; // engagement de 7 jours en cours sur ce Fil Rouge
}

export default function FilRougeCard({ item, readOnly = false, onDelete, onEdit, onToggleFavori, engage = false }: Props) {
  const router = useRouter();

  // Favori : « Je m'engage » commence l'engagement de 7 jours (puis « Continuer mon Fil Rouge ») ;
  // les autres : « Je me lance ! », on joue librement (sans tâche, sans témoin, sans série)
  const libelle = item.favori ? (engage ? "Continuer mon Fil Rouge" : "Je m'engage") : "Je me lance !";

  const handlePlayDirect = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Reprend au jeu où on s'était arrêté aujourd'hui ; ?play=true : directement l'activité
    const lien = item.favori ? sEngager(item) : lancerLibre(item);
    if (lien) router.push(lien);
  };

  return (
    <div className="group relative bg-white rounded-[28px] border border-purple-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-8 hover:shadow-lg transition-shadow">
      {!readOnly && (
        <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-20">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onEdit?.();
            }}
            className="p-2 rounded-full bg-purple-50 hover:bg-purple-100 text-[#592592]"
            title="Modifier"
          >
            <Pencil size={16} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.();
            }}
            className="p-2 rounded-full bg-red-50 hover:bg-red-100 text-red-500"
            title="Supprimer"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavori?.();
        }}
        disabled={readOnly || item.favori}
        className="absolute top-4 left-4 p-2 rounded-full hover:bg-purple-50 z-20 disabled:cursor-default"
        title={item.favori ? "Fil Rouge favori" : "Mettre en favori"}
      >
        <Star size={20} className={item.favori ? "fill-[#8B47FF] text-[#8B47FF]" : "text-purple-200"} />
      </button>

      <h2 className="text-xl font-bold text-[#592592] text-center mb-8">{item.title || "Sans titre"}</h2>
      {/* Plus de streak par Fil Rouge : un seul streak pour tout le Fil Rouge, à droite de /fil_rouge */}

      <div className="flex items-center justify-center gap-2 flex-wrap">
        {item.steps.map((key, index) => {
          const feature = getFeature(key);
          return (
            <React.Fragment key={key}>
              {index > 0 && (
                <div
                  className="w-10 h-4 bg-contain bg-center bg-no-repeat opacity-60 shrink-0"
                  style={{ backgroundImage: "url('/image_icone/Fil-rouge.svg')" }}
                />
              )}
              <div className="relative shrink-0" style={{ width: feature.width, height: feature.height }}>
                <Image
                  src={feature.src}
                  alt={feature.alt}
                  fill
                  sizes={`${feature.width}px`}
                  className="object-contain drop-shadow-md"
                  draggable={false}
                />
              </div>
            </React.Fragment>
          );
        })}
        {item.steps.length === 0 && <span className="text-purple-300 italic text-sm">Aucune étape définie</span>}
      </div>

      <div className="flex items-center justify-between mt-8 min-h-[40px]">
        <div className="text-sm text-gray-500 italic">{item.objectif ? `Objectif : ${item.objectif}` : ""}</div>
        {/* Tous les Fils Rouges se jouent ; seul le favori, avec « Je m'engage », fait avancer le streak */}
        {/* « Je m'engage » / « Je me lance ! » : réservés aux comptes (sinon « Connecte-toi pour continuer ») */}
        {item.steps.length > 0 && (
          <ZoneReservee>
            <button
              onClick={handlePlayDirect}
              className="flex items-center gap-2 bg-[#7F4DC5] text-white font-bold text-sm px-5 py-2 rounded-full shadow hover:-translate-y-0.5 transition-transform z-20 ml-auto"
            >
              <Play size={14} /> {libelle}
            </button>
          </ZoneReservee>
        )}
      </div>
    </div>
  );
}