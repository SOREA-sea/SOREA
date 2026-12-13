"use client";

import { Suspense, useState } from "react";
import { TEXTE_CONSENTEMENT_SANTE } from "@/components/MesDonnees";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import AttenteVerificationEmail from "@/components/AttenteVerificationEmail";
import ChampMotDePasse from "@/components/ChampMotDePasse";

function LoginContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const defaultTab = searchParams.get("tab") === "inscription" ? "inscription" : "connexion";
    const [activeTab, setActiveTab] = useState<"connexion" | "inscription">(defaultTab);

    // Connexion state
    const [loginEmail, setLoginEmail] = useState("");
    const [loginPassword, setLoginPassword] = useState("");
    const [loginError, setLoginError] = useState<string | null>(null);
    const [loginLoading, setLoginLoading] = useState(false);
    
    // Inscription state
    const [formData, setFormData] = useState({ firstName: "", lastName: "", email: "", password: "", confirmPassword: "", birthDate: "", plusGrandReve: "" });
    const [checkboxAccepted, setCheckboxAccepted] = useState(false);
    // Consentement aux données de santé (RGPD) : facultatif, il peut aussi être donné plus tard sur le suivi
    const [consentementSante, setConsentementSante] = useState(false);
    const [registerError, setRegisterError] = useState<string | null>(null);
    const [registerLoading, setRegisterLoading] = useState(false);
    const [registerLoadingType, setRegisterLoadingType] = useState<"member" | "coach" | null>(null);
    // Adresse à confirmer (après l'inscription, ou connexion refusée) : panneau « Vérifie ta boîte mail »
    // (l'offre de 5 jours s'affiche après la confirmation, sur /verifier-email)
    const [attenteVerification, setAttenteVerification] = useState<{ email: string; dejaEnvoye: boolean } | null>(null);
    
    // 2FA states
    const [show2FALogin, setShow2FALogin] = useState(false);
    const [twoFactorCode, setTwoFactorCode] = useState("");
    const [tempSessionId, setTempSessionId] = useState("");

    // Reset states when switching tabs
    const handleTabChange = (tab: "connexion" | "inscription") => {
        setActiveTab(tab);
        setLoginError(null);
        setLoginEmail("");
        setLoginPassword("");
        setLoginLoading(false);
        setTwoFactorCode("");
        setShow2FALogin(false);
        setRegisterError(null);
        setRegisterLoading(false);
        setRegisterLoadingType(null);
    }; 
    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoginError(null);
        setLoginLoading(true);
        try {
            const res = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: loginEmail, password: loginPassword }),
            });
            const data = await res.json();
            
            // Handle 2FA requirement (status 206)
            if (res.status === 206 && data.requiresTwoFactor) {
                setTempSessionId(data.tempSessionId);
                setTwoFactorCode("");
                setShow2FALogin(true);
                setLoginLoading(false);
                return;
            }
            
            if (res.status === 403 && data.verificationRequise) {
                setAttenteVerification({ email: data.email, dejaEnvoye: false });
                return;
            }
            if (!res.ok) throw new Error(data.error || "Une erreur est survenue");
            router.push("/"); // page d'accueil (src/app/page.tsx)
            router.refresh();
        } catch (err) {
            setLoginError(err instanceof Error ? err.message : "Une erreur est survenue");
        } finally {
            setLoginLoading(false);
        }
    };

