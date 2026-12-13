"use client";

import { useEffect, useRef, useState } from "react";

// Après l'inscription (ou une connexion refusée) : l'adresse e-mail doit être confirmée avec le lien reçu.
// « Renvoyer l'e-mail » : une fois par minute au plus (le serveur limite aussi).
const ATTENTE_RENVOI_S = 60;

export default function AttenteVerificationEmail({
  email,
  dejaEnvoye,
  onRetour,
}: {
  email: string;
  dejaEnvoye: boolean; // e-mail tout juste envoyé (inscription) : on attend une minute avant de proposer le renvoi
  onRetour: () => void;
}) {
  const [attente, setAttente] = useState(dejaEnvoye ? ATTENTE_RENVOI_S : 0);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ type: "succes" | "erreur"; texte: string } | null>(null);
  const panneau = useRef<HTMLDivElement>(null);

  // Le formulaire d'inscription est long : on remonte jusqu'au panneau
  useEffect(() => {
    panneau.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  useEffect(() => {
    if (attente <= 0) return;
    const minuteur = setTimeout(() => setAttente((s) => s - 1), 1000);
    return () => clearTimeout(minuteur);
  }, [attente]);

  const renvoyer = async () => {
    setEnvoi(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/verifier-email/renvoyer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Impossible d'envoyer l'e-mail pour le moment.");
      setMessage({ type: "succes", texte: "C'est reparti : un nouvel e-mail est en route. Seul le dernier lien reçu fonctionne." });
      setAttente(ATTENTE_RENVOI_S);
    } catch (err) {
      setMessage({ type: "erreur", texte: err instanceof Error ? err.message : "Impossible d'envoyer l'e-mail pour le moment." });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div ref={panneau} className="flex flex-col gap-6" role="status">
      <div className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold tracking-[0.13em] underline text-[var(--text-Ecriture)] font-['Inria_Sans']">
          Vérifie ta boîte mail
        </h2>
        <p className="text-xl tracking-[0.05em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans']">
          Nous avons envoyé un lien de confirmation à <strong className="text-[#6A18A4] break-words">{email}</strong>.
          Clique dessus pour activer ton compte : il est valable 24 heures.
        </p>
        <p className="text-base tracking-[0.05em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans']">
          Rien reçu ? Regarde dans tes courriers indésirables (spam) ou dans l&apos;onglet « Promotions ».
          L&apos;e-mail a pour objet « SOREA : confirme ton adresse e-mail ».
        </p>
      </div>

      {message && (
        <div
          className={`p-3 text-sm rounded-[15px] text-center border ${
            message.type === "succes" ? "text-green-700 bg-green-50/60 border-green-200" : "text-[var(--color-SOREA-Red)] bg-red-50/50 border-red-200"
          }`}
        >
          {message.texte}
        </div>
      )}

      <button
        type="button"
        onClick={renvoyer}
        disabled={envoi || attente > 0}
        className="btn-connexion w-full h-[50px] bg-white rounded-[10px] text-xl font-black tracking-[0.1em] text-[#6A18A4] font-['Roboto'] hover:opacity-80 transition-opacity disabled:opacity-70 cursor-pointer disabled:cursor-default"
        style={{ boxShadow: "0px 3px 3.1px #BA98F4" }}
      >
        {envoi ? "Envoi…" : attente > 0 ? `Renvoyer l'e-mail (${attente} s)` : "Renvoyer l'e-mail"}
      </button>

      <button
        type="button"
        onClick={onRetour}
        className="text-lg font-bold tracking-[0.1em] text-[#6A18A4] font-['Inria_Sans'] hover:opacity-70 transition-opacity cursor-pointer"
      >
        Retour à la connexion
      </button>
    </div>
  );
}
