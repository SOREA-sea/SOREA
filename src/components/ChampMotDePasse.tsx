"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

// Champ mot de passe avec un œil : ouvert, le texte saisi est visible ; fermé, il est masqué
export default function ChampMotDePasse({ className = "", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative w-full">
      <input {...props} type={visible ? "text" : "password"} className={`${className} pr-14`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        aria-pressed={visible}
        title={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--color-Gris1-SOREA)] hover:text-[#6A18A4] transition-colors cursor-pointer"
      >
        {visible ? <EyeOff size={24} /> : <Eye size={24} />}
      </button>
    </div>
  );
}
