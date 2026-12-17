"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import BoutonGererAbonnement from "@/components/BoutonGererAbonnement";
import FrameAbonnement from "@/components/FrameAbonnement";
import RubriqueMonSuivi from "@/components/RubriqueMonSuivi";
import RubriqueFondSonore from "@/components/RubriqueFondSonore";
import { soumisAbonnement } from "@/lib/regleAbonnement";
import { libelleRoles } from "@/lib/roles";
import RubriqueMesDonnees from "@/components/MesDonnees";
import { CarteMotDePasse, CarteConnexions } from "@/components/SecuriteCompte";
import RognagePhoto from "@/components/RognagePhoto";
import { EVENEMENT_AVATAR } from "@/components/DashboardSidebar";
import { AVATAR_PAR_DEFAUT } from "@/lib/avatarParDefaut";
import { PAYS, FUSEAU_PAR_DEFAUT, nomPays } from "@/lib/pays";
import { annulerParcours } from "@/lib/parcoursFilRouge";
import { synchroniserWS } from "@/lib/wheelSpinnerServeur";

// Rubriques des paramètres du compte (sommaire en haut de page, ancres #profil, #securite, #abonnement)
const RUBRIQUES = [
  { id: "profil", titre: "Mon profil" },
  { id: "securite", titre: "Sécurité" },
  { id: "suivi", titre: "Mon suivi" },
  { id: "abonnement", titre: "Mon abonnement" },
  { id: "fond-sonore", titre: "Fond sonore" },
  { id: "donnees", titre: "Mes données" },
];

interface StatutAbonnement {
  statut: string | null; // trialing, active, past_due, canceled... (webhook Stripe)
  essaiFin: string | null; // fin des 5 jours offerts à l'inscription
  formule: "mensuel" | "annuel" | null;
  prochaineEcheance: string | null;
  resiliationPrevue: boolean;
  gerable: boolean; // client Stripe existant : le portail peut s'ouvrir
}

const dateLongue = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// Libellé, couleur et explication de l'abonnement, selon son statut
function decrireAbonnement(a: StatutAbonnement) {
  const maintenant = new Date();
  const formule = a.formule === "annuel" ? "Formule annuelle" : a.formule === "mensuel" ? "Formule mensuelle" : null;
  const echeance = a.prochaineEcheance ? dateLongue(a.prochaineEcheance) : null;

  if (a.statut === "active" && a.resiliationPrevue) {
    return {
      badge: "Résiliation prévue", couleur: "bg-amber-100 text-amber-700", formule,
      detail: echeance ? `Ton abonnement reste actif jusqu'au ${echeance}, puis il s'arrêtera.` : "Ton abonnement s'arrêtera à la fin de la période en cours.",
    };
  }
  if (a.statut === "active") {
    return {
      badge: "Actif", couleur: "bg-green-100 text-green-700", formule,
      detail: echeance ? `Prochain renouvellement le ${echeance}.` : "Ton abonnement est actif.",
    };
  }
  if (a.statut === "trialing") {
    return {
      badge: "Essai gratuit", couleur: "bg-purple-100 text-purple-700", formule,
      detail: echeance ? `Ton essai se termine le ${echeance}. Le premier paiement aura lieu à cette date.` : "Ton essai gratuit est en cours.",
    };
  }
  if (a.statut === "past_due" || a.statut === "unpaid" || a.statut === "incomplete") {
    return {
      badge: "Paiement en échec", couleur: "bg-red-100 text-[var(--color-SOREA-Red)]", formule,
      detail: "Le dernier paiement n'est pas passé. Mets à jour ton moyen de paiement pour garder l'accès.",
    };
  }
  if (a.statut === "canceled" || a.statut === "incomplete_expired") {
    return { badge: "Résilié", couleur: "bg-gray-100 text-gray-500", formule: null, detail: "Tu n'as plus d'abonnement en cours." };
  }
  // Pas d'abonnement Stripe : 5 jours offerts à l'inscription, puis abonnement requis
  if (a.essaiFin && new Date(a.essaiFin) > maintenant) {
    return {
      badge: "Essai gratuit", couleur: "bg-purple-100 text-purple-700", formule: null,
      detail: `Tes 5 jours offerts se terminent le ${dateLongue(a.essaiFin)}. Choisis ton abonnement pour continuer ensuite.`,
    };
  }
  return { badge: "Aucun abonnement", couleur: "bg-gray-100 text-gray-500", formule: null, detail: "Tu n'as pas d'abonnement en cours." };
}

