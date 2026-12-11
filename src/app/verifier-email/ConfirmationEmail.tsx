"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import OffreSeptJours from "@/components/OffreSeptJours";

// Confirme l'adresse dès l'ouverture du lien (une seule fois), puis connecte l'utilisatrice
// et lui présente l'offre de 5 jours, comme juste après l'inscription.
// Changement d'adresse (Mon compte) : la nouvelle adresse remplace l'ancienne, sans offre ni nouvelle connexion.
export default function ConfirmationEmail({ token }: { token: string }) {
  const router = useRouter();
  const [etat, setEtat] = useState<"attente" | "confirme" | "change" | "erreur">(token ? "attente" : "erreur");
  const [erreur, setErreur] = useState(token ? "" : "Ce lien est incomplet. Copie bien tout le lien reçu par e-mail.");
  const [offre, setOffre] = useState(false);
  const [nouvelleAdresse, setNouvelleAdresse] = useState("");
  const envoye = useRef(false);

  useEffect(() => {
    if (!token || envoye.current) return;
    envoye.current = true; // pas de double envoi (le lien ne sert qu'une fois)
    (async () => {
      try {
        const res = await fetch("/api/auth/verifier-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Ce lien n'est pas valide.");
        if (data.changement) {
          setNouvelleAdresse(data.email);
          setEtat("change");
          return;
        }
        setEtat("confirme");
        setOffre(true);
      } catch (err) {
        setErreur(err instanceof Error ? err.message : "Ce lien n'est pas valide.");
        setEtat("erreur");
      }
    })();
  }, [token]);

  return (
    <>
      <div className="glass-panel bg-white/80 rounded-3xl p-8 w-full max-w-md space-y-4">
        {etat === "attente" && (
          <>
            <h1 className="text-2xl font-black section-title">Confirmation en cours…</h1>
            <p role="status" className="text-sm text-foreground/70">Un petit instant, on vérifie ton lien.</p>
          </>
        )}
        {etat === "confirme" && (
          <>
            <h1 className="text-2xl font-black section-title">Adresse confirmée</h1>
            <p role="status" className="text-sm text-foreground/70">
              Merci ! Ton compte SOREA est activé et tu es connectée. Bienvenue dans ta bulle de sérénité.
            </p>
            <Link href="/" className="btn-primary inline-block px-6 py-3">Découvrir SOREA</Link>
          </>
        )}
        {etat === "change" && (
          <>
            <h1 className="text-2xl font-black section-title">Adresse modifiée</h1>
            <p role="status" className="text-sm text-foreground/70">
              C&apos;est fait : ton compte SOREA utilise maintenant l&apos;adresse{" "}
              <strong className="break-words">{nouvelleAdresse}</strong>. Elle te servira aussi pour te connecter.
            </p>
            <Link href="/dashboard/profile" className="btn-primary inline-block px-6 py-3">Revenir à Mon compte</Link>
          </>
        )}
        {etat === "erreur" && (
          <>
            <h1 className="text-2xl font-black section-title">Lien expiré</h1>
            <p role="alert" className="text-sm text-foreground/70">{erreur}</p>
            <p className="text-sm text-foreground/70">
              Connecte-toi avec ton adresse et ton mot de passe : tu pourras recevoir un nouveau lien.
            </p>
            <Link href="/login" className="btn-primary inline-block px-6 py-3">Me connecter</Link>
          </>
        )}
      </div>
      {offre && (
        <OffreSeptJours
          onClose={() => {
            setOffre(false);
            router.push("/"); // page d'accueil
            router.refresh();
          }}
        />
      )}
    </>
  );
}