const submitRegister = async (asCoach: boolean) => {
    setRegisterError(null);
    
    // VALIDATION - Check all required fields
    if (!formData.firstName.trim()) {
        setRegisterError("Le prénom est requis.");
        return;
    }
    if (!formData.lastName.trim()) {
        setRegisterError("Le nom est requis.");
        return;
    }
    if (!formData.email.trim()) {
        setRegisterError("L'adresse email est requise.");
        return;
    }
    if (!formData.password) {
        setRegisterError("Le mot de passe est requis.");
        return;
    }
    if (!formData.birthDate) {
        setRegisterError("Indique ta date d'anniversaire (jj/mm/aaaa).");
        return;
    }
    if (!formData.plusGrandReve.trim()) {
        setRegisterError("Dis-nous quel est ton plus grand rêve.");
        return;
    }
    if (!formData.confirmPassword) {
        setRegisterError("La confirmation du mot de passe est requise.");
        return;
    }
    if (formData.password !== formData.confirmPassword) {
        setRegisterError("Les mots de passe ne correspondent pas.");
        return;
    }
    if (formData.password.length < 6) {
        setRegisterError("Le mot de passe doit contenir au moins 6 caractères.");
        return;
    }
    if (!checkboxAccepted) {
        setRegisterError("Vous devez accepter les Conditions Générales d'Utilisation.");
        return;
    }

    setRegisterLoading(true);
    setRegisterLoadingType(asCoach ? "coach" : "member");

    try {
        const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                firstName: formData.firstName.trim(),
                lastName: formData.lastName.trim(),
                email: formData.email,
                password: formData.password,
                isCoach: asCoach,
                healthConsent: consentementSante,
                birthDate: formData.birthDate, // AAAA-MM-JJ (champ affiché en jj/mm/aaaa)
                plusGrandReve: formData.plusGrandReve.trim(),
            }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Une erreur est survenue");

        // Inscription terminée : l'adresse doit être confirmée avec le lien reçu par e-mail avant la connexion
        setAttenteVerification({ email: data.email || formData.email.trim().toLowerCase(), dejaEnvoye: true });

    } catch (err) {
        setRegisterError(err instanceof Error ? err.message : "Erreur d'inscription");
    } finally {
        setRegisterLoading(false);
        setRegisterLoadingType(null);
    }
};

// (registration no longer includes 2FA confirmation)