interface ProfileData {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  role: string;
  createdAt: string;
  twoFactorEnabled?: boolean;
  timezone?: string;
  birthDate?: string; // « AAAA-MM-JJ », vide si jamais donnée
  plusGrandReve?: string;
  emailEnAttente?: string | null; // nouvelle adresse pas encore confirmée par son lien
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [formData, setFormData] = useState({ firstName: "", lastName: "", email: "", timezone: "Europe/Paris", birthDate: "", plusGrandReve: "" });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  // Changement de pays : avertissement avant d'enregistrer (la série du Fil Rouge repart de zéro)
  const [confirmerPays, setConfirmerPays] = useState(false);

  // Avatar
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [photoARogner, setPhotoARogner] = useState<File | null>(null); // photo choisie, rognée avant l'envoi

  // 2FA
  const [twoFASetup, setTwoFASetup] = useState<{ secret?: string; qrCode?: string } | null>(null);
  const [twoFACode, setTwoFACode] = useState("");
  const [twoFAProcessing, setTwoFAProcessing] = useState(false);
  const [twoFAMessage, setTwoFAMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showDisable2FA, setShowDisable2FA] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");

  // Sécurité : la liste des connexions se recharge après un changement de mot de passe
  const [actualisationConnexions, setActualisationConnexions] = useState(0);

  // Abonnement
  const [abonnement, setAbonnement] = useState<StatutAbonnement | null>(null);
  const [abonnementErreur, setAbonnementErreur] = useState(false);
  const [showFrameAbonnement, setShowFrameAbonnement] = useState(false);

  async function fetchAbonnement() {
    try {
      const res = await fetch("/api/billing/statut");
      if (!res.ok) throw new Error();
      setAbonnement(await res.json());
    } catch {
      setAbonnementErreur(true);
    }
  }

  async function fetchProfile() {
    try {
      const res = await fetch("/api/dashboard/profile");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setProfile(data);
      setFormData({ firstName: data.firstName, lastName: data.lastName, email: data.email, timezone: data.timezone || "Europe/Paris", birthDate: data.birthDate || "", plusGrandReve: data.plusGrandReve || "" });
    } catch {
      setMessage({ type: "error", text: "Impossible de charger le profil" });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { fetchProfile(); fetchAbonnement(); }, []);

  const paysChange = !!profile && formData.timezone !== (profile.timezone || FUSEAU_PAR_DEFAUT);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paysChange) setConfirmerPays(true); // avertissement d'abord
    else void enregistrer();
  };

  const enregistrer = async () => {
    setConfirmerPays(false);
    const changementDePays = paysChange;
    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setProfile((prev) => (prev ? { ...prev, ...data.user } : data.user));
      setFormData({ firstName: data.user.firstName, lastName: data.user.lastName, email: data.user.email, timezone: data.user.timezone || "Europe/Paris", birthDate: data.user.birthDate || "", plusGrandReve: data.user.plusGrandReve || "" });
      if (changementDePays) {
        // Nouveau minuit : l'engagement et le Fil Rouge du jour s'arrêtent (déjà effacés en base), et la roue
        // relit le fuseau du compte
        annulerParcours();
        void synchroniserWS();
      }
      if (data.changementEmail) {
        // L'adresse actuelle reste celle du compte jusqu'au clic sur le lien (encadré sous le champ)
        setMessage({ type: "success", text: `Profil enregistré. Pour changer d'adresse, clique sur le lien envoyé à ${data.user.emailEnAttente}.` });
        setTimeout(() => setMessage(null), 8000);
      } else {
        setMessage({ type: "success", text: "Profil mis à jour avec succès !" });
        setTimeout(() => setMessage(null), 4000);
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  // Nouvelle adresse en attente : renvoyer le lien, ou annuler le changement
  const [actionEmail, setActionEmail] = useState<"renvoi" | "annulation" | null>(null);
  const gererEmailEnAttente = async (action: "renvoi" | "annulation") => {
    setActionEmail(action);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/profile/email", { method: action === "renvoi" ? "POST" : "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setProfile((prev) => (prev ? { ...prev, emailEnAttente: data.emailEnAttente } : prev));
      setMessage({
        type: "success",
        text: action === "renvoi" ? `Nouveau lien envoyé à ${data.emailEnAttente}.` : "Changement d'adresse annulé : ton adresse actuelle ne change pas.",
      });
      setTimeout(() => setMessage(null), 5000);
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Erreur" });
    } finally {
      setActionEmail(null);
    }
  };

  // Photo choisie : elle s'ouvre d'abord dans la fenêtre de rognage
  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // la même photo pourra être choisie à nouveau
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage({ type: "error", text: "Choisis une image (JPG, PNG, WebP ou GIF)." });
      return;
    }
    setPhotoARogner(file);
  };

  // Photo rognée (carré de 512 px) : envoyée comme photo de profil
  const envoyerAvatar = async (image: Blob) => {
    setPhotoARogner(null);
    setAvatarUploading(true);
    try {
      const fd = new FormData();
      const extension = image.type === "image/png" ? "png" : image.type === "image/jpeg" ? "jpg" : "webp";
      fd.append("avatar", image, `avatar.${extension}`);
      const res = await fetch("/api/dashboard/avatar", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur upload");
      setProfile((prev) => prev ? { ...prev, avatarUrl: data.avatarUrl } : prev);
      window.dispatchEvent(new CustomEvent(EVENEMENT_AVATAR, { detail: data.avatarUrl })); // barre de gauche
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setAvatarUploading(false);
    }
  };

  // Photo retirée : la méduse SOREA reprend sa place
  const retirerAvatar = async () => {
    setAvatarUploading(true);
    try {
      const res = await fetch("/api/dashboard/avatar", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Impossible de retirer la photo.");
      setProfile((prev) => prev ? { ...prev, avatarUrl: null } : prev);
      window.dispatchEvent(new CustomEvent(EVENEMENT_AVATAR, { detail: "" })); // barre de gauche
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Impossible de retirer la photo." });
    } finally {
      setAvatarUploading(false);
    }
  };

  const handle2FAEnable = async () => {
    setTwoFAProcessing(true);
    setTwoFAMessage(null);
    try {
      const res = await fetch("/api/auth/2fa/setup");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      // On stocke secret et qrCode mais PAS les backupCodes (ne pas afficher)
      setTwoFASetup({ secret: data.secret, qrCode: data.qrCode });
    } catch (err: any) {
      setTwoFAMessage({ type: "error", text: err.message });
    } finally {
      setTwoFAProcessing(false);
    }
  };

  const handle2FAVerify = async () => {
    if (!twoFACode || !/^\d{6}$/.test(twoFACode)) {
      setTwoFAMessage({ type: "error", text: "Code à 6 chiffres requis." });
      return;
    }
    setTwoFAProcessing(true);
    try {
      const res = await fetch("/api/auth/2fa/setup");
      const setupData = await res.json();
      const res2 = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: twoFASetup?.secret, code: twoFACode, backupCodes: setupData.backupCodes || [] }),
      });
      const data = await res2.json();
      if (!res2.ok) throw new Error(data.error || "Erreur");
      setProfile((prev) => prev ? { ...prev, twoFactorEnabled: true } : prev);
      setTwoFASetup(null);
      setTwoFACode("");
      setTwoFAMessage({ type: "success", text: "Double authentification activée avec succès !" });
    } catch (err: any) {
      setTwoFAMessage({ type: "error", text: err.message });
    } finally {
      setTwoFAProcessing(false);
    }
  };

  const handle2FADisable = async () => {
    if (!disablePassword) return;
    setTwoFAProcessing(true);
    try {
      const res = await fetch("/api/auth/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: disablePassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setProfile((prev) => prev ? { ...prev, twoFactorEnabled: false } : prev);
      setShowDisable2FA(false);
      setDisablePassword("");
      setTwoFAMessage({ type: "success", text: "Double authentification désactivée." });
    } catch (err: any) {
      setTwoFAMessage({ type: "error", text: err.message });
    } finally {
      setTwoFAProcessing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs uppercase tracking-[0.28em] text-foreground/50">Paramètres</p>
        <h1 className="text-3xl md:text-4xl font-black section-title mt-1">Mon compte</h1>
        <p className="text-foreground/60 mt-2">Gérez vos informations personnelles, la sécurité de votre compte, votre suivi et votre abonnement.</p>
      </header>

      {/* Sommaire des rubriques */}
      <nav aria-label="Rubriques du compte" className="flex flex-wrap gap-2">
        {RUBRIQUES.map((r) => (
          <a
            key={r.id}
            href={`#${r.id}`}
            className="px-4 py-2 rounded-full bg-white/70 border border-white/80 text-sm font-medium hover:bg-white transition-all"
          >
            {r.titre}
          </a>
        ))}
      </nav>

      {/* ── Rubrique 1 : Mon profil ── */}
      <section id="profil" className="space-y-5 scroll-mt-24">
      <h2 className="text-2xl font-black section-title">Mon profil</h2>

      {/* Carte identité + photo modifiable */}
      {profile && (
        <div className="glass-panel rounded-3xl p-6 flex items-center gap-5">
          <div className="relative shrink-0">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarUploading}
              className="group w-16 h-16 rounded-full overflow-hidden bg-white/80 shadow ring-2 ring-white/60 block cursor-pointer relative"
              title="Modifier la photo"
              aria-label="Modifier la photo"
            >
              <img
                src={profile.avatarUrl || AVATAR_PAR_DEFAUT}
                alt="Avatar"
                className="w-full h-full object-cover transition-opacity group-hover:opacity-70"
              />
              <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/25 rounded-full">
                {avatarUploading ? (
                  <svg className="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                )}
              </span>
            </button>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleAvatarChange} />
          </div>
          <div>
            <p className="font-bold text-lg">{profile.firstName} {profile.lastName}</p>
            <p className="text-foreground/50 text-sm">{profile.email}</p>
            <p className="text-foreground/40 text-xs mt-1">
              Membre depuis le {dateLongue(profile.createdAt)}
            </p>
            <p className="text-foreground/40 text-xs mt-0.5">
              {avatarUploading ? "Envoi de la photo…" : "Clique sur la photo pour la changer (JPG, PNG, WebP ou GIF)."}
            </p>
            {profile.avatarUrl && !avatarUploading && (
              <button type="button" onClick={retirerAvatar}
                className="text-xs text-[#6A18A4] hover:underline mt-1 cursor-pointer">
                Retirer ma photo
              </button>
            )}
          </div>
        </div>
      )}


      {/* Formulaire infos */}
      <form onSubmit={handleSubmit} className="glass-panel rounded-3xl p-8 space-y-6">
        <h3 className="text-xl font-bold">Modifier mes informations</h3>

        {message && (
          <div className={`p-4 rounded-2xl text-sm font-medium ${message.type === "success" ? "bg-green-50/80 text-green-700 border border-green-200" : "bg-red-50/80 text-[var(--color-SOREA-Red)] border border-red-200"}`}>
            {message.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium ml-1">Prénom</label>
            <input type="text" name="firstName" required value={formData.firstName}
              onChange={(e) => setFormData((p) => ({ ...p, firstName: e.target.value }))}
              className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-purple-300 transition-all" />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium ml-1">Nom</label>
            <input type="text" name="lastName" required value={formData.lastName}
              onChange={(e) => setFormData((p) => ({ ...p, lastName: e.target.value }))}
              className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-purple-300 transition-all" />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium ml-1">Adresse email</label>
          <input type="email" name="email" required value={formData.email}
            onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
            className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-purple-300 transition-all" />
          {profile?.emailEnAttente ? (
            <div className="mt-2 p-4 rounded-2xl text-sm bg-purple-50/80 border border-purple-200 text-[var(--color-SOREA-V1)] space-y-2" role="status">
              <p>
                En attente de confirmation : <strong className="break-words">{profile.emailEnAttente}</strong>. Clique sur le lien
                envoyé à cette adresse (valable 24 heures). D&apos;ici là, ton adresse actuelle reste celle de ton compte.
              </p>
              <div className="flex flex-wrap gap-4">
                <button type="button" onClick={() => void gererEmailEnAttente("renvoi")} disabled={actionEmail !== null}
                  className="font-semibold underline hover:opacity-70 disabled:opacity-50 cursor-pointer">
                  {actionEmail === "renvoi" ? "Envoi…" : "Renvoyer le lien"}
                </button>
                <button type="button" onClick={() => void gererEmailEnAttente("annulation")} disabled={actionEmail !== null}
                  className="font-semibold underline hover:opacity-70 disabled:opacity-50 cursor-pointer">
                  {actionEmail === "annulation" ? "Annulation…" : "Annuler le changement"}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-foreground/50 ml-1">Une nouvelle adresse ne remplace l&apos;actuelle qu&apos;après avoir cliqué sur le lien qu&apos;elle reçoit.</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="profil-anniversaire" className="text-sm font-medium ml-1">Date d&apos;anniversaire</label>
            <input id="profil-anniversaire" type="date" name="birthDate" lang="fr" autoComplete="bday"
              min="1900-01-01" max={new Date().toISOString().slice(0, 10)}
              value={formData.birthDate}
              onChange={(e) => setFormData((p) => ({ ...p, birthDate: e.target.value }))}
              className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-purple-300 transition-all" />
            <p className="text-xs text-foreground/50 ml-1">Ce jour-là, ton calendrier te le fête.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="profil-reve" className="text-sm font-medium ml-1">Quel est ton plus grand rêve ?</label>
            <input id="profil-reve" type="text" name="plusGrandReve" maxLength={30}
              value={formData.plusGrandReve}
              onChange={(e) => setFormData((p) => ({ ...p, plusGrandReve: e.target.value.slice(0, 30) }))}
              placeholder="Mon plus grand rêve…"
              aria-describedby="profil-reve-aide"
              className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-purple-300 transition-all" />
            <p id="profil-reve-aide" className="text-xs text-foreground/50 ml-1 flex justify-between gap-2">
              <span>Le titre de « Mon parcours ».</span>
              <span>{formData.plusGrandReve.length}/30</span>
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium ml-1">Pays actuel</label>
          <select name="timezone" value={formData.timezone}
            onChange={(e) => setFormData((p) => ({ ...p, timezone: e.target.value }))}
            className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-purple-300 transition-all">
            {/* Fuseau enregistré hors de la liste : gardé tel quel */}
            {!PAYS.some((p) => p.fuseau === formData.timezone) && (
              <option value={formData.timezone}>{formData.timezone}</option>
            )}
            {PAYS.map((p) => (
              <option key={p.fuseau} value={p.fuseau}>{p.nom}</option>
            ))}
          </select>
          <p className="text-xs text-foreground/50 ml-1">
            Ta journée change à minuit dans ce pays (la roue, ton Fil Rouge…). Si tu en changes, ta série repart de zéro.
          </p>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={isSaving}
            className="btn-primary px-8 py-3.5 flex items-center gap-2 hover:scale-[1.02] transition-transform disabled:opacity-70 cursor-pointer">
            {isSaving ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Enregistrement...
              </>
            ) : "Enregistrer les modifications"}
          </button>
        </div>
      </form>

      {photoARogner && (
        <RognagePhoto fichier={photoARogner} onAnnuler={() => setPhotoARogner(null)} onValider={(image) => void envoyerAvatar(image)} />
      )}

      {/* Changement de pays : la série du Fil Rouge repart de zéro (prévenue avant d'enregistrer) */}
      {confirmerPays &&
        createPortal(
          <div
            className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            style={{ zIndex: 100001 }}
            onClick={() => setConfirmerPays(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="bg-white w-full max-w-md rounded-3xl border border-purple-100 shadow-2xl p-8 text-center relative"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-2xl font-bold text-[var(--color-SOREA-V1)]">Changer de pays ?</h2>
              <p className="text-sm text-gray-700 mt-4 leading-relaxed">
                {`Ta journée suivra l'heure de « ${nomPays(formData.timezone)} » : la roue et ton Fil Rouge changeront à minuit dans ce pays.`}
              </p>
              <p className="text-sm text-gray-700 mt-3 leading-relaxed">
                Pour que ta série reste juste, elle repart de zéro : ton engagement et ton Fil Rouge du jour s&apos;arrêtent.
                Tes médailles sont gardées.
              </p>
              <div className="flex gap-3 mt-7">
                <button
                  type="button"
                  onClick={() => setConfirmerPays(false)}
                  className="flex-1 rounded-2xl border border-SOREA-V1 text-SOREA-V1 font-bold py-3 hover:bg-purple-50 transition-colors cursor-pointer"
                >
                  Garder mon pays
                </button>
                <button
                  type="button"
                  onClick={() => void enregistrer()}
                  className="flex-1 rounded-2xl bg-SOREA-V1 text-white font-bold py-3 hover:bg-[#7535e6] transition-colors cursor-pointer"
                >
                  Changer quand même
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </section>

      {/* ── Rubrique 2 : Sécurité ── */}
      <section id="securite" className="space-y-5 scroll-mt-24">
      <h2 className="text-2xl font-black section-title">Sécurité</h2>

      {/* Changer son mot de passe (ferme les autres connexions) */}
      <CarteMotDePasse onChange={() => setActualisationConnexions((n) => n + 1)} />

      {/* 2FA — sans affichage des codes de secours */}
      <div className="glass-panel rounded-3xl p-8 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold">Double authentification (2FA)</h3>
            <p className="text-foreground/60 text-sm mt-1">Renforcez la sécurité de votre compte.</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${profile?.twoFactorEnabled ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
            {profile?.twoFactorEnabled ? "Activée" : "Désactivée"}
          </span>
        </div>

        {twoFAMessage && (
          <div className={`p-3 rounded-2xl text-sm font-medium ${twoFAMessage.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-[var(--color-SOREA-Red)]"}`}>
            {twoFAMessage.text}
          </div>
        )}

        {!profile?.twoFactorEnabled ? (
          !twoFASetup ? (
            <button onClick={handle2FAEnable} disabled={twoFAProcessing} className="btn-primary px-6 py-3">
              {twoFAProcessing ? "Génération..." : "Activer la 2FA"}
            </button>
          ) : (
            <div className="space-y-4">
              {twoFASetup.qrCode && (
                <div className="flex justify-center">
                  <img src={twoFASetup.qrCode} alt="QR 2FA" className="w-36 h-36 rounded-2xl border border-white/60 shadow" />
                </div>
              )}
              <p className="text-sm text-foreground/60 text-center">Scannez le QR code avec votre application 2FA puis entrez le code à 6 chiffres :</p>
              <input
                type="text"
                maxLength={6}
                placeholder="000000"
                value={twoFACode}
                onChange={(e) => setTwoFACode(e.target.value.replace(/\D/g, ""))}
                className="w-full p-4 rounded-full border border-white/80 bg-white/75 text-center text-2xl tracking-widest outline-none focus:ring-2 focus:ring-purple-300"
              />
              <div className="flex gap-3">
                <button onClick={handle2FAVerify} disabled={twoFAProcessing} className="btn-primary flex-1 py-3">
                  {twoFAProcessing ? "Vérification..." : "Vérifier et activer"}
                </button>
                <button onClick={() => { setTwoFASetup(null); setTwoFACode(""); }} className="flex-1 py-3 bg-white/60 rounded-full hover:bg-white/80 transition-all font-medium">
                  Annuler
                </button>
              </div>
            </div>
          )
        ) : (
          !showDisable2FA ? (
            <button onClick={() => setShowDisable2FA(true)} className="px-6 py-3 bg-red-50 text-[var(--color-SOREA-Red)] rounded-full font-medium hover:bg-red-100 transition-all">
              Désactiver la 2FA
            </button>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-foreground/60">Entrez votre mot de passe pour confirmer la désactivation :</p>
              <input
                type="password"
                placeholder="Mot de passe"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                className="w-full p-4 rounded-full border border-white/80 bg-white/75 outline-none focus:ring-2 focus:ring-red-200"
              />
              <div className="flex gap-3">
                <button onClick={handle2FADisable} disabled={twoFAProcessing} className="flex-1 py-3 bg-[var(--color-SOREA-Red)] text-white rounded-full font-medium hover:bg-[var(--color-SOREA-Red)] transition-all">
                  {twoFAProcessing ? "Traitement..." : "Confirmer"}
                </button>
                <button onClick={() => { setShowDisable2FA(false); setDisablePassword(""); }} className="flex-1 py-3 bg-white/60 rounded-full hover:bg-white/80 transition-all font-medium">
                  Annuler
                </button>
              </div>
            </div>
          )
        )}
      </div>


      {/* Connexions actives et déconnexion des autres appareils */}
      <CarteConnexions actualisation={actualisationConnexions} />
      </section>

      {/* ── Rubrique 3 : Mon suivi (situation, avec accès direct à « Vous êtes... ») ── */}
      <RubriqueMonSuivi />

      {/* ── Rubrique 5 : Mon abonnement ── */}
      <section id="abonnement" className="space-y-5 scroll-mt-24">
        <h2 className="text-2xl font-black section-title">Mon abonnement</h2>

        <div className="glass-panel rounded-3xl p-8 space-y-5">
          {abonnementErreur ? (
            <p className="text-sm text-[var(--color-SOREA-Red)]">Impossible de charger ton abonnement pour le moment. Recharge la page pour réessayer.</p>
          ) : !abonnement ? (
            <div className="w-6 h-6 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin" />
          ) : (() => {
            const d = decrireAbonnement(abonnement);
            // Abonnement en cours (même résilié pour la fin de période, ou en échec de paiement) : géré dans le portail Stripe.
            // Sinon (essai des 5 jours, résilié, jamais abonné) : on propose de choisir une formule.
            const enCours = ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(abonnement.statut ?? "");
            return (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-bold text-lg">{d.formule ?? "Abonnement SOREA"}</p>
                    <p className="text-foreground/60 text-sm mt-1">{d.detail}</p>
                  </div>
                  <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${d.couleur}`}>{d.badge}</span>
                </div>

                {enCours && abonnement.gerable ? (
                  <div className="space-y-2">
                    <BoutonGererAbonnement />
                    <p className="text-xs text-foreground/50">
                      Tu seras redirigée vers Stripe pour résilier, changer de formule, modifier ta carte ou télécharger tes factures.
                    </p>
                  </div>
                ) : profile && !soumisAbonnement(profile.role) ? (
                  // Admin, coach et ambassadrice : tout SOREA sans abonnement
                  <p className="text-sm font-semibold text-[var(--color-SOREA-V1)] bg-purple-50/80 border border-purple-200 rounded-2xl px-4 py-3">
                    Ton statut ({libelleRoles(profile.role)}) te donne accès à tout SOREA sans abonnement 💜
                  </p>
                ) : (
                  <button type="button" onClick={() => setShowFrameAbonnement(true)} className="btn-primary text-sm">
                    Choisir mon abonnement
                  </button>
                )}
              </>
            );
          })()}
        </div>
      </section>

      {/* ── Fond sonore : volume, arrêt, extension sous la navbar ── */}
      <RubriqueFondSonore />

      {/* ── Rubrique 4 : Mes données (consentement santé, effacement du suivi, suppression du compte) ── */}
      <RubriqueMesDonnees />

      {showFrameAbonnement && <FrameAbonnement onClose={() => setShowFrameAbonnement(false)} />}
    </div>
  );
}