// Confirm 2FA for login
const confirm2FALogin = async () => {
    setLoginError(null);
    
    if (!twoFactorCode.trim()) {
        setLoginError("Veuillez entrer le code 6 chiffres.");
        return;
    }
    if (!/^\d{6}$/.test(twoFactorCode.trim())) {
        setLoginError("Le code doit être exactement 6 chiffres.");
        return;
    }
    
    setLoginLoading(true);
    try {
        const res = await fetch("/api/auth/2fa/verify-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
                code: twoFactorCode.trim(), 
                tempSessionId: tempSessionId 
            }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Code invalide");

        router.push("/dashboard/dossierperso");
        router.refresh();
    } catch (err) {
        setLoginError(err instanceof Error ? err.message : "Le code entré est incorrect.");
    } finally {
        setLoginLoading(false);
    }
};
    return (
        <div className="min-h-screen flex flex-col [background:linear-gradient(270deg,_#FBF7F2_0%,_#E2DBEF_100%)] font-['Inria_Sans']">
            <Navbar isLoggedIn={false} />
            <main className="flex-1 flex flex-col items-center justify-center px-6 py-20 gap-10">

                {/* Titre */}
                <div className="flex flex-col items-center gap-3">
                    <h1 className="text-5xl font-bold tracking-[0.13em] underline text-[var(--text-Ecriture)] text-center font-['Inria_Sans']">
                        Compte SOREA
                    </h1>
                    <p className="text-[var(--text-Ecriture)] text-2xl tracking-[0.1em] text-center font-['Inria_Sans'] font-normal">
                        Connecte toi ou créer ton compte
                    </p>
                </div>

                {/* Card */}
                <div className="flex items-center justify-center w-full">
                    <div
                        className="flex flex-col items-center gap-10 w-full max-w-[660px] rounded-[15px] border border-[var(--color-Gris1-SOREA)] py-3 px-0"
                        style={{ background: "rgba(255, 255, 255, 0.2)" }}
                    >

                        {/* Onglets */}
                        <div className="w-full h-[70px] bg-[#D4D7E3] rounded-[15px] relative flex items-center">
                            {/* Indicateur actif */}
                            <div
                                className="absolute h-[55px] w-[calc(50%-8px)] rounded-[15px] bg-[#F6E1D1] transition-all duration-300"
                                style={{ left: activeTab === "connexion" ? "8px" : "calc(50%)" }}
                            />
                            <button
                                onClick={() => handleTabChange("connexion")}
                                className="relative z-10 flex-1 text-center text-[var(--text-Ecriture)] text-xl tracking-[0.1em] font-['Inria_Sans'] font-normal"
                            >
                                Connexion
                            </button>
                            <button
                                onClick={() => handleTabChange("inscription")}
                                className="relative z-10 flex-1 text-center text-[var(--text-Ecriture)] text-xl tracking-[0.1em] font-['Inria_Sans'] font-normal"
                            >
                                Inscription
                            </button>
                        </div>

                        {/* Contenu */}
                        <div className="w-[586px] flex flex-col gap-6 pb-6">

                            {attenteVerification ? (
                                <AttenteVerificationEmail
                                    email={attenteVerification.email}
                                    dejaEnvoye={attenteVerification.dejaEnvoye}
                                    onRetour={() => {
                                        setAttenteVerification(null);
                                        handleTabChange("connexion");
                                    }}
                                />
                            ) : activeTab === "connexion" ? (
                                <>
                                    {show2FALogin ? (
                                        <>
                                            <div className="flex flex-col gap-4">
                                                <h2 className="text-2xl font-bold tracking-[0.13em] underline text-[var(--text-Ecriture)] font-['Inria_Sans']">Vérification 2FA</h2>
                                                <p className="text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans']">Entrez le code 6 chiffres de votre authenticateur.</p>
                                            </div>

                                            <form onSubmit={(e) => { e.preventDefault(); confirm2FALogin(); }} className="flex flex-col gap-5">
                                                {loginError && <div className="p-3 text-sm text-[var(--color-SOREA-Red)] bg-red-50/50 border border-red-200 rounded-[15px] text-center">{loginError}</div>}

                                                <div className="flex flex-col gap-4">
                                                    <label className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Code 2FA</label>
                                                    <input type="text" required maxLength={6} value={twoFactorCode} onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors text-center text-2xl tracking-widest" style={{ background: "rgba(255, 250, 240, 0.2)" }} />
                                                </div>

                                                <button type="submit" disabled={loginLoading} className="w-full h-[50px] btn-connexion bg-white rounded-[10px] text-xl font-black tracking-[0.1em] text-[#6A18A4] font-['Roboto'] hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer" style={{ boxShadow: "0px 3px 3.1px #BA98F4" }}>{loginLoading ? <svg className="animate-spin mx-auto h-5 w-5 text-[#6A18A4]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg> : "Vérifier"}</button>

                                                <button type="button" onClick={() => { setShow2FALogin(false); setTwoFactorCode(""); setLoginError(null); }} className="w-full h-[50px] bg-gray-200 rounded-[10px] text-xl font-black tracking-[0.1em] text-[var(--text-Ecriture)] font-['Roboto'] hover:opacity-80 transition-opacity cursor-pointer">Annuler</button>
                                            </form>
                                        </>
                                    ) : (
                                        <>
                                            <div className="flex flex-col gap-4">
                                                <h2 className="text-2xl font-bold tracking-[0.13em] underline text-[var(--text-Ecriture)] font-['Inria_Sans']">Connectez-vous</h2>
                                                <p className="text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans']">Entrez vos identifiants pour accéder à votre compte.</p>
                                            </div>

                                            <form onSubmit={handleLogin} className="flex flex-col gap-5">
                                                {loginError && <div className="p-3 text-sm text-[var(--color-SOREA-Red)] bg-red-50/50 border border-red-200 rounded-[15px] text-center">{loginError}</div>}

                                                <div className="flex flex-col gap-4">
                                                    <label className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Adresse e-mail</label>
                                                    <input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="exemple@domaine.com" className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors" style={{ background: "rgba(255, 250, 240, 0.2)" }} />
                                                </div>

                                                <div className="flex flex-col gap-4">
                                                    <label className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Mot de passe</label>
                                                    <ChampMotDePasse required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="••••••••••••••••••" className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors" style={{ background: "rgba(255, 250, 240, 0.2)" }} />
                                                </div>

                                                <div className="flex justify-end">
                                                    <a href="/mot-de-passe-oublie" className="text-xl font-bold tracking-[0.1em] text-[#6A18A4] font-['Inria_Sans'] hover:opacity-70 transition-opacity">Mot de passe oublié ?</a>
                                                </div>

                                                <button type="submit" disabled={loginLoading} className=" btn-connexion w-full h-[50px] bg-white rounded-[10px] text-xl font-black tracking-[0.1em] text-[#6A18A4] font-['Roboto'] hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer" style={{ boxShadow: "0px 3px 3.1px #BA98F4" }}>{loginLoading ? <svg className="animate-spin mx-auto h-5 w-5 text-[#6A18A4]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg> : "Se connecter"}</button>
                                            </form>
                                        </>
                                    )}
                                </>
                            ) : (
                                <>
                                    {/* Header inscription */}
                                    <div className="flex flex-col gap-4">
                                        <h2 className="text-2xl font-bold tracking-[0.13em] underline text-[var(--text-Ecriture)] font-['Inria_Sans']">
                                            Créer un compte
                                        </h2>
                                        <p className="text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans']">
                                            Remplissez les informations pour vous inscrire.
                                        </p>
                                    </div>

                                    <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
                                        {registerError && (
                                            <div className="p-3 text-sm text-[var(--color-SOREA-Red)] bg-red-50/50 border border-red-200 rounded-[15px] text-center">
                                                {registerError}
                                            </div>
                                        )}

                                        {/* Prénom et nom : deux champs séparés pour éviter toute inversion */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                            <div className="flex flex-col gap-3">
                                                <label htmlFor="inscription-prenom" className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Prénom</label>
                                                <input
                                                    id="inscription-prenom"
                                                    type="text"
                                                    name="firstName"
                                                    autoComplete="given-name"
                                                    required
                                                    value={formData.firstName}
                                                    onChange={(e) => setFormData((p) => ({ ...p, firstName: e.target.value }))}
                                                    placeholder="Prénom"
                                                    className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                    style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                                />
                                            </div>
                                            <div className="flex flex-col gap-3">
                                                <label htmlFor="inscription-nom" className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Nom</label>
                                                <input
                                                    id="inscription-nom"
                                                    type="text"
                                                    name="lastName"
                                                    autoComplete="family-name"
                                                    required
                                                    value={formData.lastName}
                                                    onChange={(e) => setFormData((p) => ({ ...p, lastName: e.target.value }))}
                                                    placeholder="Nom de famille"
                                                    className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                    style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                                />
                                            </div>
                                        </div>

                                        {/* Date d'anniversaire (gâteau et feu d'artifice ce jour-là dans le calendrier) */}
                                        <div className="flex flex-col gap-3">
                                            <label htmlFor="inscription-anniversaire" className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Date d&apos;anniversaire</label>
                                            <input
                                                id="inscription-anniversaire"
                                                type="date"
                                                name="birthDate"
                                                lang="fr"
                                                autoComplete="bday"
                                                required
                                                min="1900-01-01"
                                                max={new Date().toISOString().slice(0, 10)}
                                                value={formData.birthDate}
                                                onChange={(e) => setFormData((p) => ({ ...p, birthDate: e.target.value }))}
                                                className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                            />
                                        </div>

                                        {/* Plus grand rêve (30 caractères) : il devient le titre de « Mon parcours » */}
                                        <div className="flex flex-col gap-3">
                                            <label htmlFor="inscription-reve" className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Quel est ton plus grand rêve ?</label>
                                            <input
                                                id="inscription-reve"
                                                type="text"
                                                name="plusGrandReve"
                                                required
                                                maxLength={30}
                                                value={formData.plusGrandReve}
                                                onChange={(e) => setFormData((p) => ({ ...p, plusGrandReve: e.target.value.slice(0, 30) }))}
                                                placeholder="Mon plus grand rêve…"
                                                aria-describedby="inscription-reve-compteur"
                                                className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                            />
                                            <span id="inscription-reve-compteur" className="self-end text-sm text-[var(--color-Gris1-SOREA)] font-['Inria_Sans']">
                                                {formData.plusGrandReve.length}/30
                                            </span>
                                        </div>

                                        {/* Email */}
                                        <div className="flex flex-col gap-3">
                                            <label className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Adresse e-mail</label>
                                            <input
                                                type="email"
                                                name="email"
                                                required
                                                value={formData.email}
                                                onChange={(e) => setFormData(p => ({ ...p, email: e.target.value }))}
                                                placeholder="exemple@domaine.com"
                                                className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                            />
                                        </div>

                                        {/* Mot de passe */}
                                        <div className="flex flex-col gap-3">
                                            <label className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Mot de passe</label>
                                            <ChampMotDePasse
                                                name="password"
                                                required
                                                minLength={8}
                                                value={formData.password}
                                                onChange={(e) => setFormData(p => ({ ...p, password: e.target.value }))}
                                                placeholder="••••••••••••••••••"
                                                className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                            />
                                        </div>

                                        {/* Confirmer le mot de passe */}
                                        <div className="flex flex-col gap-3">
                                            <label className="text-xl font-bold tracking-[0.1em] text-[var(--text-Ecriture)] font-['Inria_Sans']">Confirmer le mot de passe</label>
                                            <ChampMotDePasse
                                                name="confirmPassword"
                                                required
                                                minLength={8}
                                                value={formData.confirmPassword}
                                                onChange={(e) => setFormData((p) => ({ ...p, confirmPassword: e.target.value }))}
                                                placeholder="••••••••••••••••••"
                                                className="w-full h-[55px] px-4 rounded-[15px] border border-[rgba(127,102,116,0.7)] text-xl tracking-[0.1em] text-[var(--color-Gris1-SOREA)] font-['Inria_Sans'] outline-none focus:border-[#6A18A4] transition-colors"
                                                style={{ background: "rgba(255, 250, 240, 0.2)" }}
                                            />
                                        </div>

                                        <div className="flex justify-end">
                                            <a href="/mot-de-passe-oublie" className="text-xl font-bold tracking-[0.1em] text-[#6A18A4] font-['Inria_Sans'] hover:opacity-70 transition-opacity">
                                                Mot de passe oublié ?
                                            </a>
                                        </div>

                                        <label className="flex w-full items-start gap-3 pl-1 text-sm text-[#3D3D3D] font-['Inria_Sans'] cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={checkboxAccepted}
                                                onChange={(e) => setCheckboxAccepted(e.target.checked)}
                                                className="accent-[#6A18A4] w-4 h-4 mt-0.5 cursor-pointer"
                                            />
                                            <span className="leading-snug">
                                                J&apos;ai lu et j&apos;accepte les
                                                <span className="text-[#6A18A4] underline cursor-pointer">
                                                    Conditions Générales d&apos;Utilisation
                                                </span>.
                                            </span>
                                        </label>

                                        {/* Consentement explicite aux données de santé : séparé des CGU et facultatif (RGPD, article 9) */}
                                        <label className="flex w-full items-start gap-3 pl-1 text-sm text-[#3D3D3D] font-['Inria_Sans'] cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={consentementSante}
                                                onChange={(e) => setConsentementSante(e.target.checked)}
                                                className="accent-[#6A18A4] w-4 h-4 mt-0.5 cursor-pointer"
                                            />
                                            <span className="leading-snug">
                                                {TEXTE_CONSENTEMENT_SANTE} <em>(Facultatif : tu pourras aussi le faire en ouvrant ton suivi.)</em>
                                            </span>
                                        </label>

                                        {/* 2FA opt-in removed from registration — activation available in profile */}

                                        <button
                                            type="button"
                                            disabled={registerLoading}
                                            onClick={() => submitRegister(false)}
                                            className="w-full h-[50px] btn-connexion bg-white rounded-[10px] text-xl font-black tracking-[0.1em] font-['Roboto'] hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer"
                                        >
                                            {registerLoading && registerLoadingType === "member" ? (
                                                <svg className="animate-spin mx-auto h-5 w-5 text-[#6A18A4]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                                </svg>
                                            ) : (
                                                "S'inscrire"
                                            )}
                                        </button>
                                        </form>
                                    </>
                                )
                            }
                        </div>
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={<div>Chargement...</div>}>
            <LoginContent />
        </Suspense>
    );
}